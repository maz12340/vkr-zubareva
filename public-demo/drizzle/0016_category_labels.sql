CREATE TABLE IF NOT EXISTS category_labels (
  owner_id TEXT NOT NULL REFERENCES accounts(id),
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  PRIMARY KEY(owner_id, category)
);
