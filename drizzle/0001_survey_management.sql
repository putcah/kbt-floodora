ALTER TABLE survey_responses ADD COLUMN nickname TEXT;
--> statement-breakpoint
ALTER TABLE survey_responses ADD COLUMN submitted_at INTEGER;
--> statement-breakpoint
ALTER TABLE survey_responses ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0 CHECK (excluded IN (0, 1));
