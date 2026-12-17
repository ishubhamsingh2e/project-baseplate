package database

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/url"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

var validModuleIDRe = regexp.MustCompile(`^[a-z][a-z0-9_]{0,31}$`)

// ValidateModuleID checks that id is safe to use as a PostgreSQL schema and role suffix.
func ValidateModuleID(id string) error {
	if !validModuleIDRe.MatchString(id) {
		return fmt.Errorf("invalid module id %q: must match ^[a-z][a-z0-9_]{0,31}$", id)
	}
	if id == "platform" || id == "public" || id == "pg_catalog" || id == "information_schema" {
		return fmt.Errorf("reserved schema name %q", id)
	}
	return nil
}

// ProvisionModuleDatabase creates the module's isolated PostgreSQL schema and mod_<id> role,
// sets search_path, grants column-restricted INSERT on platform.outbox, and returns a scoped DSN.
func ProvisionModuleDatabase(ctx context.Context, pool *pgxpool.Pool, baseDSN, moduleID string) (string, error) {
	if err := ValidateModuleID(moduleID); err != nil {
		return "", err
	}
	if pool == nil {
		return "", fmt.Errorf("postgres pool is nil")
	}

	role := "mod_" + moduleID
	password, err := randomHex(24)
	if err != nil {
		return "", err
	}

	// Create or rotate password for mod_<id>
	stmt := fmt.Sprintf(`
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '%s') THEN
        CREATE ROLE %s WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '%s';
    ELSE
        ALTER ROLE %s WITH LOGIN PASSWORD '%s';
    END IF;
END $$;`, role, role, password, role, password)

	if _, err := pool.Exec(ctx, stmt); err != nil {
		return "", fmt.Errorf("provision role %s: %w", role, err)
	}

	ddl := fmt.Sprintf(`
CREATE SCHEMA IF NOT EXISTS %s AUTHORIZATION %s;
ALTER ROLE %s SET search_path = %s, public;
GRANT USAGE, CREATE ON SCHEMA %s TO %s;
GRANT USAGE ON SCHEMA platform TO %s;
GRANT INSERT (tenant_id, dispatch_type, kind, payload) ON platform.outbox TO %s;
`, moduleID, role, role, moduleID, moduleID, role, role, role)

	if _, err := pool.Exec(ctx, ddl); err != nil {
		return "", fmt.Errorf("provision schema %s: %w", moduleID, err)
	}

	if moduleID == "reporting" {
		grantReportingSQL := fmt.Sprintf(`
DO $$
BEGIN
	IF to_regclass('platform.system_logs') IS NOT NULL THEN
		EXECUTE 'GRANT SELECT ON TABLE platform.system_logs TO %s';
	END IF;
	IF to_regclass('platform.log_archives') IS NOT NULL THEN
		EXECUTE 'GRANT SELECT ON TABLE platform.log_archives TO %s';
	END IF;
END $$;
`, role, role)
		if _, err := pool.Exec(ctx, grantReportingSQL); err != nil {
			return "", fmt.Errorf("grant reporting read access for %s: %w", role, err)
		}
	}

	return ScopedDSN(baseDSN, role, password)
}

// ScopedDSN rewrites baseDSN with the module's dedicated role and password.
func ScopedDSN(baseDSN, username, password string) (string, error) {
	u, err := url.Parse(baseDSN)
	if err != nil {
		return "", fmt.Errorf("parse base DSN: %w", err)
	}
	if !strings.HasPrefix(u.Scheme, "postgres") {
		return "", fmt.Errorf("unsupported DSN scheme %q", u.Scheme)
	}
	u.User = url.UserPassword(username, password)
	return u.String(), nil
}

func randomHex(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
