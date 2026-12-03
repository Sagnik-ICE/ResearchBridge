-- ResearchBridge Build 5.0 (R5): Team Management
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Team membership, role changes, ownership transfer, leave/remove, join codes and join requests. Password hashing and role checks remain in JavaScript.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT m.project_id, u.full_name, m.project_role
-- FROM project_members m
-- INNER JOIN users u ON m.user_id = u.user_id
-- WHERE m.member_status = 'active'
-- ORDER BY m.project_id, u.full_name;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in project_members
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:10
-- SELECT m.user_id, u.full_name, u.email, u.avatar_filename IS NOT NULL AS has_avatar, SHA2(u.avatar_filename,256) AS avatar_revision, m.project_role, m.member_status, m.joined_at
--     FROM project_members m JOIN users u ON m.user_id=u.user_id
--     WHERE m.project_id=? AND m.member_status='active'
--     ORDER BY FIELD(m.project_role,'owner','supervisor','lead','member'), u.full_name;

-- Q002 | Modify records in project_members
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:28
-- UPDATE project_members SET project_role=? WHERE project_id=? AND user_id=? AND member_status='active';

-- Q003 | Modify records in project_invitations
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:30
-- UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_by=? AND invitation_status='pending' AND (?='member' OR invited_role<>'member');

-- Q004 | Read/check records in task_assignees
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:37
-- SELECT COUNT(*) AS total FROM task_assignees a
--     JOIN tasks t ON a.task_id=t.task_id
--     WHERE a.project_id=? AND a.user_id=? AND a.assignee_status<>'approved'
--       AND t.task_status NOT IN ('completed','cancelled');

-- Q005 | Modify records in project_members
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:43
-- UPDATE project_members SET member_status='removed' WHERE project_id=? AND user_id=? AND member_status='active';

-- Q006 | Modify records in project_invitations
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:46
-- UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND (invited_user_id=? OR invited_by=?) AND invitation_status='pending';

-- Q007 | Create records in notifications
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:58
-- INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?);

-- Q008 | Read/check records in project_members
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:89
-- SELECT user_id FROM project_members WHERE project_id=? AND user_id=? AND member_status='active' FOR UPDATE;

-- Q009 | Modify records in project_members
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:91
-- UPDATE project_members SET project_role='member' WHERE project_id=? AND user_id=?;

-- Q010 | Modify records in project_members
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:92
-- UPDATE project_members SET project_role='owner' WHERE project_id=? AND user_id=?;

-- Q011 | Modify records in research_projects
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:93
-- UPDATE research_projects SET owner_id=? WHERE project_id=? AND owner_id=?;

-- Q012 | Modify records in project_invitations
-- Source: Modules/Team_Management/Backend/projectMembershipRoutes.js:94
-- UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_by=? AND invitation_status='pending';

-- Q013 | Read/check records in research_projects
-- Source: Modules/Team_Management/Backend/teamRoutes.js:15
-- SELECT project_id, project_status, owner_id FROM research_projects WHERE project_id=? FOR UPDATE;

-- Q014 | Read/check records in project_members
-- Source: Modules/Team_Management/Backend/teamRoutes.js:17
-- SELECT project_role FROM project_members WHERE project_id=? AND user_id=? AND member_status='active' FOR UPDATE;

-- Q015 | Read/check records in project_members
-- Source: Modules/Team_Management/Backend/teamRoutes.js:21
-- SELECT member_status FROM project_members WHERE project_id=? AND user_id=? FOR UPDATE;

-- Q016 | Create records in project_members
-- Source: Modules/Team_Management/Backend/teamRoutes.js:23
-- INSERT INTO project_members (project_id,user_id,project_role) VALUES (?,?,?) ON DUPLICATE KEY UPDATE project_role=VALUES(project_role),member_status='active',joined_at=NOW();

