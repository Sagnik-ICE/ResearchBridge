import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, fail, id, lockProjectAccess, logActivity } from '../../../Core/Middleware/shared.js';
export function registerSendInvitationRoutes(router, transaction, bad) {
// Sending an invitation must never activate a membership. The invited user decides.
const sendInvitation = asyncRoute(async(req,res)=>transaction(res,async c=>{
 const p=id(req.params.projectId);
 const actor=req.user.user_id;
 const current=await lockProjectAccess(c,p,actor,['owner','supervisor','lead']);
 if(!current)return bad(403,'Only an active owner, supervisor or lead can invite researchers.');
 const role=req.body.role||'member';
 if(!['member','lead','supervisor'].includes(role)||(current.project_role!=='owner'&&role!=='member'))return bad(403,'Only owners can invite elevated roles.');
 const email=String(req.body.email||'').trim().toLowerCase();
 const [[u]]=await c.query("SELECT user_id FROM users WHERE email=? AND account_status='active'",[email]);
 if(!u)return bad(404,'The researcher must register first.');
 const [[m]]=await c.query('SELECT member_status FROM project_members WHERE project_id=? AND user_id=? FOR UPDATE',[p,u.user_id]);
 if(m?.member_status==='active')return bad(409,'Already a team member.');
 const [[old]]=await c.query('SELECT invitation_id,invitation_status FROM project_invitations WHERE project_id=? AND invited_user_id=? FOR UPDATE',[p,u.user_id]);
 if(old?.invitation_status==='pending')return bad(409,'An invitation is already pending.');
 await c.query("INSERT INTO project_invitations (project_id,invited_user_id,invited_by,invited_role) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE invited_by=VALUES(invited_by),invited_role=VALUES(invited_role),invitation_status='pending',created_at=NOW(),responded_at=NULL",[p,u.user_id,actor,role]);
 const [[invitation]]=await c.query('SELECT invitation_id FROM project_invitations WHERE project_id=? AND invited_user_id=?',[p,u.user_id]);
 await c.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',[u.user_id,p,'You received a research invitation.']);
 await logActivity(c,p,actor,'invite','invitation',invitation.invitation_id);
 return {ok:true,invitation_id:invitation.invitation_id};
}));
router.post('/:projectId/invitations',sendInvitation);
// Compatibility: old clients cannot bypass the acceptance step.
router.post('/:projectId/direct',sendInvitation);
}
