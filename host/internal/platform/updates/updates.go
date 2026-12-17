package updates

import (
	"context"
	"crypto/ed25519"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/platform/notify"
	"github.com/project-baseplate/baseplate/host/internal/platform/plugins"
)

// ReleaseRecord represents an entry in platform.release_history.
type ReleaseRecord struct {
	ID              string     `json:"id"`
	TargetKind      string     `json:"targetKind"` // platform | module | plugin
	TargetID        string     `json:"targetId"`
	Version         string     `json:"version"`
	PreviousVersion string     `json:"previousVersion"`
	SHA256          string     `json:"sha256"`
	ReleaseNotes    string     `json:"releaseNotes"`
	Status          string     `json:"status"` // staged | active | failed | rolled_back
	ErrorMsg        string     `json:"errorMsg,omitempty"`
	InstalledBy     string     `json:"installedBy"`
	InstalledAt     time.Time  `json:"installedAt"`
	RolledBackAt    *time.Time `json:"rolledBackAt,omitempty"`
}

// Manager coordinates verified plugin/module/platform updates, optional release notes,
// versioned slot storage, and rollbacks.
type Manager struct {
	pool           *pgxpool.Pool
	modulesDir     string
	notifier       *notify.Service
	trustedPubKeys []ed25519.PublicKey

	mu         sync.RWMutex
	memHistory []ReleaseRecord
}

func NewManager(pool *pgxpool.Pool, modulesDir string, trustedPubKeys []ed25519.PublicKey, notifier *notify.Service) *Manager {
	return &Manager{
		pool:           pool,
		modulesDir:     modulesDir,
		trustedPubKeys: trustedPubKeys,
		notifier:       notifier,
	}
}

// ParseTrustedPublicKeys decodes hex-encoded Ed25519 public keys.
func ParseTrustedPublicKeys(hexKeys []string) []ed25519.PublicKey {
	out := make([]ed25519.PublicKey, 0, len(hexKeys))
	for _, raw := range hexKeys {
		b, err := hex.DecodeString(strings.TrimSpace(raw))
		if err == nil && len(b) == ed25519.PublicKeySize {
			out = append(out, ed25519.PublicKey(b))
		}
	}
	return out
}

