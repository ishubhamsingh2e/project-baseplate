package system

import (
	"context"
	"crypto/ed25519"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/audit"
	"github.com/project-baseplate/baseplate/host/internal/auth"
	"github.com/project-baseplate/baseplate/host/internal/authz"
	"github.com/project-baseplate/baseplate/host/internal/config"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
	"github.com/project-baseplate/baseplate/host/internal/platform/logging"
	"github.com/project-baseplate/baseplate/host/internal/platform/notify"
	"github.com/project-baseplate/baseplate/host/internal/platform/plugins"
	"github.com/project-baseplate/baseplate/host/internal/platform/scheduler"
	"github.com/project-baseplate/baseplate/host/internal/platform/updates"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
)

// ModuleProvider exposes runtime module statuses for the System Modules page.
type ModuleProvider interface {
	Statuses() []supervisor.ModuleStatus
	SetModuleEnabled(ctx context.Context, moduleID string, enabled bool) error
}

// Service handles /api/system/* endpoints for platform settings, auth policies, RBAC, services, and operations.
type Service struct {
	pool      *pgxpool.Pool
	cfg       config.Config
	az        *authz.Service
	audit     *audit.Service
	modules   ModuleProvider
	logger    *logging.Manager
	scheduler *scheduler.Service
	notifier  *notify.Service
	updater   *updates.Manager
	files     files.Storage
	onRestart func()

	mu           sync.RWMutex
	memSettings  map[string]map[string]any // tenantID:namespace -> map
	memPolicies  map[string]AuthPolicy
	memProviders map[string][]AuthProvider
	memRoles     map[string][]RoleRecord
	memWebhooks  map[string][]WebhookEndpoint
	memModules   map[string]bool
}

// NewService constructs a system configuration and RBAC API service.
func NewService(pool *pgxpool.Pool, cfg config.Config, az *authz.Service, auditSvc *audit.Service, modules ModuleProvider) *Service {
	return &Service{
		pool:         pool,
		cfg:          cfg,
		az:           az,
		audit:        auditSvc,
		modules:      modules,
		memSettings:  make(map[string]map[string]any),
		memPolicies:  make(map[string]AuthPolicy),
		memProviders: make(map[string][]AuthProvider),
		memRoles:     make(map[string][]RoleRecord),
		memWebhooks:  make(map[string][]WebhookEndpoint),
		memModules:   make(map[string]bool),
	}
}

// SetLogger attaches the platform logging manager for hot-reload, queries, and live tailing.
func (s *Service) SetLogger(mgr *logging.Manager) {
	s.logger = mgr
}

// SetScheduler attaches the native OS scheduled task service.
func (s *Service) SetScheduler(svc *scheduler.Service) {
	s.scheduler = svc
}

// SetRestartHandler registers a callback invoked to gracefully restart the host process.
func (s *Service) SetRestartHandler(fn func()) {
	s.onRestart = fn
}

// SetNotifier attaches the platform notification service for inbox queries and live SSE push.
func (s *Service) SetNotifier(n *notify.Service) {
	s.notifier = n
}

// SetUpdater attaches the platform/plugin/module update & rollback manager.
func (s *Service) SetUpdater(u *updates.Manager) {
	s.updater = u
}

// Routes mounts /api/system/* endpoints on r. Caller must wrap with auth.RequireAuth.
func (s *Service) Routes(r chi.Router) {
	r.With(requirePerm("system.config.read", "platform.notifications.manage", "platform.files.manage", "platform.reporting.manage")).
		Get("/settings/{namespace}", s.handleGetSettings)
	r.With(requirePerm("system.config.write", "platform.notifications.manage", "platform.files.manage", "platform.reporting.manage")).
		Put("/settings/{namespace}", s.handlePutSettings)

	r.With(requirePerm("system.config.read", "system.modules.manage")).
		Get("/modules", s.handleListModules)
	r.With(requirePerm("system.modules.manage")).
		Patch("/modules/{id}", s.handleToggleModule)
	r.With(requirePerm("system.modules.manage")).
		Post("/plugins/upload", s.handleUploadPlugin)

	r.With(requirePerm("auth.policies.read")).Get("/auth/policies", s.handleGetAuthPolicies)
	r.With(requirePerm("auth.policies.write")).Put("/auth/policies", s.handlePutAuthPolicies)

	r.With(requirePerm("auth.providers.read")).Get("/auth/providers", s.handleListAuthProviders)
	r.With(requirePerm("auth.providers.write")).Post("/auth/providers", s.handleCreateAuthProvider)
	r.With(requirePerm("auth.providers.write")).Put("/auth/providers/{id}", s.handleUpdateAuthProvider)
	r.With(requirePerm("auth.providers.write")).Delete("/auth/providers/{id}", s.handleDeleteAuthProvider)

	r.With(requirePerm("auth.roles.read")).Get("/rbac/permissions", s.handleListPermissions)
	r.With(requirePerm("auth.roles.read")).Get("/rbac/roles", s.handleListRoles)
	r.With(requirePerm("auth.roles.write")).Post("/rbac/roles", s.handleCreateRole)
	r.With(requirePerm("auth.roles.write")).Put("/rbac/roles/{id}", s.handleUpdateRole)
	r.With(requirePerm("auth.roles.write")).Delete("/rbac/roles/{id}", s.handleDeleteRole)
	r.With(requirePerm("auth.roles.read")).Get("/rbac/users", s.handleListUsers)
	r.With(requirePerm("reporting.view", "reporting.sql.execute", "auth.roles.read")).Get("/directory/users", s.handleDirectoryUsers)
	r.With(requirePerm("auth.roles.write")).Put("/rbac/users/{id}/roles", s.handleSetUserRoles)

	r.With(requirePerm("platform.webhooks.manage")).Get("/webhooks", s.handleListWebhooks)
	r.With(requirePerm("platform.webhooks.manage")).Post("/webhooks", s.handleCreateWebhook)
	r.With(requirePerm("platform.webhooks.manage")).Put("/webhooks/{id}", s.handleUpdateWebhook)
	r.With(requirePerm("platform.webhooks.manage")).Delete("/webhooks/{id}", s.handleDeleteWebhook)

	r.With(requirePerm("platform.audit.read")).Get("/audit-logs", s.handleListAuditLogs)
	r.With(requirePerm("platform.audit.read")).Get("/audit-logs/export", s.handleExportAuditLogs)
	r.With(requirePerm("platform.jobs.read")).Get("/jobs/status", s.handleJobsStatus)
	r.With(requirePerm("platform.logs.read")).Get("/logs/tail", s.handleTailLogs)
	r.With(requirePerm("system.runtime.restart")).Post("/restart", s.handleRestartApplication)
	r.Get("/notifications/stream", s.handleNotificationsStream)
	r.Post("/files/upload", s.handleFileUpload)
	r.With(requirePerm("system.updates.manage")).Post("/updates/upload", s.handleUploadPluginUpdate)
}

