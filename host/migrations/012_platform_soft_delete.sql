-- +goose Up
ALTER TABLE platform.auth_providers
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE platform.roles
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE platform.webhook_endpoints
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE platform.connections
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Replace unique constraints with partial unique indexes so soft-deleted rows do not block reuse.
ALTER TABLE platform.roles DROP CONSTRAINT IF EXISTS roles_tenant_id_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_roles_tenant_name_active
    ON platform.roles (tenant_id, name)
    WHERE deleted_at IS NULL;

-- +goose Down
DROP INDEX IF EXISTS platform.idx_roles_tenant_name_active;
ALTER TABLE platform.connections DROP COLUMN IF EXISTS deleted_at;
ALTER TABLE platform.webhook_endpoints DROP COLUMN IF EXISTS deleted_at;
ALTER TABLE platform.roles DROP COLUMN IF EXISTS deleted_at;
ALTER TABLE platform.auth_providers DROP COLUMN IF EXISTS deleted_at;
