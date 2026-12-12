-- Check active members without valid user accounts
SELECT COUNT(*) AS invalid_members
FROM project_members pm
LEFT JOIN users u ON pm.user_id = u.user_id
WHERE pm.member_status = 'active'
AND u.user_id IS NULL;

-- Check projects without active owner membership
SELECT COUNT(*) AS invalid_owners
FROM research_projects p
LEFT JOIN project_members pm
ON p.project_id = pm.project_id
AND p.owner_id = pm.user_id
AND pm.project_role = 'owner'
AND pm.member_status = 'active'
WHERE pm.user_id IS NULL;

-- Detect projects with multiple active owners
SELECT project_id, COUNT(*) AS owner_count
FROM project_members
WHERE project_role = 'owner'
AND member_status = 'active'
GROUP BY project_id
HAVING COUNT(*) > 1;
