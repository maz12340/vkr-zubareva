CREATE TABLE IF NOT EXISTS meeting_responses (
  meeting_id TEXT NOT NULL REFERENCES department_meetings(id), employee_id TEXT NOT NULL REFERENCES accounts(id),
  response TEXT NOT NULL, PRIMARY KEY (meeting_id, employee_id)
);
