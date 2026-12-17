package logging

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// LogQuery filters system logs.
type LogQuery struct {
	Category string
	Level    string
	Service  string
	Search   string
	TraceID  string
	Limit    int
	BeforeTS *time.Time
	BeforeID string
}

// LogPageResult is a cursor-paginated slice of system logs.
type LogPageResult struct {
	Items        []Record
	TotalCount   int
	HasMore      bool
	NextBeforeTS *time.Time
	NextBeforeID string
}

// ArchiveEntry represents a stashed compressed log archive.
type ArchiveEntry struct {
	ID          string    `json:"id"`
	Category    string    `json:"category"`
	Source      string    `json:"source"`
	StartTS     time.Time `json:"startTs"`
	EndTS       time.Time `json:"endTs"`
	RecordCount int64     `json:"recordCount"`
	SizeBytes   int64     `json:"sizeBytes"`
	Compression string    `json:"compression"`
	SHA256      string    `json:"sha256"`
	StorageURI  string    `json:"storageUri"`
	CreatedAt   time.Time `json:"createdAt"`
}

type dbStore struct {
	pool *pgxpool.Pool

	mu          sync.RWMutex
	memLogs     []Record
	memArchives []ArchiveEntry
}

func newDBStore(pool *pgxpool.Pool) *dbStore {
	return &dbStore{pool: pool}
}

func (s *dbStore) writeBatch(ctx context.Context, batch []Record) error {
	if len(batch) == 0 {
		return nil
	}
	if s.pool == nil {
		s.mu.Lock()
		s.memLogs = append(s.memLogs, batch...)
		if len(s.memLogs) > 2000 {
			s.memLogs = s.memLogs[len(s.memLogs)-2000:]
		}
		s.mu.Unlock()
		return nil
	}

	rows := make([][]any, 0, len(batch))
	for _, r := range batch {
		attrsJSON, _ := json.Marshal(r.Attrs)
		if len(attrsJSON) == 0 {
			attrsJSON = []byte("{}")
		}
		rows = append(rows, []any{
			r.ID, r.Timestamp, r.Level, r.Category, r.Service, r.PID, r.Message,
			r.TraceID, r.RequestID, r.TenantID, r.UserID, r.ClientIP,
			r.HTTPMethod, r.HTTPPath, r.HTTPStatus, r.LatencyMs,
			r.ErrorKind, r.ErrorMessage, r.StackTrace, attrsJSON,
		})
	}

	cols := []string{
		"id", "ts", "level", "category", "service", "pid", "message",
		"trace_id", "request_id", "tenant_id", "user_id", "client_ip",
		"http_method", "http_path", "http_status", "latency_ms",
		"error_kind", "error_message", "stack_trace", "attrs",
	}
	_, err := s.pool.CopyFrom(
		ctx,
		pgx.Identifier{"platform", "system_logs"},
		cols,
		pgx.CopyFromRows(rows),
	)
	return err
}

func matchesMemLogQuery(r Record, q LogQuery) bool {
	if q.Category != "" && r.Category != q.Category {
		return false
	}
	if q.Level != "" && !strings.EqualFold(r.Level, q.Level) {
		return false
	}
	if q.Service != "" && r.Service != q.Service {
		return false
	}
	if q.TraceID != "" && r.TraceID != q.TraceID {
		return false
	}
	if q.Search != "" {
		needle := strings.ToLower(q.Search)
		if !strings.Contains(strings.ToLower(r.Message), needle) &&
			!strings.Contains(strings.ToLower(r.HTTPPath), needle) &&
			!strings.Contains(strings.ToLower(r.ErrorMessage), needle) {
			return false
		}
	}
	return true
}

func buildLogWhere(q LogQuery, includeCursor bool) (string, []any) {
	var conds []string
	var args []any
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}
	if q.Category != "" {
		conds = append(conds, "category = "+addArg(q.Category))
	}
	if q.Level != "" {
		conds = append(conds, "level = "+addArg(strings.ToUpper(q.Level)))
	}
	if q.Service != "" {
		conds = append(conds, "service = "+addArg(q.Service))
	}
	if q.TraceID != "" {
		conds = append(conds, "trace_id = "+addArg(q.TraceID))
	}
	if q.Search != "" {
		p := addArg("%" + q.Search + "%")
		conds = append(conds, "(message ILIKE "+p+" OR http_path ILIKE "+p+" OR error_message ILIKE "+p+")")
	}
	if includeCursor && q.BeforeTS != nil {
		tsParam := addArg(*q.BeforeTS)
		if q.BeforeID != "" {
			idParam := addArg(q.BeforeID)
			conds = append(conds, fmt.Sprintf("(ts < %s OR (ts = %s AND id < %s))", tsParam, tsParam, idParam))
		} else {
			conds = append(conds, "ts < "+tsParam)
		}
	}
	if len(conds) == 0 {
		return "", args
	}
	return "WHERE " + strings.Join(conds, " AND "), args
}

