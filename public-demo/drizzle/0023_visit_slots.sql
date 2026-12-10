CREATE TABLE IF NOT EXISTS visit_slots (
  id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id),
  starts_at INTEGER NOT NULL, location TEXT NOT NULL,
  employee_id TEXT REFERENCES accounts(id),
  state TEXT NOT NULL DEFAULT 'open', pass_status TEXT NOT NULL DEFAULT 'none',
  UNIQUE(owner_id, starts_at)
);
