UPDATE accounts
SET issued_by = (SELECT owner_id FROM demo_workspaces WHERE facilities_owner_id = accounts.issued_by)
WHERE role = 'employee' AND issued_by IN (SELECT facilities_owner_id FROM demo_workspaces);

UPDATE department_meetings
SET owner_id = (SELECT owner_id FROM demo_workspaces WHERE facilities_owner_id = department_meetings.owner_id)
WHERE owner_id IN (SELECT facilities_owner_id FROM demo_workspaces);

UPDATE OR IGNORE visit_slots
SET owner_id = (SELECT owner_id FROM demo_workspaces WHERE facilities_owner_id = visit_slots.owner_id)
WHERE owner_id IN (SELECT facilities_owner_id FROM demo_workspaces);

UPDATE accounts
SET password_hash = '!demo', session_version = session_version + 1
WHERE id IN (SELECT facilities_owner_id FROM demo_workspaces)
   OR (role = 'hr' AND issued_by IN (SELECT facilities_owner_id FROM demo_workspaces))
   OR (duty IN ('medical', 'military') AND issued_by IN (SELECT owner_id FROM demo_workspaces));