func requirePerm(allowed ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			p, ok := auth.PrincipalFromRequest(r.Context())
			if !ok {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			if slices.Contains(p.Permissions, "*") {
				next.ServeHTTP(w, r)
				return
			}
			for _, perm := range allowed {
				if slices.Contains(p.Permissions, perm) {
					next.ServeHTTP(w, r)
					return
				}
			}
			http.Error(w, "forbidden", http.StatusForbidden)
		})
	}
}

func namespacePerm(ns string, write bool) string {
	switch ns {
	case "system":
		if write {
			return "system.config.write"
		}
		return "system.config.read"
	case "notifications":
		return "platform.notifications.manage"
	case "files":
		return "platform.files.manage"
	case "reporting":
		return "platform.reporting.manage"
	case "logging":
		if write {
			return "platform.logs.manage"
		}
		return "platform.logs.read"
	default:
		return ""
	}
}

func hasPerm(r *http.Request, perm string) bool {
	if perm == "" {
		return false
	}
	p, ok := auth.PrincipalFromRequest(r.Context())
	if !ok {
		return false
	}
	return slices.Contains(p.Permissions, "*") || slices.Contains(p.Permissions, perm)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Service) recordAudit(ctx context.Context, tenantID, actorID, table, op, recordID string, payload any) {
	if s.audit == nil {
		return
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		slog.ErrorContext(ctx, "audit payload marshal failed", "table", table, "op", op, "err", err)
		return
	}
	if err := s.audit.Record(ctx, tenantID, actorID, table, op, recordID, raw); err != nil {
		slog.ErrorContext(ctx, "audit record failed", "table", table, "op", op, "record_id", recordID, "err", err)
	}
}

func (s *Service) defaultSettings(ns string) map[string]any {
	switch ns {
	case "system":
		return map[string]any{
			"appName":      config.AppName,
			"supportEmail": "support@baseplate.local",
			"timezone":     "UTC",
			"dateFormat":   "YYYY-MM-DD",
			"maintenance":  false,
		}
	case "reporting":
		return map[string]any{
			"retentionDays":       30,
			"asyncRowThreshold":   1000,
			"includeAuditHeaders": true,
		}
	case "logging":
		def := logging.DefaultConfig(s.cfg.DataDir)
		raw, _ := json.Marshal(def)
		var m map[string]any
		_ = json.Unmarshal(raw, &m)
		if m == nil {
			m = map[string]any{}
		}
		return m
	default:
		return map[string]any{}
	}
}

func maskSettingSecrets(ns string, vals map[string]any) {
	if ns == "notifications" {
		if pw, ok := vals["smtpPass"].(string); ok && pw != "" {
			vals["smtpPass"] = "********"
		}
	}
}

func (s *Service) handleGetSettings(w http.ResponseWriter, r *http.Request) {
	ns := chi.URLParam(r, "namespace")
	perm := namespacePerm(ns, false)
	if !hasPerm(r, perm) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	p, _ := auth.PrincipalFromRequest(r.Context())
	merged := s.defaultSettings(ns)

	if s.pool == nil {
		s.mu.RLock()
		if stored, ok := s.memSettings[p.TenantID+":"+ns]; ok {
			for k, v := range stored {
				merged[k] = v
			}
		}
		s.mu.RUnlock()
		maskSettingSecrets(ns, merged)
		writeJSON(w, http.StatusOK, merged)
		return
	}

	var raw []byte
	err := s.pool.QueryRow(r.Context(), `
		SELECT value_json
		FROM platform.settings
		WHERE tenant_id = $1 AND key = $2`,
		p.TenantID, ns,
	).Scan(&raw)
	if err == nil && len(raw) > 0 {
		var stored map[string]any
		if json.Unmarshal(raw, &stored) == nil {
			for k, v := range stored {
				if k != "runtime" {
					merged[k] = v
				}
			}
		}
	}
	maskSettingSecrets(ns, merged)
	writeJSON(w, http.StatusOK, merged)
}

