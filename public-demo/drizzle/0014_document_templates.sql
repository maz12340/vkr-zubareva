CREATE TABLE IF NOT EXISTS document_templates (
  owner_id TEXT NOT NULL REFERENCES accounts(id),
  category TEXT NOT NULL,
  spec TEXT NOT NULL,
  PRIMARY KEY(owner_id, category)
);
