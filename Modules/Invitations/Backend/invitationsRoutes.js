import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, fail, id, lockProjectAccess, logActivity } from '../../../Core/Middleware/shared.js';

const router = Router();
router.get('/', asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT i.invitation_id, i.project_id, p.title AS project_title,
           i.invited_role, i.created_at, u.full_name AS invited_by
    FROM project_invitations i
    JOIN research_projects p ON i.project_id=p.project_id
    JOIN users u ON i.invited_by=u.user_id
    WHERE i.invited_user_id=? AND i.invitation_status='pending' AND p.project_status='active'
    ORDER BY i.created_at DESC`, [req.user.user_id]);
  res.json({ invitations: rows });
}));
router.post('/:invitationId/respond', asyncRoute(async (req, res) => {
  const invitationId = id(req.params.invitationId);
  const decision = req.body.decision;
  if (!invitationId || !['accept','decline'].includes(decision)) return fail(res, 400, 'Invalid invitation response.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[lookup]]=await connection.query('SELECT project_id,invited_by FROM project_invitations WHERE invitation_id=? AND invited_user_id=?',[invitationId,req.user.user_id]);
    if(!lookup){await connection.rollback();return fail(res,404,'Pending invitation not found.');}
    const current=await lockProjectAccess(connection,lookup.project_id,lookup.invited_by,['owner','supervisor','lead']);
    const [rows] = await connection.query(`SELECT i.*, p.project_status
        FROM project_invitations i JOIN research_projects p ON i.project_id=p.project_id
        WHERE i.invitation_id=? FOR UPDATE`, [invitationId]);
    const invitation = rows[0];
    if (!invitation || String(invitation.invited_user_id) !== String(req.user.user_id) || invitation.invitation_status !== 'pending') {
      await connection.rollback(); return fail(res, 404, 'Pending invitation not found.');
    }
    if (invitation.project_status !== 'active') { await connection.rollback(); return fail(res, 409, 'This research has been archived.'); }
    if (decision === 'accept') {
      if(!current || String(invitation.invited_by)!==String(lookup.invited_by) || (current.project_role!=='owner' && invitation.invited_role!=='member')) {
        await connection.rollback();return fail(res,409,'This invitation is no longer authorized. Ask the research owner to send a new invitation.');
      }
      const [[account]]=await connection.query("SELECT user_id FROM users WHERE user_id=? AND account_status='active'",[req.user.user_id]);
      if(!account){await connection.rollback();return fail(res,403,'Account unavailable.');}
      await connection.query(`INSERT INTO project_members (project_id, user_id, project_role)
        VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE project_role=IF(member_status='active',project_role,VALUES(project_role)), joined_at=IF(member_status='active',joined_at,NOW()), member_status='active'`,
        [invitation.project_id, req.user.user_id, invitation.invited_role]);
      await connection.query("UPDATE team_join_requests SET request_status='approved',reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND user_id=? AND request_status='pending'",[invitation.invited_by,invitation.project_id,req.user.user_id]);
    }
    await connection.query("UPDATE notifications SET is_read=1 WHERE recipient_id=? AND project_id=? AND notification_text='You received a research invitation.'",[req.user.user_id,invitation.project_id]);
    await connection.query('UPDATE project_invitations SET invitation_status=?, responded_at=NOW() WHERE invitation_id=?',
      [decision === 'accept' ? 'accepted' : 'declined', invitationId]);
    await connection.query('INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?)',
      [invitation.invited_by, invitation.project_id, decision === 'accept' ? 'Your research invitation was accepted.' : 'Your research invitation was declined.']);
    await logActivity(connection, invitation.project_id, req.user.user_id, decision, 'invitation', invitationId);
    await connection.commit();
    res.json({ ok: true });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));
export default router;