func (s *Service) handlePutSettings(w http.ResponseWriter, r *http.Request) {
	ns := chi.URLParam(r, "namespace")
	perm := namespacePerm(ns, true)
	if !hasPerm(r, perm) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	p, _ := auth.PrincipalFromRequest(r.Context())

	var body map[string]any
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	delete(body, "runtime")
	if ns == "notifications" && body["smtpPass"] == "********" {
		delete(body, "smtpPass")
	}

	if s.pool == nil {
		s.mu.Lock()
		key := p.TenantID + ":" + ns
		cur := s.memSettings[key]
		if cur == nil {
			cur = make(map[string]any)
		}
		for k, v := range body {
			cur[k] = v
		}
		s.memSettings[key] = cur
		s.mu.Unlock()
		s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.settings", "UPDATE", ns, body)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}

	// Merge with existing value_json so omitted masked secrets are preserved.
	existing := map[string]any{}
	var rawExisting []byte
	if err := s.pool.QueryRow(r.Context(), `
		SELECT value_json FROM platform.settings WHERE tenant_id = $1 AND key = $2`,
		p.TenantID, ns,
	).Scan(&rawExisting); err == nil && len(rawExisting) > 0 {
		_ = json.Unmarshal(rawExisting, &existing)
	}
	for k, v := range body {
		existing[k] = v
	}
	encoded, _ := json.Marshal(existing)
	if _, err := s.pool.Exec(r.Context(), `
		INSERT INTO platform.settings (tenant_id, key, value_json, updated_by, updated_at)
		VALUES ($1, $2, $3::jsonb, $4, now())
		ON CONFLICT (tenant_id, key) DO UPDATE
		SET value_json = EXCLUDED.value_json,
		    updated_by = EXCLUDED.updated_by,
		    updated_at = now()`,
		p.TenantID, ns, string(encoded), p.UserID,
	); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.settings", "UPDATE", ns, body)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type ModuleView struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Version string `json:"version"`
	State   string `json:"state"`
	Enabled bool   `json:"enabled"`
	PID     int    `json:"pid"`
	Running bool   `json:"running"`
}

func (s *Service) handleListModules(w http.ResponseWriter, r *http.Request) {
	items := []ModuleView{}
	if s.modules != nil {
		for _, st := range s.modules.Statuses() {
			enabled := true
			s.mu.RLock()
			if v, ok := s.memModules[st.ID]; ok {
				enabled = v
			}
			s.mu.RUnlock()
			items = append(items, ModuleView{
				ID:      st.ID,
				Name:    st.ID,
				Version: st.Version,
				State:   string(st.State),
				Enabled: enabled,
				PID:     st.PID,
				Running: st.Running,
			})
		}
	}
	if s.pool != nil {
		rows, err := s.pool.Query(r.Context(), `
			SELECT id, name, version, status, enabled
			FROM platform.installed_modules
			ORDER BY id`)
		if err == nil {
			defer rows.Close()
			byID := make(map[string]int, len(items))
			for i, it := range items {
				byID[it.ID] = i
			}
			for rows.Next() {
				var m ModuleView
				if err := rows.Scan(&m.ID, &m.Name, &m.Version, &m.State, &m.Enabled); err == nil {
					if idx, exists := byID[m.ID]; exists {
						items[idx].Name = m.Name
						items[idx].Enabled = m.Enabled
					} else {
						items = append(items, m)
					}
				}
			}
		}
	}
	writeJSON(w, http.StatusOK, items)
}

func (s *Service) handleToggleModule(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if s.modules != nil {
		if err := s.modules.SetModuleEnabled(r.Context(), id, body.Enabled); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memModules[id] = body.Enabled
		s.mu.Unlock()
	} else {
		_, _ = s.pool.Exec(r.Context(), `
			UPDATE platform.installed_modules
			SET enabled = $2, updated_at = now()
			WHERE id = $1`, id, body.Enabled)
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.installed_modules", "UPDATE", id, body)
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "enabled": body.Enabled})
}

func parseTrustedPubKeys(raw string) []ed25519.PublicKey {
	var keys []ed25519.PublicKey
	for _, part := range strings.Split(raw, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		b, err := hex.DecodeString(part)
		if err == nil && len(b) == ed25519.PublicKeySize {
			keys = append(keys, ed25519.PublicKey(b))
		}
	}
	return keys
}

func (s *Service) handleUploadPlugin(w http.ResponseWriter, r *http.Request) {
	pubKeys := parseTrustedPubKeys(s.cfg.PluginPubKeys)
	if len(pubKeys) == 0 {
		http.Error(w, "no trusted plugin public keys configured (PLUGIN_TRUSTED_PUBKEYS)", http.StatusForbidden)
		return
	}
	if err := r.ParseMultipartForm(128 << 20); err != nil {
		http.Error(w, "invalid multipart upload", http.StatusBadRequest)
		return
	}
	file, _, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "missing plugin file field", http.StatusBadRequest)
		return
	}
	defer file.Close()

	tmpFile, err := os.CreateTemp("", "baseplate-plugin-*.plugin")
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	tmpPath := tmpFile.Name()
	defer func() { _ = os.Remove(tmpPath) }()

	if _, err := io.Copy(tmpFile, io.LimitReader(file, 256<<20)); err != nil {
		_ = tmpFile.Close()
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if err := tmpFile.Close(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	pkg, err := plugins.VerifyAndUnpack(tmpPath, s.cfg.ModulesDir, pubKeys)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, plugins.ErrUntrustedSignature) {
			status = http.StatusForbidden
		}
		http.Error(w, err.Error(), status)
		return
	}

	p, _ := auth.PrincipalFromRequest(r.Context())
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.installed_modules", "UPLOAD", pkg.Manifest.ID, map[string]any{
		"version": pkg.Manifest.Version,
		"sha256":  pkg.SHA256Hex,
		"path":    pkg.BinaryPath,
	})
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"id":      pkg.Manifest.ID,
		"name":    pkg.Manifest.Name,
		"version": pkg.Manifest.Version,
		"path":    pkg.BinaryPath,
		"sha256":  pkg.SHA256Hex,
	})
}

