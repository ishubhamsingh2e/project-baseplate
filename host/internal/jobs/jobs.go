package jobs

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/host/internal/events"
	"github.com/project-baseplate/baseplate/host/internal/supervisor"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivermigrate"
)

// ModuleJobArgs executes HandleJob on the owning module via River.
type ModuleJobArgs struct {
	ModuleID    string          `json:"moduleId"`
	TenantID    string          `json:"tenantId"`
	JobKind     string          `json:"kind"`
	PayloadJSON json.RawMessage `json:"payloadJson"`
}

func (ModuleJobArgs) Kind() string { return "platform.module_job" }

// ModuleEventArgs executes HandleEvent on a subscribed module via River.
type ModuleEventArgs struct {
	ModuleID    string          `json:"moduleId"`
	TenantID    string          `json:"tenantId"`
	KindName    string          `json:"kind"`
	PayloadJSON json.RawMessage `json:"payloadJson"`
}

func (ModuleEventArgs) Kind() string { return "platform.module_event" }

type moduleJobWorker struct {
	river.WorkerDefaults[ModuleJobArgs]
	sup *supervisor.Supervisor
}

func (w *moduleJobWorker) Work(ctx context.Context, job *river.Job[ModuleJobArgs]) error {
	client, ok := w.sup.Client(job.Args.ModuleID)
	if !ok {
		return fmt.Errorf("module %s not ready", job.Args.ModuleID)
	}
	_, err := client.HandleJob(ctx, &platformv1.HandleJobRequest{
		JobId:       fmt.Sprintf("%d", job.ID),
		TenantId:    job.Args.TenantID,
		Kind:        job.Args.JobKind,
		PayloadJson: job.Args.PayloadJSON,
	})
	return err
}

type moduleEventWorker struct {
	river.WorkerDefaults[ModuleEventArgs]
	sup *supervisor.Supervisor
}

func (w *moduleEventWorker) Work(ctx context.Context, job *river.Job[ModuleEventArgs]) error {
	client, ok := w.sup.Client(job.Args.ModuleID)
	if !ok {
		return fmt.Errorf("module %s not ready", job.Args.ModuleID)
	}
	_, err := client.HandleEvent(ctx, &platformv1.HandleEventRequest{
		EventId:     fmt.Sprintf("%d", job.ID),
		TenantId:    job.Args.TenantID,
		Kind:        job.Args.KindName,
		PayloadJson: job.Args.PayloadJSON,
	})
	return err
}

// Runner manages River migrations, workers, and the platform.outbox relay loop.
type Runner struct {
	pool   *pgxpool.Pool
	client *river.Client[pgx.Tx]
	events *events.Registry
}

// Start runs River schema migrations, starts worker queues, and launches the outbox relay.
func Start(ctx context.Context, pool *pgxpool.Pool, sup *supervisor.Supervisor, evReg *events.Registry) (*Runner, error) {
	driver := riverpgxv5.New(pool)
	migrator, err := rivermigrate.New(driver, nil)
	if err != nil {
		return nil, fmt.Errorf("init river migrator: %w", err)
	}
	if _, err := migrator.Migrate(ctx, rivermigrate.DirectionUp, nil); err != nil {
		return nil, fmt.Errorf("migrate river tables: %w", err)
	}

	workers := river.NewWorkers()
	river.AddWorker(workers, &moduleJobWorker{sup: sup})
	river.AddWorker(workers, &moduleEventWorker{sup: sup})
	river.AddWorker(workers, &bulkImportWorker{})

	client, err := river.NewClient(driver, &river.Config{
		Queues: map[string]river.QueueConfig{
			river.QueueDefault: {MaxWorkers: 16},
		},
		Workers: workers,
	})
	if err != nil {
		return nil, fmt.Errorf("create river client: %w", err)
	}
	if err := client.Start(ctx); err != nil {
		return nil, fmt.Errorf("start river client: %w", err)
	}

	r := &Runner{pool: pool, client: client, events: evReg}
	go r.relayLoop(ctx)
	return r, nil
}

func (r *Runner) Stop(ctx context.Context) error {
	if r == nil || r.client == nil {
		return nil
	}
	return r.client.Stop(ctx)
}

func (r *Runner) relayLoop(ctx context.Context) {
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := r.relayBatch(ctx, 50); err != nil && ctx.Err() == nil {
				slog.Warn("outbox relay batch error", "error", err)
			}
		}
	}
}

func (r *Runner) relayBatch(ctx context.Context, limit int) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	rows, err := tx.Query(ctx, `
		SELECT id, module_role, tenant_id::text, dispatch_type, kind, payload
		FROM platform.outbox
		WHERE dispatched_at IS NULL
		ORDER BY id ASC
		FOR UPDATE SKIP LOCKED
		LIMIT $1`, limit)
	if err != nil {
		return err
	}

	type outboxRow struct {
		id           int64
		moduleRole   string
		tenantID     string
		dispatchType string
		kind         string
		payload      []byte
	}
	var batch []outboxRow
	for rows.Next() {
		var row outboxRow
		if err := rows.Scan(&row.id, &row.moduleRole, &row.tenantID, &row.dispatchType, &row.kind, &row.payload); err != nil {
			rows.Close()
			return err
		}
		batch = append(batch, row)
	}
	rows.Close()
	if len(batch) == 0 {
		return nil
	}

	for _, row := range batch {
		switch row.dispatchType {
		case "job":
			modID := strings.TrimPrefix(row.moduleRole, "mod_")
			if _, err := r.client.InsertTx(ctx, tx, ModuleJobArgs{
				ModuleID:    modID,
				TenantID:    row.tenantID,
				JobKind:     row.kind,
				PayloadJSON: row.payload,
			}, nil); err != nil {
				return err
			}
		case "event":
			for _, subMod := range r.events.Subscribers(row.kind) {
				if _, err := r.client.InsertTx(ctx, tx, ModuleEventArgs{
					ModuleID:    subMod,
					TenantID:    row.tenantID,
					KindName:    row.kind,
					PayloadJSON: row.payload,
				}, nil); err != nil {
					return err
				}
			}
		}
		if _, err := tx.Exec(ctx, `UPDATE platform.outbox SET dispatched_at = now() WHERE id = $1`, row.id); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}
