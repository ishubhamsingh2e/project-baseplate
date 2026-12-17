-- +goose Up
CREATE TABLE IF NOT EXISTS platform.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL DEFAULT '', -- empty string = tenant-wide broadcast
    category TEXT NOT NULL DEFAULT 'system', -- system | security | workflow | module
    severity TEXT NOT NULL DEFAULT 'info', -- info | success | warning | error
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    action_url TEXT NOT NULL DEFAULT '',
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    is_starred BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notifications_inbox
    ON platform.notifications (tenant_id, user_id, created_at DESC)
    WHERE deleted_at IS NULL;

-- +goose Down
DROP TABLE IF EXISTS platform.notifications;
