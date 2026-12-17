-- +goose Up
CREATE TABLE IF NOT EXISTS platform.audit_logs (
    id BIGSERIAL PRIMARY KEY,
    previous_hash VARCHAR(64),
    current_hash VARCHAR(64) NOT NULL,
    table_name VARCHAR(128) NOT NULL,
    operation VARCHAR(32) NOT NULL,
    record_id VARCHAR(128) NOT NULL,
    actor_id UUID,
    tenant_id UUID NOT NULL,
    changed_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    client_ip INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_record ON platform.audit_logs(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_platform_audit_tenant_created ON platform.audit_logs(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_audit_actor ON platform.audit_logs(actor_id);

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION platform.prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Cryptographic audit log records are strictly immutable. UPDATE and DELETE operations are forbidden.';
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

DROP TRIGGER IF EXISTS trg_platform_audit_logs_immutable ON platform.audit_logs;
CREATE TRIGGER trg_platform_audit_logs_immutable
BEFORE UPDATE OR DELETE ON platform.audit_logs
FOR EACH ROW EXECUTE FUNCTION platform.prevent_audit_log_modification();

-- +goose Down
DROP TRIGGER IF EXISTS trg_platform_audit_logs_immutable ON platform.audit_logs;
DROP FUNCTION IF EXISTS platform.prevent_audit_log_modification();
DROP TABLE IF EXISTS platform.audit_logs;
