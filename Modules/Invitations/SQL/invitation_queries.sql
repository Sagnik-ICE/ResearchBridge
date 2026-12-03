-- ResearchBridge Build 5.0 (R5): Invitations
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Send, list, accept and decline invitations. Pending invitations grant no membership; the recipient must accept. The legacy route is a guard, not a direct-add query.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT i.invitation_id, p.title, i.invited_role, i.invitation_status
-- FROM project_invitations i
-- INNER JOIN research_projects p ON i.project_id = p.project_id
-- WHERE i.invitation_status = 'pending'
-- ORDER BY i.created_at DESC;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in project_invitations
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:7
-- SELECT i.invitation_id, i.project_id, p.title AS project_title,
--            i.invited_role, i.created_at, u.full_name AS invited_by
--     FROM project_invitations i
--     JOIN research_projects p ON i.project_id=p.project_id
--     JOIN users u ON i.invited_by=u.user_id
--     WHERE i.invited_user_id=? AND i.invitation_status='pending' AND p.project_status='active'
--     ORDER BY i.created_at DESC;

-- Q002 | Read/check records in project_invitations
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:24
-- SELECT project_id,invited_by FROM project_invitations WHERE invitation_id=? AND invited_user_id=?;

-- Q003 | Read/check records in project_invitations
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:27
-- SELECT i.*, p.project_status
--         FROM project_invitations i JOIN research_projects p ON i.project_id=p.project_id
--         WHERE i.invitation_id=? FOR UPDATE;

-- Q004 | Read/check records in users
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:39
-- SELECT user_id FROM users WHERE user_id=? AND account_status='active';

-- Q005 | Create records in project_members
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:41
-- INSERT INTO project_members (project_id, user_id, project_role)
--         VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE project_role=IF(member_status='active',project_role,VALUES(project_role)), joined_at=IF(member_status='active',joined_at,NOW()), member_status='active';

-- Q006 | Modify records in team_join_requests
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:44
-- UPDATE team_join_requests SET request_status='approved',reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND user_id=? AND request_status='pending';

-- Q007 | Modify records in notifications
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:46
-- UPDATE notifications SET is_read=1 WHERE recipient_id=? AND project_id=? AND notification_text='You received a research invitation.';

-- Q008 | Modify records in project_invitations
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:47
-- UPDATE project_invitations SET invitation_status=?, responded_at=NOW() WHERE invitation_id=?;

-- Q009 | Create records in notifications
-- Source: Modules/Invitations/Backend/invitationsRoutes.js:49
-- INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?);

-- Q010 | Read/check records in users
-- Source: Modules/Invitations/Backend/sendInvitationRoutes.js:13
-- SELECT user_id FROM users WHERE email=? AND account_status='active';

-- Q011 | Read/check records in project_members
-- Source: Modules/Invitations/Backend/sendInvitationRoutes.js:15
-- SELECT member_status FROM project_members WHERE project_id=? AND user_id=? FOR UPDATE;

-- Q012 | Read/check records in project_invitations
-- Source: Modules/Invitations/Backend/sendInvitationRoutes.js:17
-- SELECT invitation_id,invitation_status FROM project_invitations WHERE project_id=? AND invited_user_id=? FOR UPDATE;

-- Q013 | Create records in project_invitations
-- Source: Modules/Invitations/Backend/sendInvitationRoutes.js:19
-- INSERT INTO project_invitations (project_id,invited_user_id,invited_by,invited_role) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE invited_by=VALUES(invited_by),invited_role=VALUES(invited_role),invitation_status='pending',created_at=NOW(),responded_at=NULL;

-- Q014 | Read/check records in project_invitations
-- Source: Modules/Invitations/Backend/sendInvitationRoutes.js:20
-- SELECT invitation_id FROM project_invitations WHERE project_id=? AND invited_user_id=?;

-- Q015 | Create records in notifications
-- Source: Modules/Invitations/Backend/sendInvitationRoutes.js:21
-- INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?);
