CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    account_version INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