func (s *Service) handleTailLogs(w http.ResponseWriter, r *http.Request) {
	if s.logger == nil {
		http.Error(w, "logging manager unavailable", http.StatusServiceUnavailable)
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	ch, unsub := s.logger.Subscribe()
	defer unsub()

	for {
		select {
		case <-r.Context().Done():
			return
		case rec, ok := <-ch:
			if !ok {
				return
			}
			b, err := json.Marshal(rec)
			if err != nil {
				continue
			}
			_, _ = w.Write([]byte("data: "))
			_, _ = w.Write(b)
			_, _ = w.Write([]byte("\n\n"))
			flusher.Flush()
		}
	}
}

type AuthPolicy struct {
	MinPasswordLength    int  `json:"minPasswordLength"`
	MinPasswordLengthMFA int  `json:"minPasswordLengthMfa"`
	PasswordExpiryDays   int  `json:"passwordExpiryDays"`
	RequireMFA           bool `json:"requireMfa"`
	SessionIdleMinutes   int  `json:"sessionIdleMinutes"`
	SessionMaxHours      int  `json:"sessionMaxHours"`
	AllowSelfSignup      bool `json:"allowSelfSignup"`
}

func defaultAuthPolicy() AuthPolicy {
	return AuthPolicy{
		MinPasswordLength:    15,
		MinPasswordLengthMFA: 8,
		PasswordExpiryDays:   0,
		RequireMFA:           false,
		SessionIdleMinutes:   30,
		SessionMaxHours:      12,
		AllowSelfSignup:      false,
	}
}

func (s *Service) handleGetAuthPolicies(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	pol := defaultAuthPolicy()
	if s.pool == nil {
		s.mu.RLock()
		if v, ok := s.memPolicies[p.TenantID]; ok {
			pol = v
		}
		s.mu.RUnlock()
		writeJSON(w, http.StatusOK, pol)
		return
	}
	_ = s.pool.QueryRow(r.Context(), `
		SELECT min_password_length, min_password_length_mfa, password_expiry_days,
		       require_mfa, session_idle_minutes, session_max_hours, allow_self_signup
		FROM platform.auth_policies
		WHERE tenant_id = $1`, p.TenantID,
	).Scan(
		&pol.MinPasswordLength,
		&pol.MinPasswordLengthMFA,
		&pol.PasswordExpiryDays,
		&pol.RequireMFA,
		&pol.SessionIdleMinutes,
		&pol.SessionMaxHours,
		&pol.AllowSelfSignup,
	)
	writeJSON(w, http.StatusOK, pol)
}

func (s *Service) handlePutAuthPolicies(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	var pol AuthPolicy
	if err := json.NewDecoder(r.Body).Decode(&pol); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memPolicies[p.TenantID] = pol
		s.mu.Unlock()
		s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.auth_policies", "UPDATE", p.TenantID, pol)
		writeJSON(w, http.StatusOK, pol)
		return
	}
	if _, err := s.pool.Exec(r.Context(), `
		INSERT INTO platform.auth_policies (
			tenant_id, min_password_length, min_password_length_mfa, password_expiry_days,
			require_mfa, session_idle_minutes, session_max_hours, allow_self_signup, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
		ON CONFLICT (tenant_id) DO UPDATE SET
			min_password_length = EXCLUDED.min_password_length,
			min_password_length_mfa = EXCLUDED.min_password_length_mfa,
			password_expiry_days = EXCLUDED.password_expiry_days,
			require_mfa = EXCLUDED.require_mfa,
			session_idle_minutes = EXCLUDED.session_idle_minutes,
			session_max_hours = EXCLUDED.session_max_hours,
			allow_self_signup = EXCLUDED.allow_self_signup,
			updated_at = now()`,
		p.TenantID, pol.MinPasswordLength, pol.MinPasswordLengthMFA, pol.PasswordExpiryDays,
		pol.RequireMFA, pol.SessionIdleMinutes, pol.SessionMaxHours, pol.AllowSelfSignup,
	); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.auth_policies", "UPDATE", p.TenantID, pol)
	writeJSON(w, http.StatusOK, pol)
}

type AuthProvider struct {
	ID               string `json:"id"`
	Slug             string `json:"slug"`
	Kind             string `json:"kind"`
	Name             string `json:"name"`
	Protocol         string `json:"protocol"`
	IssuerURL        string `json:"issuerUrl"`
	AuthorizationURL string `json:"authorizationUrl"`
	TokenURL         string `json:"tokenUrl"`
	UserinfoURL      string `json:"userinfoUrl"`
	Scopes           string `json:"scopes"`
	ClientID         string `json:"clientId"`
	ClientSecret     string `json:"clientSecret,omitempty"`
	Enabled          bool   `json:"enabled"`
	AutoProvision    bool   `json:"autoProvision"`
	DefaultRoleID    string `json:"defaultRoleId,omitempty"`
}

