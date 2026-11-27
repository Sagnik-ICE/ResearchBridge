USE researchbridge;

SELECT project_id, title, research_area, project_status
FROM research_projects
ORDER BY title;

SELECT DISTINCT research_area
FROM research_projects
WHERE research_area IS NOT NULL;

SELECT project_id, title, research_area, project_status
FROM research_projects
WHERE project_status = 'active'
ORDER BY title;

SELECT project_id, title
FROM research_projects
WHERE title LIKE '%research%';

SELECT user_id, full_name, institution, department
FROM users
WHERE account_status = 'active'
ORDER BY full_name;

SELECT task_id, title, priority, due_date
FROM tasks
WHERE priority = 'high'
AND task_status IN ('open', 'in_progress')
ORDER BY due_date;

SELECT task_id, title, due_date
FROM tasks
WHERE due_date IS NULL;

SELECT file_id, original_name, file_size
FROM project_files
WHERE file_size BETWEEN 1024 AND 1048576
ORDER BY file_size DESC;

SELECT file_id, original_name, file_category
FROM project_files
WHERE file_category IN ('literature', 'manuscript');

SELECT meeting_id, title, scheduled_at
FROM meetings
WHERE meeting_status = 'scheduled'
ORDER BY scheduled_at;

SELECT notification_id, notification_text, created_at
FROM notifications
WHERE is_read = FALSE
ORDER BY created_at DESC;