-- Q017 | Read/check records in team_join_requests
-- Source: Modules/Team_Management/Backend/teamRoutes.js:27
-- SELECT r.project_id,p.title,r.request_status,r.requested_at FROM team_join_requests r JOIN research_projects p ON p.project_id=r.project_id WHERE r.user_id=? ORDER BY r.requested_at DESC;

-- Q018 | Read/check records in project_members
-- Source: Modules/Team_Management/Backend/teamRoutes.js:30
-- SELECT project_role FROM project_members WHERE project_id=? AND user_id=? AND member_status='active';

-- Q019 | Read/check records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:32
-- SELECT team_code FROM team_access WHERE project_id=?;

-- Q020 | Read/check records in team_join_requests
-- Source: Modules/Team_Management/Backend/teamRoutes.js:33
-- SELECT r.user_id,u.full_name,r.requested_at FROM team_join_requests r JOIN users u ON u.user_id=r.user_id WHERE r.project_id=? AND r.request_status='pending' ORDER BY r.requested_at;

-- Q021 | Read/check records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:41
-- SELECT project_id FROM team_access WHERE project_id=?;

-- Q022 | Modify records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:42
-- UPDATE team_access SET team_code=?,password_hash=? WHERE project_id=?;

-- Q023 | Create records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:42
-- INSERT INTO team_access (project_id,team_code,password_hash) VALUES (?,?,?);

-- Q024 | Remove records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:45
-- DELETE FROM team_access WHERE project_id=?;

-- Q025 | Read/check records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:49
-- SELECT project_id,password_hash FROM team_access WHERE team_code=?;

-- Q026 | Read/check records in research_projects
-- Source: Modules/Team_Management/Backend/teamRoutes.js:51
-- SELECT project_status FROM research_projects WHERE project_id=? FOR UPDATE;

-- Q027 | Read/check records in team_access
-- Source: Modules/Team_Management/Backend/teamRoutes.js:51
-- SELECT password_hash,team_code FROM team_access WHERE project_id=? FOR UPDATE;

-- Q028 | Read/check records in project_members
-- Source: Modules/Team_Management/Backend/teamRoutes.js:53
-- SELECT member_status FROM project_members WHERE project_id=? AND user_id=?;

-- Q029 | Read/check records in team_join_requests
-- Source: Modules/Team_Management/Backend/teamRoutes.js:54
-- SELECT request_status FROM team_join_requests WHERE project_id=? AND user_id=?;

-- Q030 | Create records in team_join_requests
-- Source: Modules/Team_Management/Backend/teamRoutes.js:55
-- INSERT INTO team_join_requests (project_id,user_id) VALUES (?,?) ON DUPLICATE KEY UPDATE request_status='pending',requested_at=NOW(),reviewed_by=NULL,reviewed_at=NULL;

-- Q031 | Create records in notifications
-- Source: Modules/Team_Management/Backend/teamRoutes.js:56
-- INSERT INTO notifications (recipient_id,project_id,notification_text) SELECT user_id,project_id,'New team join request.' FROM project_members WHERE project_id=? AND member_status='active' AND project_role IN ('owner','supervisor');

-- Q032 | Read/check records in team_join_requests
-- Source: Modules/Team_Management/Backend/teamRoutes.js:59
-- SELECT request_status FROM team_join_requests WHERE project_id=? AND user_id=? FOR UPDATE;

-- Q033 | Read/check records in users
-- Source: Modules/Team_Management/Backend/teamRoutes.js:60
-- SELECT user_id FROM users WHERE user_id=? AND account_status='active';

-- Q034 | Modify records in project_invitations
-- Source: Modules/Team_Management/Backend/teamRoutes.js:60
-- UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_user_id=? AND invitation_status='pending';

-- Q035 | Modify records in team_join_requests
-- Source: Modules/Team_Management/Backend/teamRoutes.js:61
-- UPDATE team_join_requests SET request_status=?,reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND user_id=?;

-- Q036 | Create records in notifications
-- Source: Modules/Team_Management/Backend/teamRoutes.js:61
-- INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?);
