import { Router } from 'express';
import { db } from '../db.js';
import { asyncRoute, fail, id, logActivity } from '../shared.js';
import { hashPassword, verifyPassword } from '../security.js';
const router=Router();
const managers=['owner','supervisor'];
const attempts=new Map();
import { validTeamCode, validTeamPassword } from '../teamRules.js';
async function transaction(res, work){
 const c=await db.getConnection();try{await c.beginTransaction();const result=await work(c);if(result.error){await c.rollback();return fail(res,result.status,result.error);}await c.commit();return res.json(result);}catch(err){await c.rollback();throw err;}finally{c.release();}
}
const bad=(status,error)=>({status,error});
async function manager(c,projectId,userId){
 const [[p]]=await c.query('SELECT project_id, project_status, owner_id FROM research_projects WHERE project_id=? FOR UPDATE',[projectId]);
 if(!p||p.project_status!=='active')return null;
 const [[m]]=await c.query("SELECT project_role FROM project_members WHERE project_id=? AND user_id=? AND member_status='active' FOR UPDATE",[projectId,userId]);
 return m&&managers.includes(m.project_role)&&(m.project_role!=='owner'||String(p.owner_id)===String(userId))?m:null;
}
async function activate(c,p,u,role){
 const [[m]]=await c.query('SELECT member_status FROM project_members WHERE project_id=? AND user_id=? FOR UPDATE',[p,u]);
 if(m?.member_status==='active')return false;
 await c.query("INSERT INTO project_members (project_id,user_id,project_role) VALUES (?,?,?) ON DUPLICATE KEY UPDATE project_role=VALUES(project_role),member_status='active',joined_at=NOW()",[p,u,role]);
 return true;
}
router.get('/mine',asyncRoute(async(req,res)=>{
 const [requests]=await db.query(`SELECT r.project_id,p.title,r.request_status,r.requested_at FROM team_join_requests r JOIN research_projects p ON p.project_id=r.project_id WHERE r.user_id=? ORDER BY r.requested_at DESC`,[req.user.user_id]);res.json({requests});
}));
router.get('/:projectId',asyncRoute(async(req,res)=>{
 const p=id(req.params.projectId); if(!p)return fail(res,400,'Invalid project.'); const [[m]]=await db.query("SELECT project_role FROM project_members WHERE project_id=? AND user_id=? AND member_status='active'",[p,req.user.user_id]);
 if(!m||!managers.includes(m.project_role))return fail(res,403,'Team management is restricted to owners and supervisors.');
 const [[access]]=await db.query('SELECT team_code FROM team_access WHERE project_id=?',[p]);
 const [requests]=await db.query(`SELECT r.user_id,u.full_name,r.requested_at FROM team_join_requests r JOIN users u ON u.user_id=r.user_id WHERE r.project_id=? AND r.request_status='pending' ORDER BY r.requested_at`,[p]);res.json({access:access||null,requests});
}));
router.put('/:projectId/access',asyncRoute(async(req,res)=>{
 const p=id(req.params.projectId), {team_code,password}=req.body;
 if(!p||!validTeamCode(team_code)||!validTeamPassword(password))return fail(res,400,'Team ID: 4–16 digits. Password: 6–128 characters, including a letter, digit and special character.');
 const hash=await hashPassword(password);
 return transaction(res,async c=>{if(!await manager(c,p,req.user.user_id))return bad(403,'Only an active owner or supervisor can configure access.');
 // Never use an upsert on two independent unique keys: an existing code may belong to another project.
 const [[old]]=await c.query('SELECT project_id FROM team_access WHERE project_id=?',[p]);
 if(old)await c.query('UPDATE team_access SET team_code=?,password_hash=? WHERE project_id=?',[team_code,hash,p]);else await c.query('INSERT INTO team_access (project_id,team_code,password_hash) VALUES (?,?,?)',[p,team_code,hash]);
 return {ok:true};});
}));
router.delete('/:projectId/access',asyncRoute(async(req,res)=>transaction(res,async c=>{const p=id(req.params.projectId);if(!await manager(c,p,req.user.user_id))return bad(403,'Access denied.');await c.query('DELETE FROM team_access WHERE project_id=?',[p]);return {ok:true};})));
router.post('/join',asyncRoute(async(req,res)=>{
 const {team_code,password}=req.body;const key=String(req.user.user_id);const now=Date.now();let a=attempts.get(key);if(!a||now-a.start>900000){a={start:now,count:0};attempts.set(key,a);}if(++a.count>10)return fail(res,429,'Too many attempts. Try again later.');
 if(!validTeamCode(team_code)||typeof password!=='string'||password.length>128)return fail(res,400,'Invalid team ID or password.');
 const [[access]]=await db.query('SELECT project_id,password_hash FROM team_access WHERE team_code=?',[team_code]);
 if(!access||!await verifyPassword(password,access.password_hash))return fail(res,403,'Invalid team ID or password.');
 return transaction(res,async c=>{const p=access.project_id;const [[project]]=await c.query('SELECT project_status FROM research_projects WHERE project_id=? FOR UPDATE',[p]);const [[current]]=await c.query('SELECT password_hash,team_code FROM team_access WHERE project_id=? FOR UPDATE',[p]);
 if(project?.project_status!=='active'||current?.password_hash!==access.password_hash||current.team_code!==team_code)return bad(403,'Team access is unavailable.');
 const [[m]]=await c.query('SELECT member_status FROM project_members WHERE project_id=? AND user_id=?',[p,req.user.user_id]);if(m?.member_status==='active')return bad(409,'You already belong to this team.');
 const [[old]]=await c.query('SELECT request_status FROM team_join_requests WHERE project_id=? AND user_id=?',[p,req.user.user_id]);if(old?.request_status==='pending')return {ok:true};
 await c.query("INSERT INTO team_join_requests (project_id,user_id) VALUES (?,?) ON DUPLICATE KEY UPDATE request_status='pending',requested_at=NOW(),reviewed_by=NULL,reviewed_at=NULL",[p,req.user.user_id]);
 await c.query("INSERT INTO notifications (recipient_id,project_id,notification_text) SELECT user_id,project_id,'New team join request.' FROM project_members WHERE project_id=? AND member_status='active' AND project_role IN ('owner','supervisor')",[p]);return {ok:true};});
}));
router.post('/:projectId/requests/:userId',asyncRoute(async(req,res)=>transaction(res,async c=>{const p=id(req.params.projectId),u=id(req.params.userId),decision=req.body.decision;if(!u||!['approved','declined'].includes(decision))return bad(400,'Invalid decision.');if(!await manager(c,p,req.user.user_id))return bad(403,'Access denied.');
 const [[r]]=await c.query('SELECT request_status FROM team_join_requests WHERE project_id=? AND user_id=? FOR UPDATE',[p,u]);if(r?.request_status!=='pending')return bad(409,'Request is no longer pending.');
 if(decision==='approved'){const [[user]]=await c.query("SELECT user_id FROM users WHERE user_id=? AND account_status='active'",[u]);if(!user)return bad(409,'Account unavailable.');await activate(c,p,u,'member');await c.query("UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_user_id=? AND invitation_status='pending'",[p,u]);}
 await c.query('UPDATE team_join_requests SET request_status=?,reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND user_id=?',[decision,req.user.user_id,p,u]);await c.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',[u,p,`Your team join request was ${decision}.`]);await logActivity(c,p,req.user.user_id,decision,'member',u);return {ok:true};})));
router.post('/:projectId/direct',asyncRoute(async(req,res)=>transaction(res,async c=>{const p=id(req.params.projectId);const m=await manager(c,p,req.user.user_id);if(!m)return bad(403,'Access denied.');const role=req.body.role||'member';if(!['member','lead','supervisor'].includes(role)||(m.project_role!=='owner'&&role!=='member'))return bad(403,'Only owners can add elevated roles.');
 const email=String(req.body.email||'').trim().toLowerCase();const [[u]]=await c.query("SELECT user_id FROM users WHERE email=? AND account_status='active'",[email]);if(!u)return bad(404,'The researcher must register first.');if(!await activate(c,p,u.user_id,role))return bad(409,'Already a team member.');
 await c.query("INSERT INTO project_invitations (project_id,invited_user_id,invited_by,invited_role,invitation_status,responded_at) VALUES (?,?,?,?,'accepted',NOW()) ON DUPLICATE KEY UPDATE invited_by=VALUES(invited_by),invited_role=VALUES(invited_role),invitation_status='accepted',responded_at=NOW()",[p,u.user_id,req.user.user_id,role]);
 await c.query("UPDATE team_join_requests SET request_status='approved',reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND user_id=? AND request_status='pending'",[req.user.user_id,p,u.user_id]);await c.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',[u.user_id,p,'You were added to a research team.']);await logActivity(c,p,req.user.user_id,'add','member',u.user_id);return {ok:true};})));
export default router;
