package audit

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Entry represents an immutable audit log entry.
type Entry struct {
	ID           int64           `json:"id"`
	PreviousHash string          `json:"previousHash"`
	CurrentHash  string          `json:"currentHash"`
	TableName    string          `json:"tableName"`
	Operation    string          `json:"operation"`
	RecordID     string          `json:"recordId"`
	ActorID      string          `json:"actorId,omitempty"`
	TenantID     string          `json:"tenantId"`
	ChangedData  json.RawMessage `json:"changedData"`
	CreatedAt    time.Time       `json:"createdAt"`
}

// Service writes and verifies SHA-256 hash-chained audit records in platform.audit_logs
// (with an in-memory fallback when pool is nil).
type Service struct {
	pool *pgxpool.Pool
	mu   sync.Mutex
	mem  []Entry
}

func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool}
}

// Record appends a new tamper-evident audit entry linked to the previous entry's SHA-256 hash.
func (s *Service) Record(ctx context.Context, tenantID, actorID, tableName, operation, recordID string, changedData []byte) error {
	if len(changedData) == 0 {
		changedData = []byte(`{}`)
	}
	now := time.Now().UTC()

	s.mu.Lock()
	defer s.mu.Unlock()

	if s.pool == nil {
		prevHash := ""
		if len(s.mem) > 0 {
			prevHash = s.mem[len(s.mem)-1].CurrentHash
		}
		currHash := computeHash(prevHash, tenantID, actorID, tableName, operation, recordID, changedData, now)
		s.mem = append(s.mem, Entry{
			ID:           int64(len(s.mem) + 1),
			PreviousHash: prevHash,
			CurrentHash:  currHash,
			TableName:    tableName,
			Operation:    operation,
			RecordID:     recordID,
			ActorID:      actorID,
			TenantID:     tenantID,
			ChangedData:  changedData,
			CreatedAt:    now,
		})
		return nil
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var prevHash *string
	if err := tx.QueryRow(ctx, `SELECT current_hash FROM platform.audit_logs ORDER BY id DESC LIMIT 1`).Scan(&prevHash); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	prev := ""
	if prevHash != nil {
		prev = *prevHash
	}

	currHash := computeHash(prev, tenantID, actorID, tableName, operation, recordID, changedData, now)

	var actorUUID *uuid.UUID
	if actorID != "" {
		if u, err := uuid.Parse(actorID); err == nil {
			actorUUID = &u
		}
	}
	tenantUUID, err := uuid.Parse(tenantID)
	if err != nil {
		return fmt.Errorf("invalid tenant_id %q: %w", tenantID, err)
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO platform.audit_logs (previous_hash, current_hash, table_name, operation, record_id, actor_id, tenant_id, changed_data, created_at)
		VALUES (NULLIF($1, ''), $2, $3, $4, $5, $6, $7, $8, $9)`,
		prev, currHash, tableName, operation, recordID, actorUUID, tenantUUID, changedData, now,
	)
	if err != nil {
		return fmt.Errorf("insert audit_logs: %w", err)
	}
	return tx.Commit(ctx)
}

// VerifyChain validates the cryptographic SHA-256 hash chain across all audit entries.
func (s *Service) VerifyChain(ctx context.Context) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.pool == nil {
		return verifyEntries(s.mem)
	}

	rows, err := s.pool.Query(ctx, `
		SELECT id, COALESCE(previous_hash, ''), current_hash, table_name, operation, record_id, COALESCE(actor_id::text, ''), tenant_id::text, changed_data, created_at
		FROM platform.audit_logs
		ORDER BY id ASC`)
	if err != nil {
		return 0, err
	}
	defer rows.Close()

	var entries []Entry
	for rows.Next() {
		var e Entry
		if err := rows.Scan(&e.ID, &e.PreviousHash, &e.CurrentHash, &e.TableName, &e.Operation, &e.RecordID, &e.ActorID, &e.TenantID, &e.ChangedData, &e.CreatedAt); err != nil {
			return 0, err
		}
		entries = append(entries, e)
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	return verifyEntries(entries)
}

func verifyEntries(entries []Entry) (int, error) {
	expectedPrev := ""
	for _, e := range entries {
		if e.PreviousHash != expectedPrev {
			return 0, fmt.Errorf("audit chain broken at id=%d: previous_hash=%q, want=%q", e.ID, e.PreviousHash, expectedPrev)
		}
		wantCurr := computeHash(e.PreviousHash, e.TenantID, e.ActorID, e.TableName, e.Operation, e.RecordID, e.ChangedData, e.CreatedAt.UTC())
		if e.CurrentHash != wantCurr {
			return 0, fmt.Errorf("audit hash mismatch at id=%d: got=%q, want=%q", e.ID, e.CurrentHash, wantCurr)
		}
		expectedPrev = e.CurrentHash
	}
	return len(entries), nil
}

func computeHash(prevHash, tenantID, actorID, tableName, operation, recordID string, changedData []byte, ts time.Time) string {
	h := sha256.New()
	_, _ = fmt.Fprintf(h, "%s|%s|%s|%s|%s|%s|%s|%s",
		prevHash, tenantID, actorID, tableName, operation, recordID, string(changedData), ts.UTC().Format(time.RFC3339Nano),
	)
	return hex.EncodeToString(h.Sum(nil))
}
