-- +goose Up
ALTER TABLE saved_reports
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS output_formats_json JSONB NOT NULL DEFAULT '[]'::jsonb;

-- +goose Down
ALTER TABLE saved_reports
    DROP COLUMN IF EXISTS output_formats_json,
    DROP COLUMN IF EXISTS tags;
