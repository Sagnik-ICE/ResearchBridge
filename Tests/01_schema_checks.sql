USE researchbridge;
-- Read-only verification for MySQL Workbench.
SELECT 'tables' AS check_name, COUNT(*) AS actual, 18 AS expected
FROM information_schema.tables
WHERE table_schema = 'researchbridge' AND table_type = 'BASE TABLE';

SELECT 'views' AS check_name, COUNT(*) AS actual, 2 AS expected
FROM information_schema.views WHERE table_schema = 'researchbridge';

SELECT 'triggers' AS check_name, COUNT(*) AS actual, 1 AS expected
FROM information_schema.triggers WHERE trigger_schema = 'researchbridge';

SELECT 'stored_procedures' AS check_name, COUNT(*) AS actual, 1 AS expected
FROM information_schema.routines
WHERE routine_schema = 'researchbridge' AND routine_type = 'PROCEDURE';

SELECT table_name, constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'researchbridge'
ORDER BY table_name, constraint_type;

-- Each project should have exactly one active membership with owner role.
SELECT p.project_id, p.title,
    SUM(CASE WHEN m.project_role='owner' AND m.member_status='active' THEN 1 ELSE 0 END) AS owner_memberships
FROM research_projects p
LEFT JOIN project_members m ON p.project_id=m.project_id
GROUP BY p.project_id,p.title;

