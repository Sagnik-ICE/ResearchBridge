-- ResearchBridge Build 5.0 (R5): Task Management
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Task CRUD, assignment, submission, review and completion safeguards.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT t.task_id, t.title, COUNT(a.user_id) AS assigned_researchers
-- FROM tasks t
-- LEFT JOIN task_assignees a ON t.task_id = a.task_id
-- GROUP BY t.task_id, t.title;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:10
-- SELECT t.task_id, t.project_id, t.title, DATE_FORMAT(t.due_date,'%Y-%m-%d') AS due_date, t.priority, t.category,
--            t.task_status, a.assignee_status, p.title AS project_title
--     FROM task_assignees a
--     JOIN tasks t ON a.task_id=t.task_id
--     JOIN research_projects p ON t.project_id=p.project_id
--     JOIN project_members m ON a.project_id=m.project_id AND a.user_id=m.user_id
--     WHERE a.user_id=? AND m.member_status='active' AND p.project_status='active'
--     ORDER BY (t.due_date IS NULL), t.due_date, t.task_id DESC;

-- Q002 | Read/check records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:25
-- SELECT t.task_id, t.project_id, t.title, t.details, t.priority, t.task_status,
--       DATE_FORMAT(t.due_date,'%Y-%m-%d') AS due_date, t.category, t.milestone_id, t.created_at, t.created_by, COALESCE(u.full_name, 'Former researcher') AS created_by_name
--     FROM tasks t LEFT JOIN users u ON t.created_by=u.user_id
--     WHERE t.project_id=? ORDER BY (t.due_date IS NULL), t.due_date, t.task_id DESC;

-- Q003 | Read/check records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:30
-- SELECT a.task_id, a.user_id, COALESCE(u.full_name, 'Former researcher') AS full_name, a.assignee_status, u.user_id IS NULL AS former_account
--     FROM task_assignees a LEFT JOIN users u ON a.user_id=u.user_id
--     WHERE a.project_id=?;

-- Q004 | Read/check records in milestones
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:40
-- SELECT milestone_id FROM milestones WHERE milestone_id=? AND project_id=? AND milestone_status<>'completed';

-- Q005 | Read/check records in project_members
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:50
-- Dynamic fragment ${markers}: A comma-separated list of question-mark placeholders built from validated unique assignee IDs.
-- SELECT user_id FROM project_members
--     WHERE project_id=? AND member_status='active' AND user_id IN (${markers});

-- Q006 | Create records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:78
-- INSERT INTO tasks
--       (project_id, created_by, title, details, priority, due_date, milestone_id, category)
--       VALUES (?, ?, ?, ?, ?, ?, ?, ?);

-- Q007 | Create records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:82
-- INSERT INTO task_assignees (project_id, task_id, user_id) VALUES (?, ?, ?);

-- Q008 | Create records in notifications
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:87
-- INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?);

-- Q009 | Read/check records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:118
-- SELECT task_id, milestone_id, category, DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date FROM tasks WHERE task_id=? AND project_id=? FOR UPDATE;

-- Q010 | Read/check records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:120
-- SELECT a.user_id, u.user_id IS NULL AS former_account
--       FROM task_assignees a LEFT JOIN users u ON u.user_id=a.user_id WHERE a.task_id=?;

-- Q011 | Read/check records in task_submissions
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:134
-- SELECT COUNT(*) AS total FROM task_submissions WHERE task_id=? AND submitted_by=?;

-- Q012 | Remove records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:136
-- DELETE FROM task_assignees WHERE task_id=? AND user_id=?;

-- Q013 | Create records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:141
-- INSERT INTO task_assignees (project_id, task_id, user_id) VALUES (?, ?, ?);

-- Q014 | Create records in notifications
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:143
-- INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?);

-- Q015 | Modify records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:150
-- UPDATE tasks SET title=?, details=?, priority=?, due_date=?, milestone_id=?, category=? WHERE task_id=?;

