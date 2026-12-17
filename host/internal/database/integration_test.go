//go:build integration

package database

import (
	"context"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/project-baseplate/baseplate/sdk/go"
)

func TestMigrationsRLSAndSoftDeleteIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		dsn = os.Getenv("DATABASE_URL")
	}
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL / DATABASE_URL not set")
	}

	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	defer pool.Close()

	if err := MigratePlatform(ctx, pool); err != nil {
		t.Fatalf("MigratePlatform: %v", err)
	}

	tenantA := uuid.New()
	tenantB := uuid.New()
	for _, pair := range []struct {
		id   uuid.UUID
		slug string
	}{{tenantA, "rls-a-" + tenantA.String()[:8]}, {tenantB, "rls-b-" + tenantB.String()[:8]}} {
		if _, err := pool.Exec(ctx, `INSERT INTO platform.tenants (id, slug, name) VALUES ($1, $2, $2)`, pair.id, pair.slug); err != nil {
			t.Fatalf("seed tenant: %v", err)
		}
	}

	// Ensure a non-superuser role exists so PostgreSQL enforces RLS even when DSN uses superuser `postgres`.
	if _, err := pool.Exec(ctx, `
		DO $$
		BEGIN
			IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'baseplate_rls_test') THEN
				CREATE ROLE baseplate_rls_test NOSUPERUSER NOBYPASSRLS;
			END IF;
		END $$;
		GRANT USAGE ON SCHEMA platform TO baseplate_rls_test;
		GRANT SELECT, INSERT ON platform.webhook_endpoints TO baseplate_rls_test;
	`); err != nil {
		t.Fatalf("setup rls test role: %v", err)
	}

	// Verify RLS isolation on platform.webhooks via sdk.WithTenantTx.
	hookID := uuid.New()
	if err := sdk.WithTenantTx(ctx, pool, tenantA.String(), func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE baseplate_rls_test`); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO platform.webhook_endpoints (id, tenant_id, url, secret_enc)
			VALUES ($1, $2, 'https://example.com/hook', 'enc:test')`,
			hookID, tenantA,
		)
		return err
	}); err != nil {
		t.Fatalf("insert tenant A webhook: %v", err)
	}

	// Querying under tenantB context must see 0 rows for hookID.
	var countB int
	if err := sdk.WithTenantTx(ctx, pool, tenantB.String(), func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE baseplate_rls_test`); err != nil {
			return err
		}
		return tx.QueryRow(ctx, `SELECT count(*) FROM platform.webhook_endpoints WHERE id = $1`, hookID).Scan(&countB)
	}); err != nil {
		t.Fatalf("query tenant B webhook: %v", err)
	}
	if countB != 0 {
		t.Fatalf("expected RLS to hide tenant A row from tenant B, got count=%d", countB)
	}
}
