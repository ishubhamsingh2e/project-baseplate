-- +goose Up
-- Enforce tenant isolation via PostgreSQL Row-Level Security whenever app.tenant_id is set.
-- +goose StatementBegin
DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY[
        'platform.scopes',
        'platform.users',
        'platform.roles',
        'platform.api_keys',
        'platform.auth_providers',
        'platform.connections',
        'platform.webhook_endpoints',
        'platform.scheduled_tasks',
        'platform.task_runs',
        'platform.notifications',
        'platform.audit_logs'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %s', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %s USING (NULLIF(current_setting(''app.tenant_id'', true), '''') IS NULL OR tenant_id IS NULL OR tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (NULLIF(current_setting(''app.tenant_id'', true), '''') IS NULL OR tenant_id IS NULL OR tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
            tbl
        );
    END LOOP;
END $$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY[
        'platform.scopes',
        'platform.users',
        'platform.roles',
        'platform.api_keys',
        'platform.auth_providers',
        'platform.connections',
        'platform.webhook_endpoints',
        'platform.scheduled_tasks',
        'platform.task_runs',
        'platform.notifications',
        'platform.audit_logs'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %s', tbl);
        EXECUTE format('ALTER TABLE %s DISABLE ROW LEVEL SECURITY', tbl);
    END LOOP;
END $$;
-- +goose StatementEnd
