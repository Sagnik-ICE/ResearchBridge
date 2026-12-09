-- ResearchBridge Build 5.0 (R5): Core access and security
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Shared membership checks, activity logging, session validation and database health checks.

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in research_projects
-- Source: Core/Middleware/shared.js:30
-- SELECT p.project_id, p.title, p.project_status, p.owner_id,
--            m.project_role, m.member_status
--     FROM research_projects p
--     JOIN project_members m ON m.project_id = p.project_id
--     WHERE p.project_id = ? AND m.user_id = ?;

-- Q002 | Create records in activity_logs
-- Source: Core/Middleware/shared.js:48
-- INSERT INTO activity_logs (project_id, actor_id, action_name, entity_type, entity_id) VALUES (?, ?, ?, ?, ?);

-- Q003 | Read/check records in research_projects
-- Source: Core/Middleware/shared.js:55
-- SELECT project_id, owner_id, title, project_status FROM research_projects WHERE project_id=? FOR UPDATE;

-- Q004 | Read/check records in project_members
-- Source: Core/Middleware/shared.js:57
-- SELECT project_role, member_status FROM project_members WHERE project_id=? AND user_id=? FOR UPDATE;

-- Q005 | Read/check records in users
-- Source: Core/Security/security.js:90
-- SELECT user_id, full_name, email, account_status, session_version, avatar_filename FROM users WHERE user_id = ?;

-- Q006 | Read/check records
-- Source: Core/Server/server.js:54
-- SELECT 1;

-- Q007 | Read/check records
-- Source: Core/Server/server.js:128
-- SELECT 1;
