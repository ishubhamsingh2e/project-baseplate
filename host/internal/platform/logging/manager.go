package logging

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

const settingsNamespace = "logging"

// Manager coordinates asynchronous log normalization, redaction, routing, and lifecycle maintenance.
type Manager struct {
	dataDir string
	cfgMu   sync.RWMutex
	cfg     Config
	red     *redactor

	fw *FileWriter
	db *dbStore

	ch     chan Record
	doneCh chan struct{}
	closed atomic.Bool

	subMu sync.RWMutex
	subs  map[chan Record]struct{}

	dropped atomic.Int64
}

// NewManager constructs and starts a Manager with async batching.
func NewManager(pool *pgxpool.Pool, dataDir string) *Manager {
	cfg := DefaultConfig(dataDir)
	m := &Manager{
		dataDir: dataDir,
		cfg:     cfg,
		red:     compileRedactor(cfg.RedactKeys, cfg.RedactPatterns),
		fw:      newFileWriter(),
		db:      newDBStore(pool),
		ch:      make(chan Record, 4096),
		doneCh:  make(chan struct{}),
		subs:    make(map[chan Record]struct{}),
	}
	go m.worker()
	return m
}

// LoadFromDB loads persisted "logging" settings from platform.settings if present.
func (m *Manager) LoadFromDB(ctx context.Context) error {
	if m.db.pool == nil {
		return nil
	}
	var raw []byte
	err := m.db.pool.QueryRow(ctx, `
		SELECT value_json FROM platform.settings WHERE key = $1 ORDER BY updated_at DESC LIMIT 1`,
		settingsNamespace,
	).Scan(&raw)
	if err != nil || len(raw) == 0 {
		return nil
	}
	var cfg Config
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return err
	}
	m.UpdateConfig(cfg)
	return nil
}

// Config returns a copy of the active logging Config.
func (m *Manager) Config() Config {
	m.cfgMu.RLock()
	defer m.cfgMu.RUnlock()
	return m.cfg
}

// UpdateConfig hot-reloads the logging configuration.
func (m *Manager) UpdateConfig(cfg Config) {
	norm := cfg.normalized(m.dataDir)
	red := compileRedactor(norm.RedactKeys, norm.RedactPatterns)
	m.cfgMu.Lock()
	m.cfg = norm
	m.red = red
	m.cfgMu.Unlock()
}

// Emit normalizes and enqueues a log record asynchronously without blocking the caller.
func (m *Manager) Emit(rec Record) {
	if m.closed.Load() {
		return
	}
	m.cfgMu.RLock()
	cfg := m.cfg
	red := m.red
	m.cfgMu.RUnlock()

	rec = normalizeRecord(rec, cfg, red)
	select {
	case m.ch <- rec:
	default:
		m.dropped.Add(1)
	}
}

// Subscribe registers a live tail channel for streaming incoming log records.
func (m *Manager) Subscribe() (<-chan Record, func()) {
	ch := make(chan Record, 128)
	m.subMu.Lock()
	m.subs[ch] = struct{}{}
	m.subMu.Unlock()
	return ch, func() {
		m.subMu.Lock()
		delete(m.subs, ch)
		close(ch)
		m.subMu.Unlock()
	}
}

func (m *Manager) broadcast(rec Record) {
	m.subMu.RLock()
	defer m.subMu.RUnlock()
	for ch := range m.subs {
		select {
		case ch <- rec:
		default:
		}
	}
}

// QueryLogs queries hot logs from PostgreSQL (or in-memory buffer).
func (m *Manager) QueryLogs(ctx context.Context, q LogQuery) ([]Record, error) {
	return m.db.queryLogs(ctx, q)
}

// QueryLogsPage queries a cursor-paginated slice of hot logs from PostgreSQL (or in-memory buffer).
func (m *Manager) QueryLogsPage(ctx context.Context, q LogQuery) (LogPageResult, error) {
	return m.db.queryLogsPage(ctx, q)
}

// ListArchives lists stashed cold log archives.
func (m *Manager) ListArchives(ctx context.Context, limit int) ([]ArchiveEntry, error) {
	return m.db.listArchives(ctx, limit)
}

// DroppedCount returns the number of records dropped due to ring-buffer saturation.
func (m *Manager) DroppedCount() int64 {
	return m.dropped.Load()
}

func (m *Manager) worker() {
	defer close(m.doneCh)
	var dbBatch []Record

	flush := func() {
		if len(dbBatch) == 0 {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		if err := m.db.writeBatch(ctx, dbBatch); err != nil {
			fmt.Fprintf(os.Stderr, "[logging] writeBatch failed: %v\n", err)
		}
		cancel()
		dbBatch = dbBatch[:0]
	}

	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case rec, ok := <-m.ch:
			if !ok {
				flush()
				_ = m.fw.Close()
				return
			}
			cfg := m.Config()
			m.broadcast(rec)

			rule, ok := cfg.Routes[rec.Category]
			if !ok {
				rule = RouteRule{Destination: DestBoth, MinLevel: "INFO"}
			}
			if rule.Destination == DestDrop || ParseLevel(rec.Level) < ParseLevel(rule.MinLevel) {
				continue
			}

			if rule.Destination == DestFile || rule.Destination == DestBoth {
				if line, err := FormatLine(rec, cfg); err == nil {
					if werr := m.fw.Write(rec, line, cfg); werr != nil {
						fmt.Fprintf(os.Stderr, "logging file write error: %v\n", werr)
					}
				}
			}

			if rule.Destination == DestDB || rule.Destination == DestBoth {
				dbBatch = append(dbBatch, rec)
				if len(dbBatch) >= cfg.DBBatchSize {
					flush()
				}
			}

		case <-ticker.C:
			flush()
		}
	}
}

// Close flushes buffered logs and closes file handles.
func (m *Manager) Close(ctx context.Context) error {
	if !m.closed.CompareAndSwap(false, true) {
		return nil
	}
	close(m.ch)
	select {
	case <-m.doneCh:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
