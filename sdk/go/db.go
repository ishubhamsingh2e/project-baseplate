package sdk

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// OpenPool opens a pgxpool.Pool using the module's scoped DSN.
func OpenPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse postgres dsn: %w", err)
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("connect postgres pool: %w", err)
	}
	return pool, nil
}

// WithTenantTx runs fn inside a Postgres transaction with app.tenant_id set locally for RLS.
func WithTenantTx(ctx context.Context, pool *pgxpool.Pool, tenantID string, fn func(pgx.Tx) error) error {
	if pool == nil {
		return fmt.Errorf("postgres pool is nil")
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	if _, err := tx.Exec(ctx, `SELECT set_config('app.tenant_id', $1, true)`, tenantID); err != nil {
		return fmt.Errorf("set app.tenant_id: %w", err)
	}

	if err := fn(tx); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit tx: %w", err)
	}
	return nil
}

// InsertOutbox inserts a job or event into platform.outbox inside the caller's transaction.
// Postgres automatically sets module_role = current_user via column grant.
func InsertOutbox(ctx context.Context, tx pgx.Tx, tenantID, dispatchType, kind string, payloadJSON []byte) error {
	_, err := tx.Exec(
		ctx,
		`INSERT INTO platform.outbox (tenant_id, dispatch_type, kind, payload) VALUES ($1, $2, $3, $4)`,
		tenantID,
		dispatchType,
		kind,
		payloadJSON,
	)
	if err != nil {
		return fmt.Errorf("insert platform.outbox: %w", err)
	}
	return nil
}
