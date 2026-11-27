USE researchbridge;

SELECT COUNT(*) AS total_users
FROM users;

SELECT COUNT(*) AS active_projects
FROM research_projects
WHERE project_status = 'active';

SELECT COUNT(*) AS completed_tasks
FROM tasks
WHERE task_status = 'completed';

SELECT COUNT(*) AS file_count,
       SUM(file_size) AS total_bytes,
       AVG(file_size) AS average_bytes,
       MIN(file_size) AS smallest_file,
       MAX(file_size) AS largest_file
FROM project_files;

SELECT COUNT(DISTINCT file_category) AS used_categories
FROM project_files;

SELECT task_status, COUNT(*) AS total_tasks
FROM tasks
GROUP BY task_status;

SELECT research_projects.project_id, research_projects.title,
       COUNT(project_members.user_id) AS team_size
FROM research_projects
LEFT OUTER JOIN project_members
ON research_projects.project_id = project_members.project_id
AND project_members.member_status = 'active'
GROUP BY research_projects.project_id, research_projects.title;

SELECT research_projects.project_id, research_projects.title,
       COUNT(*) AS team_size
FROM research_projects
INNER JOIN project_members
ON research_projects.project_id = project_members.project_id
WHERE project_members.member_status = 'active'
GROUP BY research_projects.project_id, research_projects.title
HAVING COUNT(*) >= 2;

SELECT research_projects.project_id, research_projects.title,
       COUNT(tasks.task_id) AS total_tasks
FROM research_projects
LEFT OUTER JOIN tasks
ON research_projects.project_id = tasks.project_id
AND tasks.task_status <> 'cancelled'
GROUP BY research_projects.project_id, research_projects.title;

SELECT research_projects.title, project_files.file_category,
       COUNT(*) AS files,
       ROUND(SUM(project_files.file_size) / 1048576, 2) AS used_mib
FROM research_projects
INNER JOIN project_files
ON research_projects.project_id = project_files.project_id
GROUP BY research_projects.project_id, research_projects.title, project_files.file_category
ORDER BY research_projects.title, project_files.file_category;
