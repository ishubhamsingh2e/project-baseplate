package connectors

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/platform/files"
	sdk "github.com/project-baseplate/baseplate/sdk/go"
)

var (
	ErrNoConnection      = errors.New("no enabled default connection configured for capability")
	ErrConnectorNotFound = errors.New("connector not found")
	ErrUnsupportedCap    = errors.New("connector does not implement capability")
)

// ConnectorDescriptor describes a built-in or external .plugin connector.
type ConnectorDescriptor struct {
	ID                 string          `json:"id"`
	Name               string          `json:"name"`
	Version            string          `json:"version"`
	Source             string          `json:"source"` // builtin | plugin
	Provides           []string        `json:"provides"`
	SettingsSchemaJSON json.RawMessage `json:"settingsSchemaJson"`
}

// Adapter is implemented by both built-in connectors and external gRPC ConnectorService plugins.
type Adapter interface {
	Descriptor() ConnectorDescriptor
	Test(ctx context.Context, settings json.RawMessage) error
	SendEmail(ctx context.Context, settings json.RawMessage, email sdk.Email) (string, error)
	PutObject(ctx context.Context, settings json.RawMessage, key, contentType string, r io.Reader) (int64, error)
	OpenObject(ctx context.Context, settings json.RawMessage, key string) (io.ReadCloser, error)
	DeleteObject(ctx context.Context, settings json.RawMessage, key string) (bool, error)
	SignedURL(ctx context.Context, settings json.RawMessage, key string, ttl time.Duration) (string, error)
	SendMessage(ctx context.Context, settings json.RawMessage, msg sdk.OutboundMessage) (string, error)
}

// ConnectionRecord represents a tenant-configured connection in platform.connections.
type ConnectionRecord struct {
	ID                   string    `json:"id"`
	TenantID             string    `json:"tenantId"`
	ConnectorID          string    `json:"connectorId"`
	Capability           string    `json:"capability"` // storage | email | messaging
	Name                 string    `json:"name"`
	Region               string    `json:"region"`
	SettingsJSON         string    `json:"settingsJson"` // masked on read
	IsDefault            bool      `json:"isDefault"`
	FallbackConnectionID string    `json:"fallbackConnectionId"`
	Enabled              bool      `json:"enabled"`
	CreatedAt            time.Time `json:"createdAt"`
}

// SaveConnectionInput creates or updates a tenant connection.
type SaveConnectionInput struct {
	ID                   string `json:"id"`
	ConnectorID          string `json:"connectorId"`
	Capability           string `json:"capability"`
	Name                 string `json:"name"`
	Region               string `json:"region"`
	SettingsJSON         string `json:"settingsJson"`
	IsDefault            bool   `json:"isDefault"`
	FallbackConnectionID string `json:"fallbackConnectionId"`
	Enabled              bool   `json:"enabled"`
}

// Manager maintains the connector registry and routes tenant capabilities with fallback.
type Manager struct {
	pool      *pgxpool.Pool
	cipherKey [32]byte

	mu       sync.RWMutex
	adapters map[string]Adapter
	memConns map[string][]storedConn // tenantID -> connections
}

type storedConn struct {
	rec         ConnectionRecord
	settingsEnc string
}

func NewManager(pool *pgxpool.Pool, masterSecret string) *Manager {
	if strings.TrimSpace(masterSecret) == "" {
		masterSecret = "baseplate-dev-connector-secret"
	}
	m := &Manager{
		pool:      pool,
		cipherKey: sha256.Sum256([]byte(masterSecret)),
		adapters:  make(map[string]Adapter),
		memConns:  make(map[string][]storedConn),
	}
	RegisterBuiltins(m)
	return m
}

func (m *Manager) Register(a Adapter) {
	if a == nil {
		return
	}
	d := a.Descriptor()
	m.mu.Lock()
	m.adapters[d.ID] = a
	m.mu.Unlock()
}

func (m *Manager) GetAdapter(id string) (Adapter, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	a, ok := m.adapters[id]
	return a, ok
}

