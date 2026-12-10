CREATE TABLE IF NOT EXISTS demo_workspaces (
  owner_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id),
  token_hash TEXT NOT NULL UNIQUE,
  example_id TEXT NOT NULL REFERENCES accounts(id),
  second_id TEXT NOT NULL REFERENCES accounts(id),
  expires_at INTEGER NOT NULL
);
