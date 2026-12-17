-- +goose Up
CREATE TABLE IF NOT EXISTS doc_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    scope_id UUID,
    name TEXT NOT NULL,
    cluster TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'healthy',
    cpu_pct INT NOT NULL DEFAULT 15,
    ram_pct INT NOT NULL DEFAULT 30,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    locked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doc_nodes_tenant_scope ON doc_nodes(tenant_id, scope_id);

ALTER TABLE doc_nodes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS doc_nodes_tenant_isolation ON doc_nodes;
CREATE POLICY doc_nodes_tenant_isolation ON doc_nodes
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- +goose Down
DROP TABLE IF EXISTS doc_nodes;
