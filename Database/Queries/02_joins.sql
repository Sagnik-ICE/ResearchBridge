USE researchbridge;

SELECT research_projects.title, users.full_name
FROM research_projects, users
WHERE research_projects.owner_id = users.user_id;

SELECT research_projects.title, users.full_name, project_members.project_role
FROM research_projects, project_members, users
WHERE research_projects.project_id = project_members.project_id
AND project_members.user_id = users.user_id
AND project_members.member_status = 'active'
ORDER BY research_projects.title, users.full_name;

SELECT research_projects.title, users.full_name, project_members.project_role
FROM research_projects
INNER JOIN project_members
ON research_projects.project_id = project_members.project_id
INNER JOIN users
ON project_members.user_id = users.user_id
WHERE project_members.member_status = 'active'
ORDER BY research_projects.title, users.full_name;

SELECT research_projects.title, tasks.title AS task_title
FROM research_projects
LEFT OUTER JOIN tasks
ON research_projects.project_id = tasks.project_id
AND tasks.task_status <> 'cancelled';

SELECT research_projects.title
FROM research_projects
LEFT OUTER JOIN tasks
ON research_projects.project_id = tasks.project_id
AND tasks.task_status <> 'cancelled'
WHERE tasks.task_id IS NULL;

SELECT users.full_name, research_projects.title, project_members.project_role
FROM project_members
RIGHT OUTER JOIN users
ON project_members.user_id = users.user_id
AND project_members.member_status = 'active'
LEFT OUTER JOIN research_projects
ON project_members.project_id = research_projects.project_id
ORDER BY users.full_name, research_projects.title;

SELECT users.user_id, users.full_name
FROM project_members
RIGHT OUTER JOIN users
ON project_members.user_id = users.user_id
AND project_members.member_status = 'active'
WHERE project_members.user_id IS NULL;

SELECT users.full_name, tasks.title AS task_title, task_assignees.assignee_status
FROM users
INNER JOIN task_assignees
ON users.user_id = task_assignees.user_id
INNER JOIN tasks
ON task_assignees.task_id = tasks.task_id
AND task_assignees.project_id = tasks.project_id;

SELECT user_id
FROM project_members
WHERE member_status = 'active' AND project_role = 'owner'
UNION
SELECT user_id
FROM project_members
WHERE member_status = 'active' AND project_role = 'supervisor';
