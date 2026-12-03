-- ResearchBridge Build 5.0 (R5): Progress Tracking
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Milestones, progress reviews and calendar/overview queries. Historical APIs remain available; not every historical operation has a current standalone UI panel.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT project_id, milestone_status, COUNT(*) AS total
-- FROM milestones
-- GROUP BY project_id, milestone_status;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in milestones
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:18
-- SELECT m.milestone_id,m.project_id,m.title,m.due_date,m.milestone_status,m.sort_order,
--     COUNT(t.task_id) AS task_total,
--     SUM(CASE WHEN t.task_status='completed' THEN 1 ELSE 0 END) AS task_completed
--     FROM milestones m LEFT JOIN tasks t ON t.milestone_id=m.milestone_id AND t.project_id=m.project_id AND t.task_status<>'cancelled'
--     WHERE m.project_id=? GROUP BY m.milestone_id,m.project_id,m.title,m.due_date,m.milestone_status,m.sort_order
--     ORDER BY m.sort_order,m.due_date,m.milestone_id;

-- Q002 | Read/check records in progress_updates
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:24
-- SELECT u.update_id,u.project_id,u.author_id,u.accomplishments,u.blockers,u.next_steps,u.created_at,
--     u.review_status,u.feedback,u.reviewed_by,u.reviewed_at,
--     COALESCE(author.full_name, 'Former researcher') AS author_name, CASE WHEN u.reviewed_at IS NULL THEN NULL ELSE COALESCE(reviewer.full_name, 'Former researcher') END AS reviewer_name
--     FROM progress_updates u LEFT JOIN users author ON author.user_id=u.author_id
--     LEFT JOIN users reviewer ON reviewer.user_id=u.reviewed_by
--     WHERE u.project_id=? ORDER BY u.update_id DESC LIMIT 150;

-- Q003 | Read/check records in meetings
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:30
-- SELECT m.meeting_id,m.project_id,m.created_by,m.title,DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS scheduled_at,m.meeting_link,
--     m.minutes,m.decisions,m.meeting_status, COALESCE(u.full_name, 'Former researcher') AS created_by_name
--     FROM meetings m LEFT JOIN users u ON u.user_id=m.created_by
--     WHERE m.project_id=? ORDER BY (m.meeting_status='scheduled') DESC, m.scheduled_at DESC, m.meeting_id DESC LIMIT 120;

-- Q004 | Read/check records in meetings
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:39
-- SELECT m.project_id,p.title AS project_title,'meeting' AS kind,m.title,
--     DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS event_date,m.meeting_id AS record_id
--     FROM meetings m JOIN research_projects p ON p.project_id=m.project_id AND p.project_status='active'
--     JOIN project_members pm ON pm.project_id=m.project_id AND pm.user_id=? AND pm.member_status='active'
--     WHERE m.scheduled_at>=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 6 HOUR) AND m.meeting_status='scheduled'
--     ORDER BY m.scheduled_at ASC LIMIT 18;

-- Q005 | Create records in milestones
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:54
-- INSERT INTO milestones (project_id,title,due_date,sort_order) VALUES (?,?,?,?);

-- Q006 | Read/check records in milestones
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:66
-- SELECT milestone_id FROM milestones WHERE project_id=? AND milestone_id=? FOR UPDATE;

-- Q007 | Read/check records in tasks
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:69
-- SELECT COUNT(*) AS total FROM tasks WHERE project_id=? AND milestone_id=? AND task_status NOT IN ('completed','cancelled');

-- Q008 | Modify records in milestones
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:72
-- UPDATE milestones SET title=?,due_date=?,sort_order=?,milestone_status=? WHERE project_id=? AND milestone_id=?;

-- Q009 | Read/check records in milestones
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:82
-- SELECT milestone_id FROM milestones WHERE project_id=? AND milestone_id=? FOR UPDATE;

-- Q010 | Read/check records in tasks
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:84
-- SELECT COUNT(*) AS total FROM tasks WHERE project_id=? AND milestone_id=?;

-- Q011 | Remove records in milestones
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:86
-- DELETE FROM milestones WHERE project_id=? AND milestone_id=?;

-- Q012 | Create records in progress_updates
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:98
-- INSERT INTO progress_updates (project_id,author_id,accomplishments,blockers,next_steps) VALUES (?,?,?,?,?);

-- Q013 | Read/check records in project_members
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:100
-- SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND project_role IN ('owner','supervisor','lead') AND user_id<>?;

-- Q014 | Create records in notifications
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:101
-- INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?);

-- Q015 | Modify records in progress_updates
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:109
-- UPDATE progress_updates SET accomplishments=?,blockers=?,next_steps=? WHERE update_id=? AND project_id=? AND author_id=? AND review_status='pending';

-- Q016 | Remove records in progress_updates
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:117
-- DELETE FROM progress_updates WHERE update_id=? AND project_id=? AND author_id=? AND review_status='pending';

-- Q017 | Read/check records in progress_updates
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:127
-- SELECT author_id,review_status FROM progress_updates WHERE project_id=? AND update_id=? FOR UPDATE;

-- Q018 | Read/check records in project_members
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:130
-- SELECT COUNT(*) AS total FROM project_members WHERE project_id=? AND user_id<>? AND member_status='active' AND project_role IN ('owner','supervisor','lead');

-- Q019 | Modify records in progress_updates
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:133
-- UPDATE progress_updates SET review_status=?,feedback=?,reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND update_id=?;

-- Q020 | Read/check records in users
-- Source: Modules/Progress_Tracking/Backend/planningRoutes.js:134
-- SELECT user_id FROM users WHERE user_id=?;
