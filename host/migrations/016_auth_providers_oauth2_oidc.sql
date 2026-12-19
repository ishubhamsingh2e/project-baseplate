-- +goose Up
ALTER TABLE platform.auth_providers
    ADD COLUMN IF NOT EXISTS slug TEXT,
    ADD COLUMN IF NOT EXISTS protocol TEXT NOT NULL DEFAULT 'oidc',
    ADD COLUMN IF NOT EXISTS authorization_url TEXT,
    ADD COLUMN IF NOT EXISTS token_url TEXT,
    ADD COLUMN IF NOT EXISTS userinfo_url TEXT,
    ADD COLUMN IF NOT EXISTS scopes TEXT,
    ADD COLUMN IF NOT EXISTS auto_provision BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS default_role_id UUID REFERENCES platform.roles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Backfill slug for any pre-existing auth_providers rows safely
UPDATE platform.auth_providers
SET slug = lower(regexp_replace(COALESCE(NULLIF(BTRIM(kind), ''), id::text), '[^a-zA-Z0-9_-]+', '-', 'g'))
WHERE slug IS NULL OR BTRIM(slug) = '';

-- Disambiguate any duplicate slugs within the same tenant before adding unique index
WITH ranked AS (
    SELECT id,
           slug,
           ROW_NUMBER() OVER (PARTITION BY tenant_id, slug ORDER BY created_at ASC, id ASC) AS rn
    FROM platform.auth_providers
    WHERE deleted_at IS NULL
)
UPDATE platform.auth_providers ap
SET slug = ap.slug || '-' || LEFT(ap.id::text, 8)
FROM ranked r
WHERE ap.id = r.id AND r.rn > 1;

ALTER TABLE platform.auth_providers
    ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_providers_tenant_slug
    ON platform.auth_providers (tenant_id, slug)
    WHERE deleted_at IS NULL;

-- +goose Down
DROP INDEX IF EXISTS platform.uq_auth_providers_tenant_slug;
ALTER TABLE platform.auth_providers
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS default_role_id,
    DROP COLUMN IF EXISTS auto_provision,
    DROP COLUMN IF EXISTS scopes,
    DROP COLUMN IF EXISTS userinfo_url,
    DROP COLUMN IF EXISTS token_url,
    DROP COLUMN IF EXISTS authorization_url,
    DROP COLUMN IF EXISTS protocol,
    DROP COLUMN IF EXISTS slug;
