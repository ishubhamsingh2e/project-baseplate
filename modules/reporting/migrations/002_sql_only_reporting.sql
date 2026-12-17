-- +goose Up
UPDATE saved_reports
SET deleted_at = COALESCE(deleted_at, now()),
    mode = 'sql'
WHERE mode <> 'sql';

ALTER TABLE saved_reports DROP CONSTRAINT IF EXISTS saved_reports_mode_check;
ALTER TABLE saved_reports ADD CONSTRAINT saved_reports_mode_check CHECK (mode IN ('sql'));

-- +goose Down
ALTER TABLE saved_reports DROP CONSTRAINT IF EXISTS saved_reports_mode_check;
ALTER TABLE saved_reports ADD CONSTRAINT saved_reports_mode_check CHECK (mode IN ('builder', 'sql'));
