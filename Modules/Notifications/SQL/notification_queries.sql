-- ResearchBridge Build 5.0 (R5): Notifications
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Notification inbox, unread counts, visibility and read state.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT project_id, COUNT(*) AS unread_count
-- FROM notifications
-- WHERE is_read = 0
-- GROUP BY project_id;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in project_members
-- Source: Modules/Notifications/Backend/announce.js:3
-- SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND user_id<>?;

-- Q002 | Read/check records in project_members
-- Source: Modules/Notifications/Backend/announce.js:4
-- SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND user_id=? AND user_id<>?;

-- Q003 | Create records in notifications
-- Source: Modules/Notifications/Backend/announce.js:5
-- INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?,?,?);

-- Q004 | Read/check records in notifications
-- Source: Modules/Notifications/Backend/notificationRoutes.js:23
-- Dynamic fragment ${visibleNotice}: Shared visibility predicate defined near the top of notificationRoutes.js; see that definition in the same source file.
-- SELECT n.notification_id,n.project_id,n.notification_text,n.is_read,n.created_at,p.title AS project_title
--     FROM notifications n LEFT JOIN research_projects p ON p.project_id=n.project_id
--     WHERE n.recipient_id=? AND ${visibleNotice}
--     ORDER BY n.created_at DESC,n.notification_id DESC LIMIT ? OFFSET ?;

-- Q005 | Read/check records in notifications
-- Source: Modules/Notifications/Backend/notificationRoutes.js:28
-- Dynamic fragment ${visibleNotice}: Shared visibility predicate defined near the top of notificationRoutes.js; see that definition in the same source file.
-- SELECT n.project_id, COUNT(*) AS total
--     FROM notifications n WHERE n.recipient_id=? AND n.is_read=0 AND ${visibleNotice}
--     GROUP BY n.project_id;

-- Q006 | Modify records in notifications
-- Source: Modules/Notifications/Backend/notificationRoutes.js:38
-- Dynamic fragment ${visibleNotice}: Shared visibility predicate defined near the top of notificationRoutes.js; see that definition in the same source file.
-- UPDATE notifications n SET n.is_read=1
--     WHERE n.recipient_id=? AND n.is_read=0 AND ${visibleNotice};

-- Q007 | Modify records in notifications
-- Source: Modules/Notifications/Backend/notificationRoutes.js:46
-- Dynamic fragment ${visibleNotice}: Shared visibility predicate defined near the top of notificationRoutes.js; see that definition in the same source file.
-- UPDATE notifications n SET n.is_read=1 WHERE n.notification_id=? AND n.recipient_id=? AND ${visibleNotice};

-- Q008 | Read/check records in notifications
-- Source: Modules/Notifications/Backend/notificationRoutes.js:52
-- Dynamic fragment ${visibleNotice}: Shared visibility predicate defined near the top of notificationRoutes.js; see that definition in the same source file.
-- SELECT n.notification_id FROM notifications n
--       WHERE n.notification_id=? AND n.recipient_id=? AND ${visibleNotice};
