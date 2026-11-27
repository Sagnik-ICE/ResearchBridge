import { Router } from 'express';
import { db } from '../db.js';
import { asyncRoute, fail, id, text, membership, checkAccess, lockProjectAccess, logActivity } from '../shared.js';

const router = Router();
const managerRoles = ['owner', 'supervisor', 'lead'];
async function projectMutation(req,res,member,roles,write,work){
  const c=await db.getConnection();
  try{await c.beginTransaction();const current=await lockProjectAccess(c,member.project_id,req.user.user_id,roles,write);
    if(!current){await c.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const result=await work(c,current);if(result.error){await c.rollback();return fail(res,result.status,result.error);}
    await c.commit();return res.json(result);
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}

router.get('/', asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT p.project_id, p.title, p.research_area, p.summary,
           p.project_status, p.created_at, m.project_role,
           (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id=p.project_id AND pm.member_status='active') AS member_count,
           (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.project_id) AS task_count
    FROM research_projects p
    INNER JOIN project_members m ON p.project_id=m.project_id
    WHERE m.user_id=? AND m.member_status='active'
    ORDER BY p.updated_at DESC, p.project_id DESC`, [req.user.user_id]);
  res.json({ projects: rows });
}));

router.post('/', asyncRoute(async (req, res) => {
  const title = text(req.body.title, 180);
  const researchArea = text(req.body.research_area, 100) || null;
  const summary = text(req.body.summary, 5000) || null;
  if (title.length < 3 || String(req.body.title || '').trim().length > 180) return fail(res, 400, 'Research title must be 3–180 characters.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.query('INSERT INTO research_projects (owner_id, title, research_area, summary) VALUES (?, ?, ?, ?)',
      [req.user.user_id, title, researchArea, summary]);
    await connection.query("INSERT INTO project_members (project_id, user_id, project_role) VALUES (?, ?, 'owner')", [result.insertId, req.user.user_id]);
    await logActivity(connection, result.insertId, req.user.user_id, 'create', 'project', result.insertId);
    await connection.commit();
    res.status(201).json({ project_id: result.insertId });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.get('/:projectId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res);
  if (!member) return;
  const [rows] = await db.query(`SELECT project_id, owner_id, title, research_area, summary, project_status, created_at, updated_at
                                FROM research_projects WHERE project_id = ?`, [member.project_id]);
  res.json({ project: { ...rows[0], project_role: member.project_role } });
}));

router.patch('/:projectId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner','lead'], write: true });
  if (!member) return;
  const title = text(req.body.title, 180);
  const researchArea = text(req.body.research_area, 100) || null;
  const summary = text(req.body.summary, 5000) || null;
  if (title.length < 3 || String(req.body.title || '').trim().length > 180) return fail(res, 400, 'Enter a valid research title.');
  return projectMutation(req,res,member,['owner','lead'],true,async(c)=>{
    await c.query('UPDATE research_projects SET title=?, research_area=?, summary=? WHERE project_id=?',[title,researchArea,summary,member.project_id]);
    await logActivity(c,member.project_id,req.user.user_id,'update','project',member.project_id);
    return {ok:true};
  });
}));

router.patch('/:projectId/status', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner'] });
  if (!member) return;
  const status = req.body.status;
  if (!['active', 'archived'].includes(status)) return fail(res, 400, 'Invalid research status.');
  return projectMutation(req,res,member,['owner'],false,async(c)=>{
    await c.query('UPDATE research_projects SET project_status=? WHERE project_id=?',[status,member.project_id]);
    await logActivity(c,member.project_id,req.user.user_id,status,'project',member.project_id);return {ok:true};
  });
}));

router.delete('/:projectId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner'] });
  if (!member) return;
  const [names] = await db.query('SELECT title FROM research_projects WHERE project_id=?', [member.project_id]);
  if (!names.length || req.body.confirm_title !== names[0].title) return fail(res, 400, 'Type the exact research title to permanently delete it.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const current=await lockProjectAccess(connection,member.project_id,req.user.user_id,['owner'],false);
    if(!current || req.body.confirm_title!==current.title){await connection.rollback();return fail(res,409,'Research ownership or title changed. Refresh and retry.');}
    const [files] = await connection.query('SELECT COUNT(*) AS total FROM project_files WHERE project_id=?', [member.project_id]);
    if (files[0].total > 0) { await connection.rollback(); return fail(res, 409, 'Restore this research if archived, then delete its uploaded files before deleting the research.'); }
    // Child records are removed in a readable order to avoid FK conflicts.
    for (const table of ['messages','task_submissions','task_assignees','tasks']) {
      if (table === 'task_submissions') {
        await connection.query('DELETE FROM task_submissions WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id=?)', [member.project_id]);
      } else if (table === 'task_assignees') {
        await connection.query('DELETE FROM task_assignees WHERE project_id=?', [member.project_id]);
      } else {
        await connection.query(`DELETE FROM ${table} WHERE project_id=?`, [member.project_id]);
      }
    }
    for (const table of ['milestones','paper_references','progress_updates','meetings','notifications','activity_logs','project_invitations','project_members']) {
      await connection.query(`DELETE FROM ${table} WHERE project_id=?`, [member.project_id]);
    }
    await connection.query('DELETE FROM research_projects WHERE project_id=?', [member.project_id]);
    await connection.commit();
    res.json({ ok: true });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.get('/:projectId/members', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res);
  if (!member) return;
  const [rows] = await db.query(`SELECT m.user_id, u.full_name, u.email, u.avatar_filename IS NOT NULL AS has_avatar, SHA2(u.avatar_filename,256) AS avatar_revision, m.project_role, m.member_status, m.joined_at
    FROM project_members m JOIN users u ON m.user_id=u.user_id
    WHERE m.project_id=? AND m.member_status='active'
    ORDER BY FIELD(m.project_role,'owner','supervisor','lead','member'), u.full_name`, [member.project_id]);
  res.json({ members: rows });
}));

router.post('/:projectId/invitations', (req,res)=>fail(res,410,'Use the Team panel to add a researcher directly.'));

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
    await logActivity(c,member.project_id,req.user.user_id,'role_change','member',targetId);return {ok:true};
  });
}));

router.delete('/:projectId/members/:userId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: ['owner'], write: true });
  if (!member) return;
  const targetId = id(req.params.userId);
  if (!targetId || String(targetId) === String(member.owner_id)) return fail(res, 400, 'Cannot remove the project owner.');
  return projectMutation(req,res,member,['owner'],true,async(c,current)=>{
  if(String(targetId)===String(current.owner_id))return {status:400,error:'Cannot remove the owner.'};
  const [pendingTasks] = await c.query(`
    SELECT COUNT(*) AS total FROM task_assignees a
    JOIN tasks t ON a.task_id=t.task_id
    WHERE a.project_id=? AND a.user_id=? AND a.assignee_status<>'approved'
      AND t.task_status NOT IN ('completed','cancelled')`, [member.project_id, targetId]);
  if (pendingTasks[0].total > 0) return {status:409,error:'Reassign or resolve their open tasks before removing this member.'};
  const [result] = await c.query("UPDATE project_members SET member_status='removed' WHERE project_id=? AND user_id=? AND member_status='active'",
    [member.project_id, targetId]);
  if (!result.affectedRows) return {status:404,error:'Member not found.'};
  await c.query("UPDATE project_invitations SET invitation_status='cancelled',responded_at=NOW() WHERE project_id=? AND invited_user_id=? AND invitation_status='pending'",[member.project_id,targetId]);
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
    await logActivity(connection, member.project_id, req.user.user_id, 'transfer_owner', 'member', targetId);
    await connection.commit();
    res.json({ ok: true });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

export default router;
