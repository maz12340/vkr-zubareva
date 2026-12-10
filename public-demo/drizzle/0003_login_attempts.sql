CREATE TABLE IF NOT EXISTS login_attempts (
    address_hash TEXT PRIMARY KEY NOT NULL,
    time_slot INTEGER NOT NULL,
    attempts INTEGER NOT NULL
);
