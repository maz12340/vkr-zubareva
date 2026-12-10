CREATE TABLE IF NOT EXISTS directory (
  owner_id TEXT NOT NULL REFERENCES accounts(id),
  position INTEGER NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  hours TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(owner_id, position)
);
