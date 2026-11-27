USE researchbridge;

SET @today_bd = DATE(UTC_TIMESTAMP() + INTERVAL 6 HOUR);

SELECT research_projects.title AS research,
       tasks.title AS task,
       users.full_name AS assigned_to,
       tasks.due_date,
       task_assignees.assignee_status
FROM task_assignees
INNER JOIN tasks
ON task_assignees.task_id = tasks.task_id
AND task_assignees.project_id = tasks.project_id
INNER JOIN research_projects
ON tasks.project_id = research_projects.project_id
INNER JOIN project_members
ON task_assignees.project_id = project_members.project_id
AND task_assignees.user_id = project_members.user_id
INNER JOIN users
ON task_assignees.user_id = users.user_id
WHERE research_projects.project_status = 'active'
AND project_members.member_status = 'active'
AND tasks.task_status NOT IN ('completed', 'cancelled')
AND task_assignees.assignee_status <> 'approved'
AND tasks.due_date < @today_bd
ORDER BY tasks.due_date, research_projects.title;

SELECT research_projects.title, users.full_name, project_members.project_role
FROM project_members
INNER JOIN research_projects
ON project_members.project_id = research_projects.project_id
INNER JOIN users
ON project_members.user_id = users.user_id
WHERE project_members.member_status = 'active'
AND research_projects.project_status = 'active'
AND NOT EXISTS (
    SELECT *
    FROM task_assignees
    INNER JOIN tasks
    ON task_assignees.task_id = tasks.task_id
    AND task_assignees.project_id = tasks.project_id
    WHERE task_assignees.project_id = project_members.project_id
    AND task_assignees.user_id = project_members.user_id
    AND task_assignees.assignee_status <> 'approved'
    AND tasks.task_status NOT IN ('completed', 'cancelled')
);

SELECT project_id, title, total_tasks, completed_tasks,
       CASE
           WHEN total_tasks = 0 THEN 0
           ELSE ROUND(100.0 * completed_tasks / total_tasks, 1)
       END AS completion_pct
FROM (
    SELECT project_id, title,
           (SELECT COUNT(*)
            FROM tasks
            WHERE tasks.project_id = research_projects.project_id
            AND task_status <> 'cancelled') AS total_tasks,
           (SELECT COUNT(*)
            FROM tasks
            WHERE tasks.project_id = research_projects.project_id
            AND task_status = 'completed') AS completed_tasks
    FROM research_projects
) AS project_progress;

SELECT COUNT(*) AS file_count,
       COALESCE(SUM(file_size), 0) AS total_bytes,
       AVG(file_size) AS average_bytes,
       MIN(file_size) AS smallest_file,
       MAX(file_size) AS largest_file
FROM project_files;

SELECT research_projects.title, users.full_name, team_join_requests.requested_at
FROM team_join_requests
INNER JOIN research_projects
ON team_join_requests.project_id = research_projects.project_id
INNER JOIN users
ON team_join_requests.user_id = users.user_id
WHERE team_join_requests.request_status = 'pending'
AND research_projects.project_status = 'active'
ORDER BY team_join_requests.requested_at;

-- These existing summaries include cancelled tasks in the total.
SELECT *
FROM v_project_summary;

SELECT *
FROM v_assigned_tasks;

SET @demo_project_id = (SELECT MIN(project_id)
                        FROM research_projects);

CALL GetResearchTaskSummary(@demo_project_id);

SHOW CREATE TRIGGER trg_approve_all_assignees;

SHOW INDEX FROM messages;

EXPLAIN SELECT message_id, created_at
FROM messages
WHERE project_id = @demo_project_id
ORDER BY message_id DESC
LIMIT 20;
