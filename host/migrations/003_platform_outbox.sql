-- +goose Up
CREATE TABLE IF NOT EXISTS platform.outbox (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    module_role NAME NOT NULL DEFAULT current_user,
    tenant_id UUID NOT NULL,
    dispatch_type TEXT NOT NULL CHECK (dispatch_type IN ('job', 'event')),
    kind TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    dispatched_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_outbox_pending
ON platform.outbox(created_at)
WHERE dispatched_at IS NULL;

-- +goose Down
DROP TABLE IF EXISTS platform.outbox;