func (s *Service) handleListAuthProviders(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	saved, err := s.listSavedAuthProviders(r.Context(), p.TenantID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, mergePresetsWithSaved(saved))
}

func (s *Service) handleCreateAuthProvider(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body AuthProvider
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	body.ID = uuid.NewString()
	body.Protocol = auth.NormalizeProtocol(body.Protocol)
	if body.Enabled {
		if err := auth.VerifyProviderConfig(r.Context(), body.Protocol, body.IssuerURL, body.AuthorizationURL, body.TokenURL, body.UserinfoURL, body.ClientID); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
	}
	if body.Slug == "" {
		body.Slug = auth.SanitizeProviderSlug(body.Name)
		if body.Slug == "" {
			body.Slug = body.ID
		}
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memProviders[p.TenantID] = append(s.memProviders[p.TenantID], body)
		s.mu.Unlock()
		s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.auth_providers", "INSERT", body.ID, body.Name)
		body.ClientSecret = ""
		writeJSON(w, http.StatusCreated, body)
		return
	}
	if _, err := s.pool.Exec(r.Context(), `
		INSERT INTO platform.auth_providers (
			id, tenant_id, slug, kind, name, protocol,
			issuer_url, authorization_url, token_url, userinfo_url, scopes,
			client_id, client_secret_enc, enabled, auto_provision, default_role_id
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NULLIF($16, '')::uuid)`,
		body.ID, p.TenantID, body.Slug, body.Kind, body.Name, body.Protocol,
		body.IssuerURL, body.AuthorizationURL, body.TokenURL, body.UserinfoURL, body.Scopes,
		body.ClientID, body.ClientSecret, body.Enabled, body.AutoProvision, body.DefaultRoleID,
	); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.auth_providers", "INSERT", body.ID, body.Name)
	body.ClientSecret = ""
	writeJSON(w, http.StatusCreated, body)
}

