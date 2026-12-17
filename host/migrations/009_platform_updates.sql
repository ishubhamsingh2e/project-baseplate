-- +goose Up
CREATE TABLE IF NOT EXISTS platform.release_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_kind TEXT NOT NULL, -- platform | module | plugin
    target_id TEXT NOT NULL,
    version TEXT NOT NULL,
    previous_version TEXT NOT NULL DEFAULT '',
    sha256 TEXT NOT NULL DEFAULT '',
    release_notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active', -- staged | active | failed | rolled_back
    error_msg TEXT NOT NULL DEFAULT '',
    installed_by TEXT NOT NULL DEFAULT '',
    installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    rolled_back_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_release_history_target
    ON platform.release_history (target_kind, target_id, installed_at DESC);

-- +goose Down
DROP TABLE IF EXISTS platform.release_history;