func (s *dbStore) queryLogsPage(ctx context.Context, q LogQuery) (LogPageResult, error) {
	limit := q.Limit
	if limit <= 0 || limit > 500 {
		limit = 100
	}

	if s.pool == nil {
		s.mu.RLock()
		defer s.mu.RUnlock()
		matched := make([]Record, 0, limit)
		totalCount := 0
		for i := len(s.memLogs) - 1; i >= 0; i-- {
			r := s.memLogs[i]
			if !matchesMemLogQuery(r, q) {
				continue
			}
			totalCount++
			if q.BeforeTS != nil {
				if r.Timestamp.After(*q.BeforeTS) {
					continue
				}
				if r.Timestamp.Equal(*q.BeforeTS) && (q.BeforeID == "" || r.ID >= q.BeforeID) {
					continue
				}
			}
			if len(matched) < limit+1 {
				matched = append(matched, r)
			}
		}
		hasMore := len(matched) > limit
		if hasMore {
			matched = matched[:limit]
		}
		res := LogPageResult{
			Items:      matched,
			TotalCount: totalCount,
			HasMore:    hasMore,
		}
		if hasMore && len(matched) > 0 {
			last := matched[len(matched)-1]
			ts := last.Timestamp
			res.NextBeforeTS = &ts
			res.NextBeforeID = last.ID
		}
		return res, nil
	}

	whereCount, countArgs := buildLogWhere(q, false)
	var totalCount int
	if err := s.pool.QueryRow(ctx, "SELECT COUNT(*) FROM platform.system_logs "+whereCount, countArgs...).Scan(&totalCount); err != nil {
		return LogPageResult{}, err
	}

	whereRows, rowArgs := buildLogWhere(q, true)
	query := fmt.Sprintf(`
		SELECT id, ts, level, category, service, pid, message,
		       trace_id, request_id, tenant_id, user_id, client_ip,
		       http_method, http_path, http_status, latency_ms,
		       error_kind, error_message, stack_trace, attrs
		FROM platform.system_logs
		%s
		ORDER BY ts DESC, id DESC
		LIMIT %d`, whereRows, limit+1)

	rows, err := s.pool.Query(ctx, query, rowArgs...)
	if err != nil {
		return LogPageResult{}, err
	}
	defer rows.Close()

	out := []Record{}
	for rows.Next() {
		var r Record
		var rawAttrs []byte
		if err := rows.Scan(
			&r.ID, &r.Timestamp, &r.Level, &r.Category, &r.Service, &r.PID, &r.Message,
			&r.TraceID, &r.RequestID, &r.TenantID, &r.UserID, &r.ClientIP,
			&r.HTTPMethod, &r.HTTPPath, &r.HTTPStatus, &r.LatencyMs,
			&r.ErrorKind, &r.ErrorMessage, &r.StackTrace, &rawAttrs,
		); err != nil {
			return LogPageResult{}, err
		}
		if len(rawAttrs) > 0 {
			_ = json.Unmarshal(rawAttrs, &r.Attrs)
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return LogPageResult{}, err
	}

	hasMore := len(out) > limit
	if hasMore {
		out = out[:limit]
	}
	res := LogPageResult{
		Items:      out,
		TotalCount: totalCount,
		HasMore:    hasMore,
	}
	if hasMore && len(out) > 0 {
		last := out[len(out)-1]
		ts := last.Timestamp
		res.NextBeforeTS = &ts
		res.NextBeforeID = last.ID
	}
	return res, nil
}

func (s *dbStore) queryLogs(ctx context.Context, q LogQuery) ([]Record, error) {
	page, err := s.queryLogsPage(ctx, q)
	if err != nil {
		return nil, err
	}
	return page.Items, nil
}

func (s *dbStore) recordArchive(ctx context.Context, e ArchiveEntry) error {
	if s.pool == nil {
		s.mu.Lock()
		s.memArchives = append([]ArchiveEntry{e}, s.memArchives...)
		s.mu.Unlock()
		return nil
	}
	_, err := s.pool.Exec(ctx, `
		INSERT INTO platform.log_archives
			(id, category, source, start_ts, end_ts, record_count, size_bytes, compression, sha256, storage_uri)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		e.ID, e.Category, e.Source, e.StartTS, e.EndTS, e.RecordCount, e.SizeBytes, e.Compression, e.SHA256, e.StorageURI,
	)
	return err
}

func (s *dbStore) listArchives(ctx context.Context, limit int) ([]ArchiveEntry, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if s.pool == nil {
		s.mu.RLock()
		defer s.mu.RUnlock()
		n := len(s.memArchives)
		if n > limit {
			n = limit
		}
		out := make([]ArchiveEntry, n)
		copy(out, s.memArchives[:n])
		return out, nil
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, category, source, start_ts, end_ts, record_count, size_bytes, compression, sha256, storage_uri, created_at
		FROM platform.log_archives
		ORDER BY created_at DESC
		LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ArchiveEntry{}
	for rows.Next() {
		var e ArchiveEntry
		if err := rows.Scan(
			&e.ID, &e.Category, &e.Source, &e.StartTS, &e.EndTS,
			&e.RecordCount, &e.SizeBytes, &e.Compression, &e.SHA256, &e.StorageURI, &e.CreatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}
