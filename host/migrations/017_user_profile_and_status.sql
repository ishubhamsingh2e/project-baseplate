-- +goose Up
ALTER TABLE platform.users
    ADD COLUMN IF NOT EXISTS display_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS presence_status TEXT NOT NULL DEFAULT 'online'
        CHECK (presence_status IN ('online', 'busy', 'away', 'offline', 'dnd'));

-- +goose Down
ALTER TABLE platform.users
    DROP COLUMN IF EXISTS presence_status,
    DROP COLUMN IF EXISTS avatar_url,
    DROP COLUMN IF EXISTS display_name;
