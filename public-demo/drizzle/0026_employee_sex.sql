ALTER TABLE accounts ADD COLUMN sex TEXT NOT NULL DEFAULT '' CHECK (sex IN ('', 'M', 'F'));
