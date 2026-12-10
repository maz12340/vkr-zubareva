ALTER TABLE demo_workspaces ADD COLUMN seed_progress INTEGER NOT NULL DEFAULT 1 CHECK(seed_progress IN (0, 1));