func (s *Service) handleUpdateAuthProvider(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body AuthProvider
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	body.Protocol = auth.NormalizeProtocol(body.Protocol)
	if body.Enabled {
		if err := auth.VerifyProviderConfig(r.Context(), body.Protocol, body.IssuerURL, body.AuthorizationURL, body.TokenURL, body.UserinfoURL, body.ClientID); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memProviders[p.TenantID]
		for i := range list {
			if list[i].ID == id {
				if body.ClientSecret == "" || body.ClientSecret == "********" {
					body.ClientSecret = list[i].ClientSecret
				}
				if body.Slug == "" {
					body.Slug = list[i].Slug
				}
				body.ID = id
				list[i] = body
				break
			}
		}
		s.memProviders[p.TenantID] = list
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	if body.ClientSecret == "" || body.ClientSecret == "********" {
		_, err := s.pool.Exec(r.Context(), `
			UPDATE platform.auth_providers
			SET kind = $3, name = $4, protocol = $5,
			    issuer_url = $6, authorization_url = $7, token_url = $8, userinfo_url = $9, scopes = $10,
			    client_id = $11, enabled = $12, auto_provision = $13,
			    default_role_id = NULLIF($14, '')::uuid, updated_at = now()
			WHERE id = $1 AND tenant_id = $2`,
			id, p.TenantID, body.Kind, body.Name, body.Protocol,
			body.IssuerURL, body.AuthorizationURL, body.TokenURL, body.UserinfoURL, body.Scopes,
			body.ClientID, body.Enabled, body.AutoProvision, body.DefaultRoleID,
		)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	} else {
		_, err := s.pool.Exec(r.Context(), `
			UPDATE platform.auth_providers
			SET kind = $3, name = $4, protocol = $5,
			    issuer_url = $6, authorization_url = $7, token_url = $8, userinfo_url = $9, scopes = $10,
			    client_id = $11, client_secret_enc = $12, enabled = $13, auto_provision = $14,
			    default_role_id = NULLIF($15, '')::uuid, updated_at = now()
			WHERE id = $1 AND tenant_id = $2`,
			id, p.TenantID, body.Kind, body.Name, body.Protocol,
			body.IssuerURL, body.AuthorizationURL, body.TokenURL, body.UserinfoURL, body.Scopes,
			body.ClientID, body.ClientSecret, body.Enabled, body.AutoProvision, body.DefaultRoleID,
		)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.auth_providers", "UPDATE", id, body.Name)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Service) handleDeleteAuthProvider(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		s.mu.Lock()
		list := s.memProviders[p.TenantID]
		filtered := list[:0]
		for _, item := range list {
			if item.ID != id {
				filtered = append(filtered, item)
			}
		}
		s.memProviders[p.TenantID] = filtered
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	if _, err := s.pool.Exec(r.Context(), `UPDATE platform.auth_providers SET deleted_at = now(), enabled = FALSE WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`, id, p.TenantID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.auth_providers", "DELETE", id, nil)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type PermissionView struct {
	Key         string `json:"key"`
	Module      string `json:"module"`
	Description string `json:"description"`
}

func (s *Service) handleListPermissions(w http.ResponseWriter, r *http.Request) {
	if s.pool == nil {
		out := make([]PermissionView, 0, len(PlatformPermissions))
		for _, spec := range PlatformPermissions {
			out = append(out, PermissionView{Key: spec.Key, Module: spec.Module, Description: spec.Description})
		}
		writeJSON(w, http.StatusOK, out)
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT key, module, description
		FROM platform.permissions
		WHERE retired_at IS NULL
		ORDER BY module, key`)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	out := []PermissionView{}
	for rows.Next() {
		var pv PermissionView
		if err := rows.Scan(&pv.Key, &pv.Module, &pv.Description); err == nil {
			out = append(out, pv)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

type RoleRecord struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	IsSystem    bool     `json:"isSystem"`
	Permissions []string `json:"permissions"`
}

func (s *Service) handleListRoles(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		s.mu.RLock()
		list := slices.Clone(s.memRoles[p.TenantID])
		s.mu.RUnlock()
		if list == nil {
			list = []RoleRecord{}
		}
		writeJSON(w, http.StatusOK, list)
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT r.id, r.name, r.description, r.is_system,
		       COALESCE(array_agg(rp.permission) FILTER (WHERE rp.permission IS NOT NULL), '{}')
		FROM platform.roles r
		LEFT JOIN platform.role_permissions rp ON rp.role_id = r.id
		WHERE r.tenant_id = $1 AND r.deleted_at IS NULL
		GROUP BY r.id
		ORDER BY r.is_system DESC, r.name`, p.TenantID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	list := []RoleRecord{}
	for rows.Next() {
		var rr RoleRecord
		if err := rows.Scan(&rr.ID, &rr.Name, &rr.Description, &rr.IsSystem, &rr.Permissions); err == nil {
			list = append(list, rr)
		}
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Service) handleCreateRole(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body RoleRecord
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	body.ID = uuid.NewString()
	if body.Permissions == nil {
		body.Permissions = []string{}
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memRoles[p.TenantID] = append(s.memRoles[p.TenantID], body)
		s.mu.Unlock()
		s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.roles", "INSERT", body.ID, body)
		writeJSON(w, http.StatusCreated, body)
		return
	}
	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	if _, err := tx.Exec(r.Context(), `
		INSERT INTO platform.roles (id, tenant_id, name, description, is_system)
		VALUES ($1, $2, $3, $4, FALSE)`,
		body.ID, p.TenantID, body.Name, body.Description,
	); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	for _, perm := range body.Permissions {
		if _, err := tx.Exec(r.Context(), `
			INSERT INTO platform.role_permissions (role_id, permission)
			VALUES ($1, $2) ON CONFLICT DO NOTHING`,
			body.ID, perm,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.roles", "INSERT", body.ID, body)
	writeJSON(w, http.StatusCreated, body)
}

func (s *Service) handleUpdateRole(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body RoleRecord
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memRoles[p.TenantID]
		for i := range list {
			if list[i].ID == id {
				body.ID = id
				list[i] = body
				break
			}
		}
		s.memRoles[p.TenantID] = list
		s.mu.Unlock()
		s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.roles", "UPDATE", id, body)
		writeJSON(w, http.StatusOK, body)
		return
	}
	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	if _, err := tx.Exec(r.Context(), `
		UPDATE platform.roles
		SET name = $3, description = $4
		WHERE id = $1 AND tenant_id = $2`,
		id, p.TenantID, body.Name, body.Description,
	); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if _, err := tx.Exec(r.Context(), `DELETE FROM platform.role_permissions WHERE role_id = $1`, id); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	for _, perm := range body.Permissions {
		if _, err := tx.Exec(r.Context(), `
			INSERT INTO platform.role_permissions (role_id, permission)
			VALUES ($1, $2) ON CONFLICT DO NOTHING`,
			id, perm,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.roles", "UPDATE", id, body)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Service) handleDeleteRole(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		s.mu.Lock()
		list := s.memRoles[p.TenantID]
		filtered := list[:0]
		for _, item := range list {
			if item.ID != id {
				filtered = append(filtered, item)
			}
		}
		s.memRoles[p.TenantID] = filtered
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	if _, err := s.pool.Exec(r.Context(), `UPDATE platform.roles SET deleted_at = now() WHERE id = $1 AND tenant_id = $2 AND is_system = FALSE AND deleted_at IS NULL`, id, p.TenantID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.roles", "DELETE", id, nil)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type UserAccessView struct {
	ID           string   `json:"id"`
	Email        string   `json:"email"`
	UserType     string   `json:"userType"`
	IsSuperAdmin bool     `json:"isSuperAdmin"`
	IsActive     bool     `json:"isActive"`
	RoleIDs      []string `json:"roleIds"`
}

func (s *Service) handleListUsers(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		writeJSON(w, http.StatusOK, []UserAccessView{})
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT u.id, u.email, u.user_type, u.is_super_admin, u.is_active,
		       COALESCE(array_agg(ur.role_id::text) FILTER (WHERE ur.role_id IS NOT NULL), '{}')
		FROM platform.users u
		LEFT JOIN platform.user_roles ur ON ur.user_id = u.id
		WHERE u.tenant_id = $1 AND u.deleted_at IS NULL
		GROUP BY u.id
		ORDER BY u.email`, p.TenantID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	out := []UserAccessView{}
	for rows.Next() {
		var u UserAccessView
		if err := rows.Scan(&u.ID, &u.Email, &u.UserType, &u.IsSuperAdmin, &u.IsActive, &u.RoleIDs); err == nil {
			out = append(out, u)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

type DirectoryUser struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

func (s *Service) handleDirectoryUsers(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		writeJSON(w, http.StatusOK, []DirectoryUser{})
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	rows, err := s.pool.Query(r.Context(), `
		SELECT id::text, email
		FROM platform.users
		WHERE tenant_id = $1
		  AND deleted_at IS NULL
		  AND is_active = TRUE
		  AND ($2 = '' OR email ILIKE '%' || $2 || '%')
		ORDER BY email
		LIMIT 100`, p.TenantID, q)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	out := make([]DirectoryUser, 0)
	for rows.Next() {
		var u DirectoryUser
		if err := rows.Scan(&u.ID, &u.Email); err == nil {
			out = append(out, u)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Service) handleSetUserRoles(w http.ResponseWriter, r *http.Request) {
	userID := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body struct {
		RoleIDs []string `json:"roleIds"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if s.pool == nil {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	if _, err := tx.Exec(r.Context(), `DELETE FROM platform.user_roles WHERE user_id = $1`, userID); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	for _, rid := range body.RoleIDs {
		if _, err := tx.Exec(r.Context(), `
			INSERT INTO platform.user_roles (user_id, role_id)
			VALUES ($1, $2) ON CONFLICT DO NOTHING`,
			userID, rid,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.user_roles", "UPDATE", userID, body)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type WebhookEndpoint struct {
	ID           string   `json:"id"`
	URL          string   `json:"url"`
	Secret       string   `json:"secret,omitempty"`
	Events       []string `json:"events"`
	Enabled      bool     `json:"enabled"`
	FailureCount int      `json:"failureCount"`
}

func (s *Service) handleListWebhooks(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		s.mu.RLock()
		list := slices.Clone(s.memWebhooks[p.TenantID])
		s.mu.RUnlock()
		if list == nil {
			list = []WebhookEndpoint{}
		}
		writeJSON(w, http.StatusOK, list)
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT id, url, events, enabled, failure_count
		FROM platform.webhook_endpoints
		WHERE tenant_id = $1 AND deleted_at IS NULL
		ORDER BY created_at DESC`, p.TenantID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	list := []WebhookEndpoint{}
	for rows.Next() {
		var wh WebhookEndpoint
		if err := rows.Scan(&wh.ID, &wh.URL, &wh.Events, &wh.Enabled, &wh.FailureCount); err == nil {
			wh.Secret = "********"
			list = append(list, wh)
		}
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Service) handleCreateWebhook(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body WebhookEndpoint
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	body.ID = uuid.NewString()
	if body.Events == nil {
		body.Events = []string{}
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memWebhooks[p.TenantID] = append(s.memWebhooks[p.TenantID], body)
		s.mu.Unlock()
		writeJSON(w, http.StatusCreated, body)
		return
	}
	if _, err := s.pool.Exec(r.Context(), `
		INSERT INTO platform.webhook_endpoints (id, tenant_id, url, secret_enc, events, enabled)
		VALUES ($1, $2, $3, $4, $5, $6)`,
		body.ID, p.TenantID, body.URL, body.Secret, body.Events, body.Enabled,
	); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.webhook_endpoints", "INSERT", body.ID, body.URL)
	body.Secret = "********"
	writeJSON(w, http.StatusCreated, body)
}

func (s *Service) handleUpdateWebhook(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	var body WebhookEndpoint
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if s.pool == nil {
		s.mu.Lock()
		list := s.memWebhooks[p.TenantID]
		for i := range list {
			if list[i].ID == id {
				body.ID = id
				list[i] = body
				break
			}
		}
		s.memWebhooks[p.TenantID] = list
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	_, err := s.pool.Exec(r.Context(), `
		UPDATE platform.webhook_endpoints
		SET url = $3, events = $4, enabled = $5
		WHERE id = $1 AND tenant_id = $2`,
		id, p.TenantID, body.URL, body.Events, body.Enabled,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.webhook_endpoints", "UPDATE", id, body.URL)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Service) handleDeleteWebhook(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		s.mu.Lock()
		list := s.memWebhooks[p.TenantID]
		filtered := list[:0]
		for _, item := range list {
			if item.ID != id {
				filtered = append(filtered, item)
			}
		}
		s.memWebhooks[p.TenantID] = filtered
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	if _, err := s.pool.Exec(r.Context(), `UPDATE platform.webhook_endpoints SET deleted_at = now(), enabled = FALSE WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`, id, p.TenantID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.webhook_endpoints", "DELETE", id, nil)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type AuditLogEntry struct {
	ID          int64     `json:"id"`
	CurrentHash string    `json:"currentHash"`
	TableName   string    `json:"tableName"`
	Operation   string    `json:"operation"`
	RecordID    string    `json:"recordId"`
	ActorID     string    `json:"actorId"`
	CreatedAt   time.Time `json:"createdAt"`
}

func (s *Service) handleListAuditLogs(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		writeJSON(w, http.StatusOK, []AuditLogEntry{})
		return
	}
	tableFilter := strings.TrimSpace(r.URL.Query().Get("table"))
	rows, err := s.pool.Query(r.Context(), `
		SELECT id, current_hash, table_name, operation, record_id, COALESCE(actor_id::text, ''), created_at
		FROM platform.audit_logs
		WHERE tenant_id = $1 AND ($2 = '' OR table_name = $2)
		ORDER BY id DESC
		LIMIT 100`, p.TenantID, tableFilter)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()
	out := []AuditLogEntry{}
	for rows.Next() {
		var e AuditLogEntry
		if err := rows.Scan(&e.ID, &e.CurrentHash, &e.TableName, &e.Operation, &e.RecordID, &e.ActorID, &e.CreatedAt); err == nil {
			out = append(out, e)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Service) handleExportAuditLogs(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	q := r.URL.Query()
	f := auditLogFilter{
		TenantID:  p.TenantID,
		Table:     strings.TrimSpace(q.Get("table")),
		Operation: strings.TrimSpace(q.Get("operation")),
		Search:    strings.TrimSpace(q.Get("search")),
		From:      parseAuditDateParam(q.Get("from"), false),
		To:        parseAuditDateParam(q.Get("to"), true),
		Limit:     50000,
	}
	items, _, _, _, err := s.queryAuditLogEntries(r.Context(), f)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	filename := fmt.Sprintf("audit-logs-%s.csv", time.Now().UTC().Format("20060102-150405"))
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.WriteHeader(http.StatusOK)

	cw := csv.NewWriter(w)
	_ = cw.Write([]string{"ID", "Operation", "Resource", "Record ID", "Actor ID", "SHA-256 Chain", "Timestamp"})
	for _, item := range items {
		_ = cw.Write([]string{
			item.ID,
			item.Operation,
			item.TableName,
			item.RecordID,
			item.ActorID,
			item.CurrentHash,
			item.CreatedAt,
		})
	}
	cw.Flush()
}

func (s *Service) handleRestartApplication(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.system", "RESTART", "host", nil)
	if s.onRestart == nil {
		http.Error(w, "restart handler not configured", http.StatusServiceUnavailable)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"restarting": true,
	})
	time.AfterFunc(250*time.Millisecond, s.onRestart)
}

func (s *Service) handleNotificationsStream(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromRequest(r.Context())
	if !ok {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	if s.notifier == nil {
		http.Error(w, "notification service unavailable", http.StatusServiceUnavailable)
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.WriteHeader(http.StatusOK)
	flusher.Flush()

	ch, cancel := s.notifier.Subscribe(p.TenantID, p.UserID)
	defer cancel()

	for {
		select {
		case <-r.Context().Done():
			return
		case item, open := <-ch:
			if !open {
				return
			}
			b, _ := json.Marshal(item)
			_, _ = fmt.Fprintf(w, "data: %s\n\n", b)
			flusher.Flush()
		}
	}
}

func (s *Service) handleUploadPluginUpdate(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.updater == nil {
		http.Error(w, "update manager not configured", http.StatusServiceUnavailable)
		return
	}
	if err := r.ParseMultipartForm(256 << 20); err != nil {
		http.Error(w, "invalid multipart upload: "+err.Error(), http.StatusBadRequest)
		return
	}
	file, _, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "missing plugin file", http.StatusBadRequest)
		return
	}
	defer file.Close()

	tmp, err := os.CreateTemp("", "bp-upload-*.plugin")
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)

	if _, err := io.Copy(tmp, file); err != nil {
		_ = tmp.Close()
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	_ = tmp.Close()

	releaseNotes := r.FormValue("releaseNotes")
	rec, err := s.updater.InstallPluginArchive(r.Context(), tmpPath, releaseNotes, p.UserID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	s.recordAudit(r.Context(), p.TenantID, p.UserID, "platform.release_history", "UPDATE", rec.TargetID, rec)
	if s.notifier != nil {
		_, _ = s.notifier.Notify(r.Context(), notify.NotificationInput{
			TenantID:  p.TenantID,
			Category:  "system",
			Severity:  "success",
			Title:     fmt.Sprintf("%s %s updated to %s", rec.TargetKind, rec.TargetID, rec.Version),
			Body:      rec.ReleaseNotes,
			ActionURL: "/settings/updates",
		})
	}
	writeJSON(w, http.StatusOK, rec)
}

type OutboxJobView struct {
	ID           int64      `json:"id"`
	DispatchType string     `json:"dispatchType"`
	Kind         string     `json:"kind"`
	DispatchedAt *time.Time `json:"dispatchedAt"`
	CreatedAt    time.Time  `json:"createdAt"`
}

func (s *Service) handleJobsStatus(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.PrincipalFromRequest(r.Context())
	if s.pool == nil {
		writeJSON(w, http.StatusOK, map[string]any{
			"pendingCount": 0,
			"recent":       []OutboxJobView{},
		})
		return
	}
	var pendingCount int
	_ = s.pool.QueryRow(r.Context(), `
		SELECT COUNT(*) FROM platform.outbox WHERE tenant_id = $1 AND dispatched_at IS NULL`,
		p.TenantID,
	).Scan(&pendingCount)

	rows, err := s.pool.Query(r.Context(), `
		SELECT id, dispatch_type, kind, dispatched_at, created_at
		FROM platform.outbox
		WHERE tenant_id = $1
		ORDER BY id DESC
		LIMIT 50`, p.TenantID)
	recent := []OutboxJobView{}
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var j OutboxJobView
			if err := rows.Scan(&j.ID, &j.DispatchType, &j.Kind, &j.DispatchedAt, &j.CreatedAt); err == nil {
				recent = append(recent, j)
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"pendingCount": pendingCount,
		"recent":       recent,
	})
}
