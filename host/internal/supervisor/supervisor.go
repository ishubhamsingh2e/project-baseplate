package supervisor

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"log/slog"
	"os/exec"
	"sync"
	"time"

	"github.com/hashicorp/go-plugin"
	"github.com/project-baseplate/baseplate/host/internal/registry"
	"github.com/project-baseplate/baseplate/sdk/go"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"google.golang.org/grpc"
)

const (
	defaultRPCTimeout     = 10 * time.Second
	defaultHealthInterval = 5 * time.Second
	minBackoff            = 250 * time.Millisecond
	maxBackoff            = 10 * time.Second
)

// ModuleState describes the live lifecycle state of a supervised module.
type ModuleState string

const (
	StateStarting ModuleState = "starting"
	StateReady    ModuleState = "ready"
	StateFailed   ModuleState = "failed"
	StateStopped  ModuleState = "stopped"
)

// ModuleStatus is returned by Statuses() for /readyz reporting.
type ModuleStatus struct {
	ID       string      `json:"id"`
	Version  string      `json:"version"`
	State    ModuleState `json:"state"`
	PID      int         `json:"pid"`
	Running  bool        `json:"running"`
	Restarts int         `json:"restarts"`
	LastErr  string      `json:"lastError,omitempty"`
}

type supervisedModule struct {
	entry    registry.BinaryEntry
	mu       sync.RWMutex
	state    ModuleState
	restarts int
	lastErr  string
	manifest *platformv1.ManifestResponse
	client   *plugin.Client
	mod      *sdk.Client
	brokerID uint32
	stopCh   chan struct{}
}

// Supervisor launches, verifies, health-checks, and restarts module child processes.
type Supervisor struct {
	mu      sync.RWMutex
	modules map[string]*supervisedModule
	hostSvc platformv1.HostServiceServer
	envName string
	dsnFunc func(moduleID string) string
}

// New creates a Supervisor. hostSvc may be nil in minimal tests.
func New(hostSvc platformv1.HostServiceServer, envName string, dsnFunc func(moduleID string) string) *Supervisor {
	return &Supervisor{
		modules: make(map[string]*supervisedModule),
		hostSvc: hostSvc,
		envName: envName,
		dsnFunc: dsnFunc,
	}
}

// StartModule launches a module binary, verifies its SHA-256 checksum, calls Manifest/Init/Migrate,
// and begins background supervision.
func (s *Supervisor) StartModule(ctx context.Context, entry registry.BinaryEntry) error {
	sm := &supervisedModule{
		entry:  entry,
		state:  StateStarting,
		stopCh: make(chan struct{}),
	}

	s.mu.Lock()
	s.modules[entry.ID] = sm
	s.mu.Unlock()

	if err := s.launchOnce(ctx, sm); err != nil {
		sm.mu.Lock()
		sm.state = StateFailed
		sm.lastErr = err.Error()
		sm.mu.Unlock()
		return err
	}

	go s.superviseLoop(sm)
	return nil
}

// RegisterStopped registers a module binary in StateStopped without launching its process.
func (s *Supervisor) RegisterStopped(entry registry.BinaryEntry) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.modules[entry.ID] = &supervisedModule{
		entry: entry,
		state: StateStopped,
	}
}

