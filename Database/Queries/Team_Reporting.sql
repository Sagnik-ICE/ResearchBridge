-- Active team members grouped by project and role
SELECT project_id, project_role,
       COUNT(*) AS total_members
FROM project_members
WHERE member_status = 'active'
GROUP BY project_id, project_role
ORDER BY project_id, project_role;

-- Number of projects owned by each researcher
SELECT owner_id, COUNT(*) AS total_projects
FROM research_projects
GROUP BY owner_id;

-- Active team size for each research project
SELECT p.project_id, p.title,
       COUNT(m.user_id) AS total_members
FROM research_projects p
LEFT JOIN project_members m
ON p.project_id = m.project_id
AND m.member_status = 'active'
GROUP BY p.project_id, p.title;