-- Q016 | Modify records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:153
-- UPDATE tasks SET task_status=CASE
--       WHEN task_status='cancelled' THEN 'cancelled'
--       WHEN NOT EXISTS (SELECT 1 FROM task_assignees WHERE task_id=? AND assignee_status<>'approved') THEN 'completed'
--       WHEN EXISTS (SELECT 1 FROM task_assignees WHERE task_id=? AND assignee_status<>'todo') THEN 'in_progress'
--       ELSE 'open' END WHERE task_id=?;

-- Q017 | Remove records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:173
-- DELETE FROM tasks WHERE task_id=? AND project_id=?;

-- Q018 | Read/check records in task_submissions
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:185
-- SELECT s.submission_id, s.task_id, s.submitted_by, s.submission_text,
--       s.submission_status, s.feedback, s.reviewed_by, s.reviewed_at, s.created_at,
--       COALESCE(u.full_name, 'Former researcher') AS submitted_by_name
--     FROM task_submissions s LEFT JOIN users u ON s.submitted_by=u.user_id
--     JOIN tasks t ON s.task_id=t.task_id
--     WHERE s.task_id=? AND t.project_id=?
--     ORDER BY s.submission_id DESC;

-- Q019 | Read/check records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:207
-- SELECT task_id FROM tasks WHERE task_id=? AND project_id=? FOR UPDATE;

-- Q020 | Read/check records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:209
-- SELECT a.assignee_status,t.task_status FROM task_assignees a
--       JOIN tasks t ON a.task_id=t.task_id
--       WHERE a.task_id=? AND t.project_id=? AND a.user_id=? FOR UPDATE;

-- Q021 | Create records in task_submissions
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:218
-- INSERT INTO task_submissions (task_id, submitted_by, submission_text) VALUES (?, ?, ?);

-- Q022 | Modify records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:220
-- UPDATE task_assignees SET assignee_status='submitted' WHERE task_id=? AND user_id=?;

-- Q023 | Modify records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:221
-- UPDATE tasks SET task_status='in_progress' WHERE task_id=?;

-- Q024 | Read/check records in project_members
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:222
-- SELECT user_id FROM project_members
--       WHERE project_id=? AND member_status='active'
--       AND project_role IN ('owner','supervisor','lead') AND user_id<>?;

-- Q025 | Create records in notifications
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:229
-- INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?);

-- Q026 | Read/check records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:252
-- SELECT task_id FROM tasks WHERE task_id=? AND project_id=? FOR UPDATE;

-- Q027 | Read/check records in task_submissions
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:254
-- SELECT s.submitted_by,s.submission_status,t.task_status
--       FROM task_submissions s JOIN tasks t ON s.task_id=t.task_id
--       WHERE s.submission_id=? AND s.task_id=? AND t.project_id=? FOR UPDATE;

-- Q028 | Read/check records in project_members
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:260
-- SELECT COUNT(*) AS total FROM project_members
--         WHERE project_id=? AND user_id<>? AND member_status='active'
--           AND project_role IN ('owner','supervisor','lead');

-- Q029 | Modify records in task_submissions
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:268
-- UPDATE task_submissions SET submission_status=?,feedback=?,reviewed_by=?,reviewed_at=NOW() WHERE submission_id=?;

-- Q030 | Modify records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:270
-- UPDATE task_assignees SET assignee_status=? WHERE task_id=? AND user_id=?;

-- Q031 | Read/check records in task_assignees
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:272
-- SELECT COUNT(*) AS total FROM task_assignees WHERE task_id=? AND assignee_status<>'approved';

-- Q032 | Modify records in tasks
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:273
-- UPDATE tasks SET task_status=? WHERE task_id=?;

-- Q033 | Read/check records in users
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:275
-- SELECT user_id FROM users WHERE user_id=?;

-- Q034 | Create records in notifications
-- Source: Modules/Task_Management/Backend/tasksRoutes.js:276
-- INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?);
