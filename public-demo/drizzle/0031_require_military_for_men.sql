UPDATE onboarding_tasks
SET status = 'waiting', revision = revision + 1
WHERE position IN (11, 12) AND status = 'ready'
  AND employee_id IN (
    SELECT t.employee_id FROM onboarding_tasks t JOIN accounts a ON a.id = t.employee_id
    WHERE t.position = 2 AND t.status = 'skipped' AND a.sex = 'M'
  );

UPDATE onboarding_tasks
SET status = CASE WHEN EXISTS (
  SELECT 1 FROM onboarding_tasks package
  WHERE package.employee_id = onboarding_tasks.employee_id
    AND package.position = 1 AND package.status = 'done'
) THEN 'ready' ELSE 'waiting' END,
revision = revision + 1
WHERE position = 2 AND status = 'skipped'
  AND employee_id IN (SELECT id FROM accounts WHERE sex = 'M');
