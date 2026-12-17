-- +goose Up
ALTER TABLE platform.scheduled_tasks
    ADD COLUMN IF NOT EXISTS tenant_id UUID,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_tenant
    ON platform.scheduled_tasks (tenant_id)
    WHERE deleted_at IS NULL;

ALTER TABLE platform.task_runs
    ADD COLUMN IF NOT EXISTS tenant_id UUID;

CREATE INDEX IF NOT EXISTS idx_task_runs_tenant_started
    ON platform.task_runs (tenant_id, started_at DESC);

-- +goose Down
DROP INDEX IF EXISTS platform.idx_task_runs_tenant_started;
ALTER TABLE platform.task_runs DROP COLUMN IF EXISTS tenant_id;
DROP INDEX IF EXISTS platform.idx_scheduled_tasks_tenant;
ALTER TABLE platform.scheduled_tasks
    DROP COLUMN IF EXISTS deleted_at,
    DROP COLUMN IF EXISTS tenant_id;
