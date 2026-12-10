CREATE TABLE IF NOT EXISTS department_meetings (
  id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id),
  department TEXT NOT NULL, title TEXT NOT NULL, agenda TEXT NOT NULL,
  starts_at INTEGER NOT NULL, meeting_url TEXT NOT NULL
);
