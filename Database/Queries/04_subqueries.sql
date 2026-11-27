USE researchbridge;

SELECT file_id, original_name, file_size
FROM project_files
WHERE file_size = (SELECT MAX(file_size)
                   FROM project_files);

SELECT file_id, original_name, file_size
FROM project_files
WHERE file_size > (SELECT AVG(file_size)
                   FROM project_files);

SELECT file_id, original_name, file_size
FROM project_files
WHERE file_size >= ALL (SELECT file_size
                        FROM project_files);

SELECT file_id, original_name, file_size
FROM project_files
WHERE file_size > ANY (SELECT file_size
                       FROM project_files);

SELECT user_id, full_name
FROM users
WHERE user_id IN (SELECT user_id
                  FROM project_members
                  WHERE project_role = 'supervisor'
                  AND member_status = 'active');

SELECT user_id, full_name
FROM users
WHERE user_id NOT IN (SELECT user_id
                      FROM project_members
                      WHERE member_status = 'active');

SELECT project_id, title
FROM research_projects
WHERE EXISTS (SELECT *
              FROM tasks
              WHERE tasks.project_id = research_projects.project_id
              AND tasks.task_status = 'completed');

SELECT project_id, title
FROM research_projects
WHERE NOT EXISTS (SELECT *
                  FROM tasks
                  WHERE tasks.project_id = research_projects.project_id
                  AND tasks.task_status <> 'cancelled');

SELECT file_id, project_id, original_name, file_size
FROM project_files AS current_file
WHERE file_size > (SELECT AVG(file_size)
                   FROM project_files AS same_project_file
                   WHERE same_project_file.project_id = current_file.project_id);

SELECT AVG(task_count) AS average_tasks_per_project
FROM (SELECT research_projects.project_id, COUNT(tasks.task_id) AS task_count
      FROM research_projects
      LEFT OUTER JOIN tasks
      ON research_projects.project_id = tasks.project_id
      AND tasks.task_status <> 'cancelled'
      GROUP BY research_projects.project_id) AS project_task_counts;

SELECT project_id, title
FROM research_projects
WHERE (SELECT COUNT(*)
       FROM tasks
       WHERE tasks.project_id = research_projects.project_id
       AND tasks.task_status <> 'cancelled')
    > (SELECT AVG(task_count)
       FROM (SELECT research_projects.project_id, COUNT(tasks.task_id) AS task_count
             FROM research_projects
             LEFT OUTER JOIN tasks
             ON research_projects.project_id = tasks.project_id
             AND tasks.task_status <> 'cancelled'
             GROUP BY research_projects.project_id) AS project_task_counts);
