-- ResearchBridge Build 5.0 (R5): Discussion
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Messages, mentions, edit/delete and notification creation.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT project_id, COUNT(*) AS message_count
-- FROM messages
-- WHERE deleted_at IS NULL
-- GROUP BY project_id;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in project_members
-- Source: Modules/Discussion/Backend/messagesRoutes.js:9
-- SELECT u.user_id,u.full_name FROM project_members m JOIN users u ON u.user_id=m.user_id WHERE m.project_id=? AND m.member_status='active' AND u.account_status='active';

-- Q002 | Read/check records in messages
-- Source: Modules/Discussion/Backend/messagesRoutes.js:24
-- SELECT m.message_id,m.project_id,m.sender_id,m.message_text,m.created_at,m.edited_at,m.deleted_at,
--         COALESCE(u.full_name, 'Former researcher') AS sender_name
--       FROM messages m LEFT JOIN users u ON m.sender_id=u.user_id
--       WHERE m.project_id=? ORDER BY m.message_id DESC LIMIT 100;

-- Q003 | Create records in messages
-- Source: Modules/Discussion/Backend/messagesRoutes.js:38
-- INSERT INTO messages (project_id,sender_id,message_text) VALUES (?,?,?);

-- Q004 | Create records in notifications
-- Source: Modules/Discussion/Backend/messagesRoutes.js:41
-- INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?);

-- Q005 | Modify records in messages
-- Source: Modules/Discussion/Backend/messagesRoutes.js:55
-- UPDATE messages SET message_text=?,edited_at=NOW()
--     WHERE message_id=? AND project_id=? AND sender_id=? AND deleted_at IS NULL;

-- Q006 | Modify records in messages
-- Source: Modules/Discussion/Backend/messagesRoutes.js:68
-- UPDATE messages SET message_text='[Message deleted]',deleted_at=NOW()
--     WHERE message_id=? AND project_id=? AND sender_id=? AND deleted_at IS NULL;
