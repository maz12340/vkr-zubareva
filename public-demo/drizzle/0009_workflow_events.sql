CREATE TABLE IF NOT EXISTS workflow_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL REFERENCES accounts(id),
  position INTEGER NOT NULL,
  actor_id TEXT NOT NULL REFERENCES accounts(id),
  action TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  corrections TEXT NOT NULL DEFAULT '[]',
  occurred_at INTEGER NOT NULL
);
