-- ResearchBridge Build 5.0 (R5): Research Projects
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Create, read, edit, archive, restore and delete research projects. The deletion transaction removes children in dependency order.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT project_id, title, research_area, project_status
-- FROM research_projects
-- WHERE project_status = 'active'
-- ORDER BY title;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in project_members
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:19
-- SELECT p.project_id, p.title, p.research_area, p.summary,
--            p.project_status, p.created_at, m.project_role,
--            (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id=p.project_id AND pm.member_status='active') AS member_count,
--            (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.project_id) AS task_count
--     FROM research_projects p
--     INNER JOIN project_members m ON p.project_id=m.project_id
--     WHERE m.user_id=? AND m.member_status='active'
--     ORDER BY p.updated_at DESC, p.project_id DESC;

-- Q002 | Create records in research_projects
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:39
-- INSERT INTO research_projects (owner_id, title, research_area, summary) VALUES (?, ?, ?, ?);

-- Q003 | Create records in project_members
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:41
-- INSERT INTO project_members (project_id, user_id, project_role) VALUES (?, ?, 'owner');

-- Q004 | Read/check records in research_projects
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:52
-- SELECT project_id, owner_id, title, research_area, summary, project_status, created_at, updated_at
--                                 FROM research_projects WHERE project_id = ?;

-- Q005 | Modify records in research_projects
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:65
-- UPDATE research_projects SET title=?, research_area=?, summary=? WHERE project_id=?;

-- Q006 | Modify records in research_projects
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:77
-- UPDATE research_projects SET project_status=? WHERE project_id=?;

-- Q007 | Read/check records in research_projects
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:85
-- SELECT title FROM research_projects WHERE project_id=?;

-- Q008 | Read/check records in project_files
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:92
-- SELECT COUNT(*) AS total FROM project_files WHERE project_id=?;

-- Q009 | Remove records in task_submissions
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:97
-- DELETE FROM task_submissions WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id=?);

-- Q010 | Remove records in task_assignees
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:99
-- DELETE FROM task_assignees WHERE project_id=?;

-- Q011 | Remove records
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:101
-- Dynamic fragment ${table}: Table name comes from a fixed internal list in projectRoutes.js. The loop runs inside the project deletion transaction.
-- DELETE FROM ${table} WHERE project_id=?;

-- Q012 | Remove records
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:105
-- Dynamic fragment ${table}: Table name comes from a fixed internal list in projectRoutes.js. The loop runs inside the project deletion transaction.
-- DELETE FROM ${table} WHERE project_id=?;

-- Q013 | Remove records in research_projects
-- Source: Modules/Research_Projects/Backend/projectRoutes.js:107
-- DELETE FROM research_projects WHERE project_id=?;
