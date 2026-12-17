-- +goose Up
CREATE TABLE IF NOT EXISTS scheduled_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    saved_report_id UUID NOT NULL REFERENCES saved_reports(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    schedule VARCHAR(128) NOT NULL,
    format TEXT NOT NULL DEFAULT 'csv',
    template_id UUID,
    params_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    delivery_kind TEXT NOT NULL DEFAULT 'storage' CHECK (delivery_kind IN ('storage', 'email', 'webhook')),
    delivery_target TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_at TIMESTAMPTZ,
    last_status TEXT NOT NULL DEFAULT '',
    last_error TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_scheduled_reports_tenant ON scheduled_reports (tenant_id, deleted_at);

ALTER TABLE scheduled_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS scheduled_reports_tenant_isolation ON scheduled_reports;
CREATE POLICY scheduled_reports_tenant_isolation ON scheduled_reports
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- +goose Down
DROP TABLE IF EXISTS scheduled_reports;
