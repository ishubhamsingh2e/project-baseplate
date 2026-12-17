-- +goose Up
CREATE TABLE IF NOT EXISTS platform.settings (
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    value_json JSONB NOT NULL,
    updated_by UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, key)
);

CREATE TABLE IF NOT EXISTS platform.auth_policies (
    tenant_id UUID PRIMARY KEY REFERENCES platform.tenants(id) ON DELETE CASCADE,
    min_password_length INT NOT NULL DEFAULT 15,
    min_password_length_mfa INT NOT NULL DEFAULT 8,
    password_expiry_days INT NOT NULL DEFAULT 0,
    require_mfa BOOLEAN NOT NULL DEFAULT FALSE,
    session_idle_minutes INT NOT NULL DEFAULT 30,
    session_max_hours INT NOT NULL DEFAULT 12,
    allow_self_signup BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform.auth_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    issuer_url TEXT,
    client_id TEXT,
    client_secret_enc TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, kind, name)
);

-- +goose Down
DROP TABLE IF EXISTS platform.auth_providers;
DROP TABLE IF EXISTS platform.auth_policies;
DROP TABLE IF EXISTS platform.settings;
