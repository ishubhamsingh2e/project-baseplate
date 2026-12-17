-- +goose Up
CREATE TABLE IF NOT EXISTS platform.files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'local',
    storage_key TEXT NOT NULL,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    size_bytes BIGINT NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL DEFAULT '',
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform.templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES platform.tenants(id) ON DELETE CASCADE,
    module TEXT NOT NULL,
    key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('pdf', 'email', 'sms', 'excel', 'csv')),
    UNIQUE NULLS NOT DISTINCT (tenant_id, key)
);

CREATE TABLE IF NOT EXISTS platform.template_versions (
    template_id UUID NOT NULL REFERENCES platform.templates(id) ON DELETE CASCADE,
    version INT NOT NULL,
    content JSONB NOT NULL,
    schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (template_id, version)
);

CREATE TABLE IF NOT EXISTS platform.notification_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    channel TEXT NOT NULL,
    recipient TEXT NOT NULL,
    template_key TEXT NOT NULL,
    status TEXT NOT NULL,
    provider_id TEXT NOT NULL DEFAULT '',
    error_msg TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform.saved_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    dataset_key TEXT NOT NULL,
    columns TEXT[] NOT NULL DEFAULT '{}',
    filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    template_key TEXT,
    schedule_cron TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE IF EXISTS platform.saved_reports;
DROP TABLE IF EXISTS platform.notification_deliveries;
DROP TABLE IF EXISTS platform.template_versions;
DROP TABLE IF EXISTS platform.templates;
DROP TABLE IF EXISTS platform.files;
