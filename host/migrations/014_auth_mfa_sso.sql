-- +goose Up
ALTER TABLE platform.users
    ADD COLUMN IF NOT EXISTS recovery_codes_enc TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS platform.sso_states (
    state TEXT PRIMARY KEY,
    provider_id UUID NOT NULL REFERENCES platform.auth_providers(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
    code_verifier TEXT NOT NULL,
    nonce TEXT NOT NULL DEFAULT '',
    redirect_to TEXT NOT NULL DEFAULT '/',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sso_states_expires ON platform.sso_states (expires_at);

-- +goose Down
DROP TABLE IF EXISTS platform.sso_states;
ALTER TABLE platform.users DROP COLUMN IF EXISTS recovery_codes_enc;