func (s *Supervisor) launchOnce(ctx context.Context, sm *supervisedModule) error {
	client := plugin.NewClient(&plugin.ClientConfig{
		HandshakeConfig:  sdk.Handshake,
		Plugins:          plugin.PluginSet{sdk.PluginName: &sdk.GRPCPlugin{}},
		Cmd:              exec.Command(sm.entry.Path),
		SkipHostEnv:      true,
		AllowedProtocols: []plugin.Protocol{plugin.ProtocolGRPC},
		AutoMTLS:         true,
		SecureConfig: &plugin.SecureConfig{
			Checksum: sm.entry.Checksum,
			Hash:     sha256.New(),
		},
	})

	rpcClient, err := client.Client()
	if err != nil {
		client.Kill()
		return fmt.Errorf("connect go-plugin %s: %w", sm.entry.ID, err)
	}

	raw, err := rpcClient.Dispense(sdk.PluginName)
	if err != nil {
		client.Kill()
		return fmt.Errorf("dispense module %s: %w", sm.entry.ID, err)
	}
	modClient, ok := raw.(*sdk.Client)
	if !ok {
		client.Kill()
		return fmt.Errorf("module %s did not return *sdk.Client", sm.entry.ID)
	}

	var brokerID uint32
	if s.hostSvc != nil && modClient.Broker != nil {
		brokerID = modClient.Broker.NextId()
		go modClient.Broker.AcceptAndServe(brokerID, func(opts []grpc.ServerOption) *grpc.Server {
			srv := grpc.NewServer(opts...)
			platformv1.RegisterHostServiceServer(srv, s.hostSvc)
			return srv
		})
	}

	callCtx, cancel := context.WithTimeout(ctx, defaultRPCTimeout)
	defer cancel()

	manifest, err := modClient.Manifest(callCtx, &platformv1.ManifestRequest{})
	if err != nil {
		client.Kill()
		return fmt.Errorf("manifest %s: %w", sm.entry.ID, err)
	}

	var dsn string
	if s.dsnFunc != nil {
		dsn = s.dsnFunc(sm.entry.ID)
	}

	if _, err := modClient.Init(callCtx, &platformv1.InitRequest{
		Dsn:          dsn,
		HostBrokerId: brokerID,
		Environment:  s.envName,
	}); err != nil {
		client.Kill()
		return fmt.Errorf("init %s: %w", sm.entry.ID, err)
	}

	if dsn != "" {
		if _, err := modClient.Migrate(callCtx, &platformv1.MigrateRequest{Dsn: dsn}); err != nil {
			client.Kill()
			return fmt.Errorf("migrate %s: %w", sm.entry.ID, err)
		}
	}

	sm.mu.Lock()
	sm.client = client
	sm.mod = modClient
	sm.manifest = manifest
	sm.brokerID = brokerID
	sm.state = StateReady
	sm.lastErr = ""
	sm.mu.Unlock()

	slog.Info("Module ready", "module", sm.entry.ID, "version", manifest.Version)
	return nil
}

func (s *Supervisor) superviseLoop(sm *supervisedModule) {
	ticker := time.NewTicker(defaultHealthInterval)
	defer ticker.Stop()

	backoff := minBackoff
	for {
		select {
		case <-sm.stopCh:
			return
		case <-ticker.C:
			sm.mu.RLock()
			client := sm.client
			mod := sm.mod
			sm.mu.RUnlock()

			healthy := false
			if client != nil && !client.Exited() && mod != nil {
				hCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				resp, err := mod.Health(hCtx, &platformv1.HealthRequest{})
				cancel()
				if err == nil && resp.GetOk() {
					healthy = true
					backoff = minBackoff
				}
			}

			if healthy {
				continue
			}

			slog.Warn("Module unhealthy or exited; restarting", "module", sm.entry.ID, "backoff", backoff)
			sm.mu.Lock()
			if sm.client != nil {
				sm.client.Kill()
			}
			sm.state = StateStarting
			sm.restarts++
			sm.mu.Unlock()

			select {
			case <-sm.stopCh:
				return
			case <-time.After(backoff):
			}

			if err := s.launchOnce(context.Background(), sm); err != nil {
				sm.mu.Lock()
				sm.state = StateFailed
				sm.lastErr = err.Error()
				sm.mu.Unlock()
				slog.Error("Module restart failed", "module", sm.entry.ID, "error", err)
				backoff *= 2
				if backoff > maxBackoff {
					backoff = maxBackoff
				}
			} else {
				backoff = minBackoff
			}
		}
	}
}

// Client returns the active gRPC *sdk.Client for moduleID if ready.
func (s *Supervisor) Client(moduleID string) (*sdk.Client, bool) {
	s.mu.RLock()
	sm, ok := s.modules[moduleID]
	s.mu.RUnlock()
	if !ok {
		return nil, false
	}
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	if sm.state != StateReady || sm.mod == nil {
		return nil, false
	}
	return sm.mod, true
}

// Manifest returns the cached ManifestResponse for moduleID if ready.
func (s *Supervisor) Manifest(moduleID string) (*platformv1.ManifestResponse, bool) {
	s.mu.RLock()
	sm, ok := s.modules[moduleID]
	s.mu.RUnlock()
	if !ok {
		return nil, false
	}
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	if sm.manifest == nil {
		return nil, false
	}
	return sm.manifest, true
}

