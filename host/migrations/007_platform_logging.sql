-- +goose Up
CREATE TABLE IF NOT EXISTS platform.system_logs (
    id TEXT NOT NULL,
    ts TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    level VARCHAR(16) NOT NULL,
    category VARCHAR(32) NOT NULL,
    service VARCHAR(64) NOT NULL,
    pid INT NOT NULL DEFAULT 0,
    message TEXT NOT NULL,
    trace_id VARCHAR(64) NOT NULL DEFAULT '',
    request_id VARCHAR(64) NOT NULL DEFAULT '',
    tenant_id TEXT NOT NULL DEFAULT '',
    user_id TEXT NOT NULL DEFAULT '',
    client_ip VARCHAR(64) NOT NULL DEFAULT '',
    http_method VARCHAR(16) NOT NULL DEFAULT '',
    http_path TEXT NOT NULL DEFAULT '',
    http_status INT NOT NULL DEFAULT 0,
    latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    error_kind VARCHAR(128) NOT NULL DEFAULT '',
    error_message TEXT NOT NULL DEFAULT '',
    stack_trace TEXT NOT NULL DEFAULT '',
    attrs JSONB NOT NULL DEFAULT '{}'::jsonb,
    PRIMARY KEY (ts, id)
) PARTITION BY RANGE (ts);

CREATE TABLE IF NOT EXISTS platform.system_logs_default
    PARTITION OF platform.system_logs DEFAULT;

CREATE INDEX IF NOT EXISTS idx_system_logs_ts ON platform.system_logs (ts DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_cat_lvl_ts ON platform.system_logs (category, level, ts DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_tenant_ts ON platform.system_logs (tenant_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_trace ON platform.system_logs (trace_id) WHERE trace_id <> '';
CREATE INDEX IF NOT EXISTS idx_system_logs_attrs ON platform.system_logs USING GIN (attrs);

CREATE TABLE IF NOT EXISTS platform.log_archives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category VARCHAR(32) NOT NULL,
    source VARCHAR(32) NOT NULL,
    start_ts TIMESTAMPTZ NOT NULL,
    end_ts TIMESTAMPTZ NOT NULL,
    record_count BIGINT NOT NULL DEFAULT 0,
    size_bytes BIGINT NOT NULL DEFAULT 0,
    compression VARCHAR(16) NOT NULL,
    sha256 VARCHAR(64) NOT NULL,
    storage_uri TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_log_archives_created ON platform.log_archives (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_log_archives_category ON platform.log_archives (category, start_ts DESC);

-- +goose Down
DROP TABLE IF EXISTS platform.log_archives;
DROP TABLE IF EXISTS platform.system_logs_default;
DROP TABLE IF EXISTS platform.system_logs;
