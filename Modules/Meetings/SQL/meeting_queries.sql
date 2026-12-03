-- ResearchBridge Build 5.0 (R5): Meetings
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Schedule, edit and remove meetings; shared notification helpers announce changes.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT meeting_id, title, scheduled_at, meeting_status
-- FROM meetings
-- WHERE meeting_status = 'scheduled'
-- ORDER BY scheduled_at;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in meetings
-- Source: Modules/Meetings/Backend/meetingRoutes.js:26
-- SELECT m.meeting_id,m.project_id,m.created_by,m.title,
--     DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS scheduled_at, m.meeting_link,
--     m.meeting_location,m.agenda,m.meeting_status,COALESCE(u.full_name, 'Former researcher') AS created_by_name
--     FROM meetings m LEFT JOIN users u ON u.user_id=m.created_by
--     WHERE m.project_id=? ORDER BY m.scheduled_at ASC,m.meeting_id ASC;

-- Q002 | Create records in meetings
-- Source: Modules/Meetings/Backend/meetingRoutes.js:44
-- INSERT INTO meetings (project_id,created_by,title,scheduled_at,meeting_link,meeting_location,agenda) VALUES (?,?,?,?,?,?,?);

-- Q003 | Read/check records in meetings
-- Source: Modules/Meetings/Backend/meetingRoutes.js:57
-- SELECT title,DATE_FORMAT(scheduled_at,'%Y-%m-%d %H:%i:%s') AS scheduled_at,meeting_status,meeting_link,meeting_location,agenda FROM meetings WHERE project_id=? AND meeting_id=? FOR UPDATE;

-- Q004 | Modify records in meetings
-- Source: Modules/Meetings/Backend/meetingRoutes.js:59
-- UPDATE meetings SET title=?,scheduled_at=?,meeting_link=?,meeting_location=?,agenda=?,meeting_status=? WHERE project_id=? AND meeting_id=?;

-- Q005 | Read/check records in meetings
-- Source: Modules/Meetings/Backend/meetingRoutes.js:73
-- SELECT title,minutes,decisions FROM meetings WHERE project_id=? AND meeting_id=? FOR UPDATE;

-- Q006 | Remove records in meetings
-- Source: Modules/Meetings/Backend/meetingRoutes.js:77
-- DELETE FROM meetings WHERE project_id=? AND meeting_id=?;
