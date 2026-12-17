-- +goose Up
CREATE TABLE IF NOT EXISTS platform.scheduled_tasks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    task_kind VARCHAR(64) NOT NULL,
    schedule VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    args_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_run_at TIMESTAMPTZ,
    last_status VARCHAR(32) NOT NULL DEFAULT '',
    last_error TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform.task_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id TEXT NOT NULL REFERENCES platform.scheduled_tasks(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    status VARCHAR(32) NOT NULL DEFAULT 'running',
    exit_code INT NOT NULL DEFAULT 0,
    output TEXT NOT NULL DEFAULT '',
    triggered_by VARCHAR(32) NOT NULL DEFAULT 'os_timer'
);

CREATE INDEX IF NOT EXISTS idx_task_runs_task_started ON platform.task_runs (task_id, started_at DESC);

-- +goose Down
DROP TABLE IF EXISTS platform.task_runs;
DROP TABLE IF EXISTS platform.scheduled_tasks;