func (m *Manager) ListConnectors() []ConnectorDescriptor {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]ConnectorDescriptor, 0, len(m.adapters))
	for _, a := range m.adapters {
		out = append(out, a.Descriptor())
	}
	return out
}

func (m *Manager) TestConnector(ctx context.Context, connectorID string, settings json.RawMessage) error {
	a, ok := m.GetAdapter(connectorID)
	if !ok {
		return fmt.Errorf("%w: %s", ErrConnectorNotFound, connectorID)
	}
	return a.Test(ctx, settings)
}

func (m *Manager) ListConnections(ctx context.Context, tenantID string) ([]ConnectionRecord, error) {
	if m.pool == nil {
		m.mu.RLock()
		defer m.mu.RUnlock()
		list := m.memConns[tenantID]
		out := make([]ConnectionRecord, 0, len(list))
		for _, c := range list {
			rec := c.rec
			rec.SettingsJSON = m.maskSettings(c.settingsEnc)
			out = append(out, rec)
		}
		return out, nil
	}

	rows, err := m.pool.Query(ctx, `
		SELECT id::text, tenant_id::text, connector_id, capability, name, region,
		       settings_enc, is_default, COALESCE(fallback_connection_id::text, ''), enabled, created_at
		FROM platform.connections
		WHERE tenant_id = $1::uuid AND deleted_at IS NULL
		ORDER BY capability ASC, is_default DESC, created_at DESC`, tenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []ConnectionRecord{}
	for rows.Next() {
		var rec ConnectionRecord
		var enc string
		if err := rows.Scan(
			&rec.ID, &rec.TenantID, &rec.ConnectorID, &rec.Capability, &rec.Name, &rec.Region,
			&enc, &rec.IsDefault, &rec.FallbackConnectionID, &rec.Enabled, &rec.CreatedAt,
		); err != nil {
			return nil, err
		}
		rec.SettingsJSON = m.maskSettings(enc)
		out = append(out, rec)
	}
	return out, rows.Err()
}

func (m *Manager) SaveConnection(ctx context.Context, tenantID string, in SaveConnectionInput) (ConnectionRecord, error) {
	if _, ok := m.GetAdapter(in.ConnectorID); !ok {
		return ConnectionRecord{}, fmt.Errorf("%w: %s", ErrConnectorNotFound, in.ConnectorID)
	}
	if strings.TrimSpace(in.Capability) == "" {
		return ConnectionRecord{}, errors.New("capability is required")
	}
	if strings.TrimSpace(in.Name) == "" {
		in.Name = in.ConnectorID
	}

	id := strings.TrimSpace(in.ID)
	if id == "" {
		id = uuid.NewString()
	}

	rawSettings := strings.TrimSpace(in.SettingsJSON)
	if rawSettings == "" {
		rawSettings = "{}"
	}
	enc, err := m.encrypt(rawSettings)
	if err != nil {
		return ConnectionRecord{}, err
	}

	rec := ConnectionRecord{
		ID:                   id,
		TenantID:             tenantID,
		ConnectorID:          in.ConnectorID,
		Capability:           in.Capability,
		Name:                 in.Name,
		Region:               in.Region,
		SettingsJSON:         m.maskSettings(enc),
		IsDefault:            in.IsDefault,
		FallbackConnectionID: strings.TrimSpace(in.FallbackConnectionID),
		Enabled:              in.Enabled,
		CreatedAt:            time.Now().UTC(),
	}

	if m.pool == nil {
		m.mu.Lock()
		defer m.mu.Unlock()
		list := m.memConns[tenantID]
		if in.IsDefault {
			for i := range list {
				if list[i].rec.Capability == in.Capability {
					list[i].rec.IsDefault = false
				}
			}
		}
		updated := false
		for i := range list {
			if list[i].rec.ID == id {
				// Preserve existing secrets if caller sent masked "********"
				if merged, ok := m.mergeMaskedSettings(list[i].settingsEnc, rawSettings); ok {
					if newEnc, err := m.encrypt(merged); err == nil {
						enc = newEnc
						rec.SettingsJSON = m.maskSettings(enc)
					}
				}
				list[i] = storedConn{rec: rec, settingsEnc: enc}
				updated = true
				break
			}
		}
		if !updated {
			list = append(list, storedConn{rec: rec, settingsEnc: enc})
		}
		m.memConns[tenantID] = list
		return rec, nil
	}

	// If updating an existing record, merge masked secrets.
	if in.ID != "" {
		var existingEnc string
		if qErr := m.pool.QueryRow(ctx, `SELECT settings_enc FROM platform.connections WHERE id = $1::uuid AND tenant_id = $2::uuid`, id, tenantID).Scan(&existingEnc); qErr == nil {
			if merged, ok := m.mergeMaskedSettings(existingEnc, rawSettings); ok {
				if newEnc, err := m.encrypt(merged); err == nil {
					enc = newEnc
					rec.SettingsJSON = m.maskSettings(enc)
				}
			}
		}
	}

	if in.IsDefault {
		_, _ = m.pool.Exec(ctx, `
			UPDATE platform.connections SET is_default = FALSE
			WHERE tenant_id = $1::uuid AND capability = $2 AND id <> $3::uuid`,
			tenantID, in.Capability, id,
		)
	}

	var fallbackArg any = nil
	if rec.FallbackConnectionID != "" {
		fallbackArg = rec.FallbackConnectionID
	}

	_, err = m.pool.Exec(ctx, `
		INSERT INTO platform.connections
			(id, tenant_id, connector_id, capability, name, region, settings_enc, is_default, fallback_connection_id, enabled)
		VALUES
			($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::uuid, $10)
		ON CONFLICT (id) DO UPDATE SET
			connector_id = EXCLUDED.connector_id,
			capability = EXCLUDED.capability,
			name = EXCLUDED.name,
			region = EXCLUDED.region,
			settings_enc = EXCLUDED.settings_enc,
			is_default = EXCLUDED.is_default,
			fallback_connection_id = EXCLUDED.fallback_connection_id,
			enabled = EXCLUDED.enabled`,
		rec.ID, tenantID, rec.ConnectorID, rec.Capability, rec.Name, rec.Region,
		enc, rec.IsDefault, fallbackArg, rec.Enabled,
	)
	if err != nil {
		return ConnectionRecord{}, err
	}
	return rec, nil
}

func (m *Manager) DeleteConnection(ctx context.Context, tenantID, id string) (bool, error) {
	if m.pool == nil {
		m.mu.Lock()
		defer m.mu.Unlock()
		list := m.memConns[tenantID]
		for i := range list {
			if list[i].rec.ID == id {
				m.memConns[tenantID] = append(list[:i], list[i+1:]...)
				return true, nil
			}
		}
		return false, nil
	}
	res, err := m.pool.Exec(ctx, `UPDATE platform.connections SET deleted_at = now(), enabled = FALSE, is_default = FALSE WHERE id = $1::uuid AND tenant_id = $2::uuid AND deleted_at IS NULL`, id, tenantID)
	if err != nil {
		return false, err
	}
	return res.RowsAffected() > 0, nil
}

// ResolveAndExecute runs fn against the tenant's default connection for capability,
// automatically failing over to fallback_connection_id if the primary fails.
func (m *Manager) ResolveAndExecute(
	ctx context.Context,
	tenantID, capability string,
	fn func(Adapter, json.RawMessage) error,
) error {
	primary, primarySettings, fallback, fallbackSettings, err := m.resolve(ctx, tenantID, capability)
	if err != nil {
		return err
	}
	primaryErr := fn(primary, primarySettings)
	if primaryErr == nil {
		return nil
	}
	if fallback != nil {
		if fbErr := fn(fallback, fallbackSettings); fbErr == nil {
			return nil
		}
	}
	return primaryErr
}

func (m *Manager) resolve(ctx context.Context, tenantID, capability string) (Adapter, json.RawMessage, Adapter, json.RawMessage, error) {
	type resolved struct {
		connectorID string
		settingsEnc string
		fallbackID  string
	}
	findByID := func(connID string) (*resolved, error) {
		if m.pool == nil {
			m.mu.RLock()
			defer m.mu.RUnlock()
			for _, c := range m.memConns[tenantID] {
				if c.rec.ID == connID && c.rec.Enabled {
					return &resolved{c.rec.ConnectorID, c.settingsEnc, c.rec.FallbackConnectionID}, nil
				}
			}
			return nil, ErrNoConnection
		}
		var r resolved
		err := m.pool.QueryRow(ctx, `
			SELECT connector_id, settings_enc, COALESCE(fallback_connection_id::text, '')
			FROM platform.connections
			WHERE id = $1::uuid AND tenant_id = $2::uuid AND enabled = TRUE AND deleted_at IS NULL`, connID, tenantID,
		).Scan(&r.connectorID, &r.settingsEnc, &r.fallbackID)
		if err != nil {
			return nil, err
		}
		return &r, nil
	}

	var primary *resolved
	if m.pool == nil {
		m.mu.RLock()
		for _, c := range m.memConns[tenantID] {
			if c.rec.Capability == capability && c.rec.Enabled && c.rec.IsDefault {
				primary = &resolved{c.rec.ConnectorID, c.settingsEnc, c.rec.FallbackConnectionID}
				break
			}
		}
		m.mu.RUnlock()
	} else {
		var r resolved
		err := m.pool.QueryRow(ctx, `
			SELECT connector_id, settings_enc, COALESCE(fallback_connection_id::text, '')
			FROM platform.connections
			WHERE tenant_id = $1::uuid AND capability = $2 AND enabled = TRUE AND is_default = TRUE AND deleted_at IS NULL
			LIMIT 1`, tenantID, capability,
		).Scan(&r.connectorID, &r.settingsEnc, &r.fallbackID)
		if err == nil {
			primary = &r
		}
	}

	if primary == nil {
		return nil, nil, nil, nil, ErrNoConnection
	}
	primaryAdapter, ok := m.GetAdapter(primary.connectorID)
	if !ok {
		return nil, nil, nil, nil, fmt.Errorf("%w: %s", ErrConnectorNotFound, primary.connectorID)
	}
	primaryPlain, err := m.decrypt(primary.settingsEnc)
	if err != nil {
		return nil, nil, nil, nil, err
	}

	var fbAdapter Adapter
	var fbPlain []byte
	if primary.fallbackID != "" {
		if fb, fbErr := findByID(primary.fallbackID); fbErr == nil {
			if a, ok := m.GetAdapter(fb.connectorID); ok {
				if dec, decErr := m.decrypt(fb.settingsEnc); decErr == nil {
					fbAdapter = a
					fbPlain = []byte(dec)
				}
			}
		}
	}
	return primaryAdapter, json.RawMessage(primaryPlain), fbAdapter, json.RawMessage(fbPlain), nil
}

func (m *Manager) encrypt(plaintext string) (string, error) {
	block, err := aes.NewCipher(m.cipherKey[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return "enc:" + base64.StdEncoding.EncodeToString(sealed), nil
}

func (m *Manager) decrypt(ciphertext string) (string, error) {
	if !strings.HasPrefix(ciphertext, "enc:") {
		return ciphertext, nil
	}
	raw, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(ciphertext, "enc:"))
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(m.cipherKey[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("corrupt encrypted settings")
	}
	plain, err := gcm.Open(nil, raw[:gcm.NonceSize()], raw[gcm.NonceSize():], nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func (m *Manager) maskSettings(enc string) string {
	plain, err := m.decrypt(enc)
	if err != nil {
		return "{}"
	}
	var obj map[string]any
	if json.Unmarshal([]byte(plain), &obj) != nil {
		return "{}"
	}
	for k, v := range obj {
		if isSecretKey(k) {
			if s, ok := v.(string); ok && s != "" {
				obj[k] = "********"
			}
		}
	}
	b, _ := json.Marshal(obj)
	return string(b)
}

func (m *Manager) mergeMaskedSettings(existingEnc, incomingJSON string) (string, bool) {
	existingPlain, err := m.decrypt(existingEnc)
	if err != nil {
		return "", false
	}
	var prevObj, nextObj map[string]any
	if json.Unmarshal([]byte(existingPlain), &prevObj) != nil || json.Unmarshal([]byte(incomingJSON), &nextObj) != nil {
		return "", false
	}
	changed := false
	for k, v := range nextObj {
		if s, ok := v.(string); ok && s == "********" {
			if prevVal, exists := prevObj[k]; exists {
				nextObj[k] = prevVal
				changed = true
			}
		}
	}
	if !changed {
		return "", false
	}
	b, _ := json.Marshal(nextObj)
	return string(b), true
}

func isSecretKey(k string) bool {
	lk := strings.ToLower(k)
	return strings.Contains(lk, "secret") ||
		strings.Contains(lk, "password") ||
		strings.Contains(lk, "token") ||
		strings.Contains(lk, "apikey") ||
		strings.Contains(lk, "api_key")
}

// SendEmailViaConnector implements notify.ChannelSender using tenant email connections.
func (m *Manager) SendEmailViaConnector(ctx context.Context, tenantID string, email sdk.Email) (string, bool, error) {
	var id string
	err := m.ResolveAndExecute(ctx, tenantID, "email", func(a Adapter, s json.RawMessage) error {
		var sendErr error
		id, sendErr = a.SendEmail(ctx, s, email)
		return sendErr
	})
	if errors.Is(err, ErrNoConnection) {
		return "", false, nil
	}
	return id, true, err
}

// SendMessageViaConnector implements notify.ChannelSender using tenant messaging connections.
func (m *Manager) SendMessageViaConnector(ctx context.Context, tenantID string, msg sdk.OutboundMessage) (string, bool, error) {
	var id string
	err := m.ResolveAndExecute(ctx, tenantID, "messaging", func(a Adapter, s json.RawMessage) error {
		var sendErr error
		id, sendErr = a.SendMessage(ctx, s, msg)
		return sendErr
	})
	if errors.Is(err, ErrNoConnection) {
		return "", false, nil
	}
	return id, true, err
}

// RoutedStorage returns a files.RoutedStorage backed by tenant storage connections with fallback.
func (m *Manager) RoutedStorage(fallback files.Storage) *files.RoutedStorage {
	return &files.RoutedStorage{
		Fallback: fallback,
		Resolve: func(ctx context.Context, tenantID, key, contentType string, r io.Reader) (int64, bool, error) {
			var n int64
			err := m.ResolveAndExecute(ctx, tenantID, "storage", func(a Adapter, s json.RawMessage) error {
				var putErr error
				n, putErr = a.PutObject(ctx, s, key, contentType, r)
				return putErr
			})
			if errors.Is(err, ErrNoConnection) {
				return 0, false, nil
			}
			return n, true, err
		},
		URLFn: func(ctx context.Context, tenantID, key string, ttl time.Duration) (string, bool, error) {
			var u string
			err := m.ResolveAndExecute(ctx, tenantID, "storage", func(a Adapter, s json.RawMessage) error {
				var urlErr error
				u, urlErr = a.SignedURL(ctx, s, key, ttl)
				return urlErr
			})
			if errors.Is(err, ErrNoConnection) {
				return "", false, nil
			}
			return u, true, err
		},
		DeleteFn: func(ctx context.Context, tenantID, key string) (bool, bool, error) {
			var deleted bool
			err := m.ResolveAndExecute(ctx, tenantID, "storage", func(a Adapter, s json.RawMessage) error {
				var delErr error
				deleted, delErr = a.DeleteObject(ctx, s, key)
				return delErr
			})
			if errors.Is(err, ErrNoConnection) {
				return false, false, nil
			}
			return deleted, true, err
		},
	}
}
