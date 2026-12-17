package scheduler

import (
	"context"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Executor executes an allowlisted scheduled task kind and returns human-readable output.
type Executor func(ctx context.Context, task Task) (string, error)

// Service coordinates scheduled task persistence, native OS timer syncing, and execution history.
type Service struct {
	pool      *pgxpool.Pool
	driver    Driver
	runnerBin string
	workDir   string
	executor  Executor

	mu       sync.RWMutex
	memTasks map[string]Task
	memRuns  []TaskRun
}

// NewService constructs a scheduler Service.
func NewService(pool *pgxpool.Pool, driver Driver, dataDir string, exec Executor) *Service {
	if driver == nil {
		driver = NewDefaultDriver()
	}
	wd, _ := os.Getwd()
	if dataDir == "" {
		dataDir = "./dist"
	}
	runnerBin, _ := filepath.Abs(filepath.Join(dataDir, "pluginctl"))
	if wdAbs, err := filepath.Abs(wd); err == nil {
		wd = wdAbs
	}
	return &Service{
		pool:      pool,
		driver:    driver,
		runnerBin: runnerBin,
		workDir:   wd,
		executor:  exec,
		memTasks:  make(map[string]Task),
	}
}

func (s *Service) ListTasks(ctx context.Context, tenantID string) ([]Task, error) {
	var tasks []Task
	if s.pool == nil {
		s.mu.RLock()
		for _, t := range s.memTasks {
			if tenantID != "" && t.TenantID != "" && t.TenantID != tenantID {
				continue
			}
			tasks = append(tasks, t)
		}
		s.mu.RUnlock()
		sort.Slice(tasks, func(i, j int) bool { return tasks[i].ID < tasks[j].ID })
	} else {
		rows, err := s.pool.Query(ctx, `
			SELECT id, COALESCE(tenant_id::text, ''), name, task_kind, schedule, enabled, args_json,
			       last_run_at, last_status, last_error, created_at, updated_at
			FROM platform.scheduled_tasks
			WHERE deleted_at IS NULL
			  AND ($1 = '' OR tenant_id IS NULL OR tenant_id = $1::uuid)
			ORDER BY id`, tenantID)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		for rows.Next() {
			var t Task
			if err := rows.Scan(
				&t.ID, &t.TenantID, &t.Name, &t.TaskKind, &t.Schedule, &t.Enabled, &t.ArgsJSON,
				&t.LastRunAt, &t.LastStatus, &t.LastError, &t.CreatedAt, &t.UpdatedAt,
			); err != nil {
				return nil, err
			}
			tasks = append(tasks, t)
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}

	for i := range tasks {
		tasks[i].OSStatus = s.driver.Inspect(ctx, tasks[i].ID)
	}
	return tasks, nil
}

func (s *Service) UpsertTask(ctx context.Context, t Task) (Task, error) {
	if err := ValidateTask(t); err != nil {
		return Task{}, err
	}
	if len(t.ArgsJSON) == 0 {
		t.ArgsJSON = json.RawMessage(`{}`)
	}
	now := time.Now().UTC()
	if s.pool == nil {
		s.mu.Lock()
		existing, ok := s.memTasks[t.ID]
		if ok {
			if t.TenantID != "" && existing.TenantID != "" && existing.TenantID != t.TenantID {
				s.mu.Unlock()
				return Task{}, fmt.Errorf("scheduled task %q belongs to another tenant", t.ID)
			}
			t.CreatedAt = existing.CreatedAt
			t.LastRunAt = existing.LastRunAt
			t.LastStatus = existing.LastStatus
			t.LastError = existing.LastError
		} else {
			t.CreatedAt = now
		}
		t.UpdatedAt = now
		s.memTasks[t.ID] = t
		s.mu.Unlock()
	} else {
		tag, err := s.pool.Exec(ctx, `
			INSERT INTO platform.scheduled_tasks (id, tenant_id, name, task_kind, schedule, enabled, args_json, deleted_at, updated_at)
			VALUES ($1, NULLIF($7, '')::uuid, $2, $3, $4, $5, $6::jsonb, NULL, now())
			ON CONFLICT (id) DO UPDATE SET
				name = EXCLUDED.name,
				task_kind = EXCLUDED.task_kind,
				schedule = EXCLUDED.schedule,
				enabled = EXCLUDED.enabled,
				args_json = EXCLUDED.args_json,
				deleted_at = NULL,
				updated_at = now()
			WHERE platform.scheduled_tasks.tenant_id IS NULL
			   OR NULLIF($7, '')::uuid IS NULL
			   OR platform.scheduled_tasks.tenant_id = NULLIF($7, '')::uuid`,
			t.ID, t.Name, t.TaskKind, t.Schedule, t.Enabled, string(t.ArgsJSON), t.TenantID,
		)
		if err != nil {
			return Task{}, err
		}
		if tag.RowsAffected() == 0 {
			return Task{}, fmt.Errorf("scheduled task %q belongs to another tenant", t.ID)
		}
		t.UpdatedAt = now
	}

	if err := s.driver.Sync(ctx, t, s.runnerBin, s.workDir); err != nil {
		return Task{}, fmt.Errorf("sync native OS timer: %w", err)
	}
	t.OSStatus = s.driver.Inspect(ctx, t.ID)
	return t, nil
}

func (s *Service) ToggleTask(ctx context.Context, tenantID, id string, enabled bool) (Task, error) {
	tasks, err := s.ListTasks(ctx, tenantID)
	if err != nil {
		return Task{}, err
	}
	for _, t := range tasks {
		if t.ID == id {
			t.Enabled = enabled
			if t.TenantID == "" {
				t.TenantID = tenantID
			}
			return s.UpsertTask(ctx, t)
		}
	}
	return Task{}, fmt.Errorf("scheduled task %q not found", id)
}

func (s *Service) DeleteTask(ctx context.Context, tenantID, id string) error {
	if s.pool == nil {
		s.mu.Lock()
		if existing, ok := s.memTasks[id]; ok {
			if tenantID != "" && existing.TenantID != "" && existing.TenantID != tenantID {
				s.mu.Unlock()
				return fmt.Errorf("scheduled task %q not found", id)
			}
			delete(s.memTasks, id)
		}
		s.mu.Unlock()
		return s.driver.Remove(ctx, id)
	}
	tag, err := s.pool.Exec(ctx, `
		UPDATE platform.scheduled_tasks
		SET deleted_at = now(), enabled = FALSE, updated_at = now()
		WHERE id = $1
		  AND deleted_at IS NULL
		  AND ($2 = '' OR tenant_id IS NULL OR tenant_id = $2::uuid)`,
		id, tenantID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("scheduled task %q not found", id)
	}
	return s.driver.Remove(ctx, id)
}

func advisoryKey(taskID string) int64 {
	h := fnv.New64a()
	_, _ = h.Write([]byte("baseplate-task:" + taskID))
	return int64(h.Sum64() & 0x7fffffffffffffff)
}

// RunNow executes task id under a PostgreSQL advisory lock and records the run in platform.task_runs.
func (s *Service) RunNow(ctx context.Context, tenantID, id, triggeredBy string) (TaskRun, error) {
	if triggeredBy == "" {
		triggeredBy = "manual"
	}
	tasks, err := s.ListTasks(ctx, tenantID)
	if err != nil {
		return TaskRun{}, err
	}
	var target *Task
	for i := range tasks {
		if tasks[i].ID == id {
			target = &tasks[i]
			break
		}
	}
	if target == nil {
		return TaskRun{}, fmt.Errorf("scheduled task %q not found", id)
	}

	runTenant := target.TenantID
	if runTenant == "" {
		runTenant = tenantID
	}
	run := TaskRun{
		ID:          uuid.NewString(),
		TenantID:    runTenant,
		TaskID:      id,
		StartedAt:   time.Now().UTC(),
		Status:      "running",
		TriggeredBy: triggeredBy,
	}

	if s.pool != nil {
		lockKey := advisoryKey(id)
		var acquired bool
		if err := s.pool.QueryRow(ctx, `SELECT pg_try_advisory_lock($1)`, lockKey).Scan(&acquired); err == nil && !acquired {
			now := time.Now().UTC()
			run.FinishedAt = &now
			run.Status = "skipped_locked"
			run.Output = "another instance holds the advisory lock"
			s.recordRun(ctx, run)
			return run, nil
		}
		defer func() {
			_, _ = s.pool.Exec(context.Background(), `SELECT pg_advisory_unlock($1)`, lockKey)
		}()
	}

	var output string
	var execErr error
	if s.executor != nil {
		output, execErr = s.executor(ctx, *target)
	} else {
		output = "no executor configured"
	}

	finished := time.Now().UTC()
	run.FinishedAt = &finished
	run.Output = output
	if execErr != nil {
		run.Status = "failed"
		run.ExitCode = 1
		if run.Output == "" {
			run.Output = execErr.Error()
		}
	} else {
		run.Status = "succeeded"
		run.ExitCode = 0
	}

	s.recordRun(ctx, run)
	return run, execErr
}

func (s *Service) recordRun(ctx context.Context, run TaskRun) {
	if s.pool == nil {
		s.mu.Lock()
		s.memRuns = append([]TaskRun{run}, s.memRuns...)
		if len(s.memRuns) > 200 {
			s.memRuns = s.memRuns[:200]
		}
		if t, ok := s.memTasks[run.TaskID]; ok {
			t.LastRunAt = run.FinishedAt
			t.LastStatus = run.Status
			if run.Status == "failed" {
				t.LastError = run.Output
			} else {
				t.LastError = ""
			}
			s.memTasks[run.TaskID] = t
		}
		s.mu.Unlock()
		return
	}

	_, _ = s.pool.Exec(ctx, `
		INSERT INTO platform.task_runs (id, tenant_id, task_id, started_at, finished_at, status, exit_code, output, triggered_by)
		VALUES ($1::uuid, NULLIF($9, '')::uuid, $2, $3, $4, $5, $6, $7, $8)`,
		run.ID, run.TaskID, run.StartedAt, run.FinishedAt, run.Status, run.ExitCode, run.Output, run.TriggeredBy, run.TenantID,
	)
	lastErr := ""
	if run.Status == "failed" {
		lastErr = run.Output
	}
	_, _ = s.pool.Exec(ctx, `
		UPDATE platform.scheduled_tasks
		SET last_run_at = $2, last_status = $3, last_error = $4, updated_at = now()
		WHERE id = $1`,
		run.TaskID, run.FinishedAt, run.Status, lastErr,
	)
}

func (s *Service) ListRuns(ctx context.Context, tenantID, taskID string, limit int) ([]TaskRun, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if s.pool == nil {
		s.mu.RLock()
		defer s.mu.RUnlock()
		var out []TaskRun
		for _, r := range s.memRuns {
			if tenantID != "" && r.TenantID != "" && r.TenantID != tenantID {
				continue
			}
			if taskID != "" && r.TaskID != taskID {
				continue
			}
			out = append(out, r)
			if len(out) >= limit {
				break
			}
		}
		return out, nil
	}

	query := `
		SELECT id::text, COALESCE(tenant_id::text, ''), task_id, started_at, finished_at, status, exit_code, output, triggered_by
		FROM platform.task_runs
		WHERE ($1 = '' OR tenant_id IS NULL OR tenant_id = $1::uuid)
		ORDER BY started_at DESC
		LIMIT $2`
	args := []any{tenantID, limit}
	if taskID != "" {
		query = `
			SELECT id::text, COALESCE(tenant_id::text, ''), task_id, started_at, finished_at, status, exit_code, output, triggered_by
			FROM platform.task_runs
			WHERE ($1 = '' OR tenant_id IS NULL OR tenant_id = $1::uuid)
			  AND task_id = $2
			ORDER BY started_at DESC
			LIMIT $3`
		args = []any{tenantID, taskID, limit}
	}
	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TaskRun{}
	for rows.Next() {
		var r TaskRun
		if err := rows.Scan(&r.ID, &r.TenantID, &r.TaskID, &r.StartedAt, &r.FinishedAt, &r.Status, &r.ExitCode, &r.Output, &r.TriggeredBy); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
