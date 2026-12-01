CREATE TABLE survey_responses (
  visitor_id TEXT PRIMARY KEY NOT NULL,
  answer TEXT NOT NULL CHECK (answer IN ('iya', 'tidak'))
);