// ListReleaseHistory returns release history ordered newest first.
func (m *Manager) ListReleaseHistory(ctx context.Context, targetKind, targetID string, limit int) ([]ReleaseRecord, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	targetKind = strings.TrimSpace(targetKind)
	targetID = strings.TrimSpace(targetID)

	if m.pool == nil {
		m.mu.RLock()
		defer m.mu.RUnlock()
		out := make([]ReleaseRecord, 0, limit)
		for _, r := range m.memHistory {
			if targetKind != "" && r.TargetKind != targetKind {
				continue
			}
			if targetID != "" && r.TargetID != targetID {
				continue
			}
			out = append(out, r)
			if len(out) >= limit {
				break
			}
		}
		return out, nil
	}

	rows, err := m.pool.Query(ctx, `
		SELECT id::text, target_kind, target_id, version, previous_version, sha256,
		       release_notes, status, error_msg, installed_by, installed_at, rolled_back_at
		FROM platform.release_history
		WHERE ($1 = '' OR target_kind = $1)
		  AND ($2 = '' OR target_id = $2)
		ORDER BY installed_at DESC
		LIMIT $3`, targetKind, targetID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []ReleaseRecord{}
	for rows.Next() {
		var r ReleaseRecord
		if err := rows.Scan(
			&r.ID, &r.TargetKind, &r.TargetID, &r.Version, &r.PreviousVersion,
			&r.SHA256, &r.ReleaseNotes, &r.Status, &r.ErrorMsg,
			&r.InstalledBy, &r.InstalledAt, &r.RolledBackAt,
		); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// InstallPluginArchive verifies a signed .plugin archive, stages it in a versioned
// release slot, atomically updates the active module binary, and records release_notes.
func (m *Manager) InstallPluginArchive(ctx context.Context, archivePath, releaseNotes, actorID string) (ReleaseRecord, error) {
	if len(m.trustedPubKeys) == 0 {
		return ReleaseRecord{}, errors.New("no trusted Ed25519 publisher keys configured")
	}
	stageDir, err := os.MkdirTemp("", "bp-plugin-stage-*")
	if err != nil {
		return ReleaseRecord{}, err
	}
	defer os.RemoveAll(stageDir)

	pkg, err := plugins.VerifyAndUnpack(archivePath, stageDir, m.trustedPubKeys)
	if err != nil {
		return ReleaseRecord{}, err
	}

	modID := pkg.Manifest.ID
	prevVersion := m.currentVersion(ctx, "plugin", modID)
	slotDir := filepath.Join(m.modulesDir, ".releases", modID, pkg.Manifest.Version)
	if err := os.MkdirAll(slotDir, 0o755); err != nil {
		return ReleaseRecord{}, err
	}

	slotBin := filepath.Join(slotDir, modID)
	if err := copyFile(pkg.BinaryPath, slotBin, 0o755); err != nil {
		return ReleaseRecord{}, err
	}

	activeBin := filepath.Join(m.modulesDir, modID)
	tmpActive := activeBin + ".tmp"
	if err := copyFile(slotBin, tmpActive, 0o755); err != nil {
		return ReleaseRecord{}, err
	}
	if err := os.Rename(tmpActive, activeBin); err != nil {
		_ = os.Remove(tmpActive)
		return ReleaseRecord{}, err
	}

	rec := ReleaseRecord{
		ID:              uuid.NewString(),
		TargetKind:      "plugin",
		TargetID:        modID,
		Version:         pkg.Manifest.Version,
		PreviousVersion: prevVersion,
		SHA256:          pkg.SHA256Hex,
		ReleaseNotes:    strings.TrimSpace(releaseNotes),
		Status:          "active",
		InstalledBy:     actorID,
		InstalledAt:     time.Now().UTC(),
	}
	if err := m.saveRelease(ctx, rec); err != nil {
		return ReleaseRecord{}, err
	}
	return rec, nil
}

// RecordManualRelease records a platform/module/plugin release entry with optional release notes.
func (m *Manager) RecordManualRelease(ctx context.Context, rec ReleaseRecord) (ReleaseRecord, error) {
	if rec.ID == "" {
		rec.ID = uuid.NewString()
	}
	if rec.TargetKind == "" {
		rec.TargetKind = "module"
	}
	if rec.Status == "" {
		rec.Status = "active"
	}
	if rec.InstalledAt.IsZero() {
		rec.InstalledAt = time.Now().UTC()
	}
	if rec.PreviousVersion == "" {
		rec.PreviousVersion = m.currentVersion(ctx, rec.TargetKind, rec.TargetID)
	}
	if err := m.saveRelease(ctx, rec); err != nil {
		return ReleaseRecord{}, err
	}
	return rec, nil
}

// RollbackRelease restores a previously recorded release slot (for plugins/modules)
// and marks the rolled-back transition in platform.release_history.
func (m *Manager) RollbackRelease(ctx context.Context, releaseID, actorID string) (ReleaseRecord, error) {
	target, err := m.findRelease(ctx, releaseID)
	if err != nil {
		return ReleaseRecord{}, err
	}

	if target.TargetKind == "plugin" || target.TargetKind == "module" {
		slotBin := filepath.Join(m.modulesDir, ".releases", target.TargetID, target.Version, target.TargetID)
		if _, statErr := os.Stat(slotBin); statErr == nil {
			activeBin := filepath.Join(m.modulesDir, target.TargetID)
			tmpActive := activeBin + ".tmp"
			if copyErr := copyFile(slotBin, tmpActive, 0o755); copyErr != nil {
				return ReleaseRecord{}, copyErr
			}
			if renameErr := os.Rename(tmpActive, activeBin); renameErr != nil {
				_ = os.Remove(tmpActive)
				return ReleaseRecord{}, renameErr
			}
		}
	}

	prevActive := m.currentVersion(ctx, target.TargetKind, target.TargetID)
	now := time.Now().UTC()
	if m.pool == nil {
		m.mu.Lock()
		for i := range m.memHistory {
			if m.memHistory[i].TargetKind == target.TargetKind &&
				m.memHistory[i].TargetID == target.TargetID &&
				m.memHistory[i].Status == "active" {
				m.memHistory[i].Status = "rolled_back"
				m.memHistory[i].RolledBackAt = &now
			}
		}
		m.mu.Unlock()
	} else {
		_, _ = m.pool.Exec(ctx, `
			UPDATE platform.release_history
			SET status = 'rolled_back', rolled_back_at = $3
			WHERE target_kind = $1 AND target_id = $2 AND status = 'active'`,
			target.TargetKind, target.TargetID, now,
		)
	}

	notes := fmt.Sprintf("Rolled back from %s to %s", prevActive, target.Version)
	if target.ReleaseNotes != "" {
		notes += "\n\n" + target.ReleaseNotes
	}

	restored := ReleaseRecord{
		ID:              uuid.NewString(),
		TargetKind:      target.TargetKind,
		TargetID:        target.TargetID,
		Version:         target.Version,
		PreviousVersion: prevActive,
		SHA256:          target.SHA256,
		ReleaseNotes:    notes,
		Status:          "active",
		InstalledBy:     actorID,
		InstalledAt:     now,
	}
	if err := m.saveRelease(ctx, restored); err != nil {
		return ReleaseRecord{}, err
	}
	return restored, nil
}

func (m *Manager) currentVersion(ctx context.Context, kind, id string) string {
	items, err := m.ListReleaseHistory(ctx, kind, id, 10)
	if err != nil {
		return ""
	}
	for _, it := range items {
		if it.Status == "active" {
			return it.Version
		}
	}
	return ""
}

func (m *Manager) findRelease(ctx context.Context, releaseID string) (ReleaseRecord, error) {
	if m.pool == nil {
		m.mu.RLock()
		defer m.mu.RUnlock()
		for _, r := range m.memHistory {
			if r.ID == releaseID {
				return r, nil
			}
		}
		return ReleaseRecord{}, fmt.Errorf("release %q not found", releaseID)
	}
	var r ReleaseRecord
	err := m.pool.QueryRow(ctx, `
		SELECT id::text, target_kind, target_id, version, previous_version, sha256,
		       release_notes, status, error_msg, installed_by, installed_at, rolled_back_at
		FROM platform.release_history
		WHERE id = $1::uuid`, releaseID,
	).Scan(
		&r.ID, &r.TargetKind, &r.TargetID, &r.Version, &r.PreviousVersion,
		&r.SHA256, &r.ReleaseNotes, &r.Status, &r.ErrorMsg,
		&r.InstalledBy, &r.InstalledAt, &r.RolledBackAt,
	)
	return r, err
}

func (m *Manager) saveRelease(ctx context.Context, rec ReleaseRecord) error {
	if m.pool == nil {
		m.mu.Lock()
		for i := range m.memHistory {
			if m.memHistory[i].TargetKind == rec.TargetKind &&
				m.memHistory[i].TargetID == rec.TargetID &&
				m.memHistory[i].Status == "active" &&
				rec.Status == "active" {
				m.memHistory[i].Status = "superseded"
			}
		}
		m.memHistory = append([]ReleaseRecord{rec}, m.memHistory...)
		m.mu.Unlock()
		return nil
	}
	if rec.Status == "active" {
		_, _ = m.pool.Exec(ctx, `
			UPDATE platform.release_history
			SET status = 'superseded'
			WHERE target_kind = $1 AND target_id = $2 AND status = 'active'`,
			rec.TargetKind, rec.TargetID,
		)
	}
	_, err := m.pool.Exec(ctx, `
		INSERT INTO platform.release_history
			(id, target_kind, target_id, version, previous_version, sha256, release_notes, status, error_msg, installed_by, installed_at)
		VALUES
			($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
		rec.ID, rec.TargetKind, rec.TargetID, rec.Version, rec.PreviousVersion,
		rec.SHA256, rec.ReleaseNotes, rec.Status, rec.ErrorMsg, rec.InstalledBy, rec.InstalledAt,
	)
	return err
}

func copyFile(src, dst string, mode os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
	if err != nil {
		return err
	}
	defer out.Close()

	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Chmod(mode)
}
