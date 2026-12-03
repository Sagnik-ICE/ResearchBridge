import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, fail, id, text, membership, checkAccess, lockProjectAccess, logActivity } from '../../../Core/Middleware/shared.js';

import { registerLegacyInvitationRoute } from '../../Invitations/Backend/legacyInvitationRoute.js';

export function registerProjectMembershipRoutes(router, projectMutation, managerRoles) {
router.get('/:projectId/members', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res);
  if (!member) return;
  const [rows] = await db.query(`SELECT m.user_id, u.full_name, u.email, u.avatar_filename IS NOT NULL AS has_avatar, SHA2(u.avatar_filename,256) AS avatar_revision, m.project_role, m.member_status, m.joined_at
    FROM project_members m JOIN users u ON m.user_id=u.user_id
    WHERE m.project_id=? AND m.member_status='active'
    ORDER BY FIELD(m.project_role,'owner','supervisor','lead','member'), u.full_name`, [member.project_id]);
  res.json({ members: rows });
}));

registerLegacyInvitationRoute(router);

router.patch('/:projectId/members/:userId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner'], write: true });
  if (!member) return;
  const targetId = id(req.params.userId);
  if (!targetId || String(targetId) === String(member.owner_id)) return fail(res, 400, 'Cannot modify the owner using this action.');
  const role = req.body.role;
  if (!['supervisor','lead','member'].includes(role)) return fail(res, 400, 'Invalid role.');
  return projectMutation(req,res,member,['owner'],true,async(c,current)=>{
    if(String(targetId)===String(current.owner_id))return {status:400,error:'Cannot modify the owner.'};
    const [result]=await c.query("UPDATE project_members SET project_role=? WHERE project_id=? AND user_id=? AND member_status='active'",[role,member.project_id,targetId]);
    if(!result.affectedRows)return {status:404,error:'Member not found.'};
    await c.query("UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_by=? AND invitation_status='pending' AND (?='member' OR invited_role<>'member')",[member.project_id,targetId,role]);
    await logActivity(c,member.project_id,req.user.user_id,'role_change','member',targetId);return {ok:true};
  });
}));

// Soft removal preserves messages, submissions, and all historical foreign keys.
async function deactivateMember(c,projectId,userId){
  const [pendingTasks] = await c.query(`
    SELECT COUNT(*) AS total FROM task_assignees a
    JOIN tasks t ON a.task_id=t.task_id
    WHERE a.project_id=? AND a.user_id=? AND a.assignee_status<>'approved'
      AND t.task_status NOT IN ('completed','cancelled')`, [projectId, userId]);
  if (pendingTasks[0].total > 0) return {status:409,error:'Open tasks must be reassigned or resolved before this member can leave or be removed.'};
  const [result] = await c.query("UPDATE project_members SET member_status='removed' WHERE project_id=? AND user_id=? AND member_status='active'",
    [projectId, userId]);
  if (!result.affectedRows) return {status:404,error:'Member not found.'};
  await c.query("UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND (invited_user_id=? OR invited_by=?) AND invitation_status='pending'",[projectId,userId,userId]);
  return {ok:true};
}

router.post('/:projectId/leave',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{roles:['member','supervisor','lead']});
  if(!member)return;
  return projectMutation(req,res,member,['member','supervisor','lead'],false,async(c,current)=>{
    if(String(current.owner_id)===String(req.user.user_id))return {status:403,error:'Transfer ownership before leaving.'};
    const result=await deactivateMember(c,member.project_id,req.user.user_id);
    if(result.error)return result;
    await logActivity(c,member.project_id,req.user.user_id,'leave','member',req.user.user_id);
    await c.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',[current.owner_id,member.project_id,'A researcher left your team.']);
    return {ok:true};
  });
}));

router.delete('/:projectId/members/:userId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner'], write: true });
  if (!member) return;
  const targetId = id(req.params.userId);
  if (!targetId || String(targetId) === String(member.owner_id)) return fail(res, 400, 'Cannot remove the project owner.');
  return projectMutation(req,res,member,['owner'],true,async(c,current)=>{
  if(String(targetId)===String(current.owner_id))return {status:400,error:'Cannot remove the owner.'};
  const result=await deactivateMember(c,member.project_id,targetId);
  if(result.error)return result;
  await logActivity(c,member.project_id,req.user.user_id,'remove','member',targetId);
  return {ok:true};
  });
}));

router.post('/:projectId/transfer-owner', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner'], write: true });
  if (!member) return;
  const targetId = id(req.body.user_id);
  if (!targetId || String(targetId) === String(member.owner_id)) return fail(res, 400, 'Select another active team member.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const current=await lockProjectAccess(connection,member.project_id,req.user.user_id,['owner']);
    if (!current || String(current.owner_id)!==String(req.user.user_id)) {
      await connection.rollback(); return fail(res, 409, 'Research ownership changed. Refresh and try again.');
    }
    const [target] = await connection.query("SELECT user_id FROM project_members WHERE project_id=? AND user_id=? AND member_status='active' FOR UPDATE", [member.project_id, targetId]);
    if (!target.length) { await connection.rollback(); return fail(res, 400, 'New owner must be an active project member.'); }
    await connection.query("UPDATE project_members SET project_role='member' WHERE project_id=? AND user_id=?", [member.project_id, member.owner_id]);
    await connection.query("UPDATE project_members SET project_role='owner' WHERE project_id=? AND user_id=?", [member.project_id, targetId]);
    await connection.query('UPDATE research_projects SET owner_id=? WHERE project_id=? AND owner_id=?', [targetId, member.project_id, member.owner_id]);
    await connection.query("UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_by=? AND invitation_status='pending'",[member.project_id,member.owner_id]);
    await logActivity(connection, member.project_id, req.user.user_id, 'transfer_owner', 'member', targetId);
    await connection.commit();
    res.json({ ok: true });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

}
