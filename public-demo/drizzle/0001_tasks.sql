CREATE TABLE IF NOT EXISTS onboarding_tasks (
    employee_id TEXT NOT NULL REFERENCES accounts(id),
    position INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL,
    resources TEXT NOT NULL,
    PRIMARY KEY (employee_id, position)
);
