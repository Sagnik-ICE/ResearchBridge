-- Build 4.2: READ ONLY. Run on the existing researchbridge database.
USE researchbridge;
-- 1. Base tables and installed SQL objects (counts, not data changes).
SELECT COUNT(*) AS total_tables FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';
SELECT COUNT(*) AS total_foreign_keys FROM information_schema.REFERENTIAL_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA=DATABASE();
SELECT TABLE_NAME AS view_name FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE();
SELECT ROUTINE_NAME, ROUTINE_TYPE FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE();
SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA=DATABASE();
-- 2. Physical schema and relationship inventory (composite keys stay grouped).
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
ORDER BY TABLE_NAME, ORDINAL_POSITION;
SELECT k.TABLE_NAME AS child_table, k.CONSTRAINT_NAME,
 GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ', ') AS child_columns,
 k.REFERENCED_TABLE_NAME AS parent_table,
 GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ', ') AS parent_columns,
 r.DELETE_RULE, r.UPDATE_RULE
FROM information_schema.KEY_COLUMN_USAGE k
JOIN information_schema.REFERENTIAL_CONSTRAINTS r
 ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL
GROUP BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE,r.UPDATE_RULE
ORDER BY child_table,k.CONSTRAINT_NAME;
-- 3. Existing indexes, including indexes created automatically for foreign keys.
SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE,
 GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ', ') AS indexed_columns
FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE ORDER BY TABLE_NAME,INDEX_NAME;
-- 4. Historical dependency counts. No row contents are disclosed.
SELECT (SELECT COUNT(*) FROM milestones) AS historical_milestones,
 (SELECT COUNT(*) FROM tasks WHERE milestone_id IS NOT NULL) AS tasks_linked_to_milestones,
 (SELECT COUNT(*) FROM progress_updates) AS historical_progress_updates,
 (SELECT COUNT(*) FROM paper_references) AS historical_paper_references,
 (SELECT COUNT(*) FROM meetings WHERE minutes IS NOT NULL OR decisions IS NOT NULL) AS meetings_with_legacy_notes;
-- 5. Inspect existing access plans with a real project/user ID (if available).
SET @project_id = (SELECT MIN(project_id) FROM research_projects);
SET @user_id = (SELECT MIN(user_id) FROM users);
EXPLAIN SELECT task_id, title, task_status, due_date FROM tasks
WHERE project_id=@project_id ORDER BY (due_date IS NULL), due_date, task_id DESC;
EXPLAIN SELECT meeting_id, title, scheduled_at FROM meetings
WHERE project_id=@project_id ORDER BY scheduled_at, meeting_id;
EXPLAIN SELECT notification_id, created_at, is_read FROM notifications
WHERE recipient_id=@user_id ORDER BY created_at DESC, notification_id DESC LIMIT 40;
EXPLAIN SELECT user_id, requested_at FROM team_join_requests
WHERE project_id=@project_id AND request_status='pending' ORDER BY requested_at;
-- End: no CREATE, ALTER, INSERT, UPDATE, DELETE or DROP statements run.
