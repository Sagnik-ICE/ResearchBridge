-- ResearchBridge Build 5.0 (R5): Profile
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Profile details, avatar, password changes, portfolio and permanent account deletion. The deletion transaction must retain shared historical records.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT u.user_id, u.full_name, COUNT(p.item_id) AS portfolio_items
-- FROM users u
-- LEFT JOIN profile_items p ON u.user_id = p.user_id
-- WHERE u.account_status = 'active'
-- GROUP BY u.user_id, u.full_name;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in information_schema.KEY_COLUMN_USAGE
-- Source: Modules/Profile/Backend/accountDeletion.js:11
-- SELECT k.TABLE_NAME AS table_name,k.COLUMN_NAME AS column_name,k.CONSTRAINT_NAME AS constraint_name,r.DELETE_RULE AS delete_rule
--     FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
--     ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
--     WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME='users' AND k.REFERENCED_COLUMN_NAME='user_id';

-- Q002 | Remove records in profile_items
-- Source: Modules/Profile/Backend/accountDeletion.js:25
-- DELETE FROM profile_items WHERE user_id=?;

-- Q003 | Remove records in notifications
-- Source: Modules/Profile/Backend/accountDeletion.js:26
-- DELETE FROM notifications WHERE recipient_id=?;

-- Q004 | Remove records in team_join_requests
-- Source: Modules/Profile/Backend/accountDeletion.js:27
-- DELETE FROM team_join_requests WHERE user_id=?;

-- Q005 | Remove records in project_invitations
-- Source: Modules/Profile/Backend/accountDeletion.js:28
-- DELETE FROM project_invitations WHERE invited_user_id=? OR invited_by=?;

-- Q006 | Modify records in project_members
-- Source: Modules/Profile/Backend/accountDeletion.js:29
-- UPDATE project_members SET member_status='removed' WHERE user_id=? AND member_status='active';

-- Q007 | Remove records in project_members
-- Source: Modules/Profile/Backend/accountDeletion.js:33
-- Dynamic fragment ${unused}: Built from the seven historical membership references in accountDeletion.js. Each NOT EXISTS must hold before membership deletion.
-- DELETE m FROM project_members m WHERE m.user_id=? AND ${unused};

-- Q008 | Read/check records in project_members
-- Source: Modules/Profile/Backend/accountDeletion.js:34
-- SELECT EXISTS(SELECT 1 FROM project_members WHERE user_id=?) OR EXISTS(SELECT 1 FROM activity_logs WHERE actor_id=?) OR EXISTS(SELECT 1 FROM task_submissions WHERE reviewed_by=?) OR EXISTS(SELECT 1 FROM progress_updates WHERE reviewed_by=?) OR EXISTS(SELECT 1 FROM team_join_requests WHERE reviewed_by=?) AS retained;

-- Q009 | Remove records in users
-- Source: Modules/Profile/Backend/accountDeletion.js:35
-- DELETE FROM users WHERE user_id=?;

-- Q010 | Read/check records in users
-- Source: Modules/Profile/Backend/accountDeletionRoute.js:23
-- SELECT password_hash, session_version, avatar_filename, account_status
--       FROM users WHERE user_id=? FOR UPDATE;

-- Q011 | Read/check records in research_projects
-- Source: Modules/Profile/Backend/accountDeletionRoute.js:32
-- SELECT COUNT(*) AS total FROM research_projects WHERE owner_id=?;

-- Q012 | Read/check records in task_assignees
-- Source: Modules/Profile/Backend/accountDeletionRoute.js:36
-- SELECT COUNT(*) AS total FROM task_assignees a
--       JOIN tasks t ON t.task_id=a.task_id WHERE a.user_id=? AND a.assignee_status<>'approved'
--       AND t.task_status NOT IN ('completed','cancelled');

-- Q013 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:44
-- SELECT user_id, full_name, email, avatar_filename,
--     institution, department, academic_title, research_interests, phone, bio, created_at
--     FROM users WHERE user_id = ? AND account_status = 'active';

-- Q014 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:65
-- SELECT email, password_hash, session_version FROM users WHERE user_id=?;

-- Q015 | Modify records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:79
-- UPDATE users SET full_name=?, email=?, institution=?, department=?,
--       academic_title=?, research_interests=?, phone=?, bio=?,
--       session_version = session_version + ? WHERE user_id=? AND session_version=?;

-- Q016 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:92
-- SELECT user_id, full_name, email, avatar_filename,
--     institution, department, academic_title, research_interests, phone, bio, created_at
--     FROM users WHERE user_id=?;

-- Q017 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:107
-- SELECT password_hash,session_version FROM users WHERE user_id=?;

-- Q018 | Modify records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:116
-- UPDATE users SET password_hash=?, session_version=session_version+1
--     WHERE user_id=? AND password_hash=? AND session_version=?;

-- Q019 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:125
-- SELECT avatar_filename FROM users WHERE user_id=?;

-- Q020 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:134
-- SELECT avatar_filename FROM users WHERE user_id=? FOR UPDATE;

-- Q021 | Modify records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:136
-- UPDATE users SET avatar_filename=? WHERE user_id=?;

-- Q022 | Read/check records in profile_items
-- Source: Modules/Profile/Backend/profileRoutes.js:177
-- SELECT item_id,item_type,title,description,visit_url FROM profile_items WHERE user_id=? ORDER BY item_type,item_id DESC;

-- Q023 | Create records in profile_items
-- Source: Modules/Profile/Backend/profileRoutes.js:179
-- INSERT INTO profile_items (user_id,item_type,title,description,visit_url) VALUES (?,?,?,?,?);

-- Q024 | Modify records in profile_items
-- Source: Modules/Profile/Backend/profileRoutes.js:180
-- UPDATE profile_items SET item_type=?,title=?,description=?,visit_url=? WHERE item_id=? AND user_id=?;

-- Q025 | Remove records in profile_items
-- Source: Modules/Profile/Backend/profileRoutes.js:181
-- DELETE FROM profile_items WHERE item_id=? AND user_id=?;

-- Q026 | Read/check records in users
-- Source: Modules/Profile/Backend/profileRoutes.js:182
-- SELECT u.user_id,u.full_name,u.institution,u.department,u.academic_title,u.research_interests,u.bio,u.avatar_filename FROM users u JOIN project_members m ON m.user_id=u.user_id JOIN project_members viewer ON viewer.project_id=m.project_id WHERE m.project_id=? AND m.user_id=? AND viewer.user_id=? AND m.member_status='active' AND viewer.member_status='active' AND u.account_status='active';