// Statuses returns a snapshot of all supervised modules.
func (s *Supervisor) Statuses() []ModuleStatus {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]ModuleStatus, 0, len(s.modules))
	for _, sm := range s.modules {
		sm.mu.RLock()
		ver := ""
		if sm.manifest != nil {
			ver = sm.manifest.Version
		}
		pid := 0
		running := false
		if sm.client != nil && !sm.client.Exited() {
			running = true
			if cfg := sm.client.ReattachConfig(); cfg != nil {
				pid = cfg.Pid
			}
		}
		out = append(out, ModuleStatus{
			ID:       sm.entry.ID,
			Version:  ver,
			State:    sm.state,
			PID:      pid,
			Running:  running,
			Restarts: sm.restarts,
			LastErr:  sm.lastErr,
		})
		sm.mu.RUnlock()
	}
	return out
}

// SetModuleEnabled stops or starts a supervised module's child process.
func (s *Supervisor) SetModuleEnabled(ctx context.Context, moduleID string, enabled bool) error {
	s.mu.RLock()
	sm, ok := s.modules[moduleID]
	s.mu.RUnlock()
	if !ok {
		return nil
	}

	if !enabled {
		sm.mu.Lock()
		if sm.stopCh != nil {
			select {
			case <-sm.stopCh:
			default:
				close(sm.stopCh)
			}
			sm.stopCh = nil
		}
		if sm.client != nil {
			sm.client.Kill()
			sm.client = nil
		}
		sm.mod = nil
		sm.state = StateStopped
		sm.lastErr = ""
		sm.mu.Unlock()
		slog.Info("Module stopped", "module", moduleID)
		return nil
	}

	sm.mu.Lock()
	if sm.client != nil && !sm.client.Exited() && sm.state == StateReady {
		sm.mu.Unlock()
		return nil
	}
	sm.stopCh = make(chan struct{})
	sm.state = StateStarting
	sm.lastErr = ""
	sm.mu.Unlock()

	if err := s.launchOnce(ctx, sm); err != nil {
		sm.mu.Lock()
		sm.state = StateFailed
		sm.lastErr = err.Error()
		sm.mu.Unlock()
		return err
	}

	go s.superviseLoop(sm)
	return nil
}

// WatchDir polls dir in DEV_MODE and hot-reloads any module binary whose SHA-256 changes.
func (s *Supervisor) WatchDir(ctx context.Context, dir string) {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			entries, err := registry.DiscoverBinaries(dir)
			if err != nil {
				continue
			}
			for _, e := range entries {
				s.mu.RLock()
				sm, exists := s.modules[e.ID]
				s.mu.RUnlock()
				if !exists {
					if err := s.StartModule(ctx, e); err != nil {
						slog.Warn("hot-start module failed", "module", e.ID, "error", err)
					}
					continue
				}
				sm.mu.RLock()
				same := bytes.Equal(sm.entry.Checksum, e.Checksum)
				stopped := sm.state == StateStopped
				sm.mu.RUnlock()
				if stopped {
					continue
				}
				if !same {
					slog.Info("Detected updated module binary; hot-reloading", "module", e.ID)
					s.reloadModule(ctx, sm, e)
				}
			}
		}
	}
}

func (s *Supervisor) reloadModule(ctx context.Context, sm *supervisedModule, next registry.BinaryEntry) {
	sm.mu.Lock()
	if sm.client != nil {
		sm.client.Kill()
		sm.client = nil
	}
	sm.entry = next
	sm.state = StateStarting
	sm.restarts++
	sm.mu.Unlock()

	if err := s.launchOnce(ctx, sm); err != nil {
		sm.mu.Lock()
		sm.state = StateFailed
		sm.lastErr = err.Error()
		sm.mu.Unlock()
		slog.Error("module hot-reload failed", "module", next.ID, "error", err)
	}
}

// StopAll gracefully stops supervision and kills all running module child processes.
func (s *Supervisor) StopAll(_ context.Context) {
	s.mu.RLock()
	mods := make([]*supervisedModule, 0, len(s.modules))
	for _, sm := range s.modules {
		mods = append(mods, sm)
	}
	s.mu.RUnlock()

	for _, sm := range mods {
		sm.mu.Lock()
		if sm.stopCh != nil {
			select {
			case <-sm.stopCh:
			default:
				close(sm.stopCh)
			}
			sm.stopCh = nil
		}
		if sm.client != nil {
			sm.client.Kill()
			sm.client = nil
		}
		sm.mod = nil
		sm.state = StateStopped
		sm.mu.Unlock()
	}
}
