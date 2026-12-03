-- Fresh installation only. Do not execute on an existing database.
CREATE OR REPLACE VIEW v_project_summary AS
SELECT
    p.project_id,
    p.title,
    p.project_status,
    (SELECT COUNT(*) FROM project_members m
     WHERE m.project_id = p.project_id AND m.member_status = 'active') AS member_count,
    (SELECT COUNT(*) FROM tasks t
     WHERE t.project_id = p.project_id) AS task_count,
    (SELECT COUNT(*) FROM tasks t
     WHERE t.project_id = p.project_id AND t.task_status = 'completed') AS completed_tasks
FROM research_projects p;

CREATE OR REPLACE VIEW v_assigned_tasks AS
SELECT
    p.title AS research_title,
    t.title AS task_title,
    COALESCE(u.full_name, 'Former researcher') AS assigned_to,
    t.due_date,
    a.assignee_status
FROM task_assignees a
INNER JOIN tasks t ON a.task_id = t.task_id
INNER JOIN research_projects p ON t.project_id = p.project_id
LEFT JOIN users u ON a.user_id = u.user_id;

DROP PROCEDURE IF EXISTS GetResearchTaskSummary;
DELIMITER $$
CREATE PROCEDURE GetResearchTaskSummary(IN selected_project_id BIGINT UNSIGNED)
BEGIN
    SELECT
        p.title,
        COUNT(t.task_id) AS total_tasks,
        SUM(CASE WHEN t.task_status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks
    FROM research_projects p
    LEFT JOIN tasks t ON p.project_id = t.project_id
    WHERE p.project_id = selected_project_id
    GROUP BY p.project_id, p.title;
END $$
DELIMITER ;

DROP TRIGGER IF EXISTS trg_approve_all_assignees;
DELIMITER $$
CREATE TRIGGER trg_approve_all_assignees
BEFORE UPDATE ON tasks
FOR EACH ROW
BEGIN
    IF NEW.task_status = 'completed'
       AND OLD.task_status <> 'completed'
       AND EXISTS (
           SELECT 1 FROM task_assignees a
           WHERE a.task_id = NEW.task_id
             AND a.assignee_status <> 'approved'
       ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Every assigned researcher must be approved first.';
    END IF;
END $$
DELIMITER ;
