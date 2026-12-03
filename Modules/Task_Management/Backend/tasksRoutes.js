import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, fail, id, text, date, checkAccess, lockProjectAccess, logActivity } from '../../../Core/Middleware/shared.js';

const router = Router();
const editors = ['owner','supervisor','lead'];
const priorities = ['low','normal','high'];

router.get('/mine', asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT t.task_id, t.project_id, t.title, DATE_FORMAT(t.due_date,'%Y-%m-%d') AS due_date, t.priority, t.category,
           t.task_status, a.assignee_status, p.title AS project_title
    FROM task_assignees a
    JOIN tasks t ON a.task_id=t.task_id
    JOIN research_projects p ON t.project_id=p.project_id
    JOIN project_members m ON a.project_id=m.project_id AND a.user_id=m.user_id
    WHERE a.user_id=? AND m.member_status='active' AND p.project_status='active'
    ORDER BY (t.due_date IS NULL), t.due_date, t.task_id DESC`, [req.user.user_id]);
  res.json({ tasks: rows });
}));

router.get('/:projectId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res);
  if (!member) return;
  const [tasks] = await db.query(`
    SELECT t.task_id, t.project_id, t.title, t.details, t.priority, t.task_status,
      DATE_FORMAT(t.due_date,'%Y-%m-%d') AS due_date, t.category, t.milestone_id, t.created_at, t.created_by, COALESCE(u.full_name, 'Former researcher') AS created_by_name
    FROM tasks t LEFT JOIN users u ON t.created_by=u.user_id
    WHERE t.project_id=? ORDER BY (t.due_date IS NULL), t.due_date, t.task_id DESC`, [member.project_id]);
  const [assignees] = await db.query(`
    SELECT a.task_id, a.user_id, COALESCE(u.full_name, 'Former researcher') AS full_name, a.assignee_status, u.user_id IS NULL AS former_account
    FROM task_assignees a LEFT JOIN users u ON a.user_id=u.user_id
    WHERE a.project_id=?`, [member.project_id]);
  for (const task of tasks) task.assignees = assignees.filter(a => String(a.task_id) === String(task.task_id));
  res.json({ tasks });
}));

async function milestoneAllowed(connection, projectId, milestoneId) {
  if (!milestoneId) return true;
  const [rows] = await connection.query("SELECT milestone_id FROM milestones WHERE milestone_id=? AND project_id=? AND milestone_status<>'completed'", [milestoneId, projectId]);
  return rows.length === 1;
}

async function checkAssignees(connection, projectId, ids) {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 30) return false;
  if (ids.some(x => !id(x))) return false;
  const unique = [...new Set(ids.map(String))];
  if (unique.length !== ids.length) return false;
  const markers = unique.map(() => '?').join(',');
  const [rows] = await connection.query(`SELECT user_id FROM project_members
    WHERE project_id=? AND member_status='active' AND user_id IN (${markers})`, [projectId, ...unique]);
  return rows.length === unique.length;
}

router.post('/:projectId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: editors, write: true });
  if (!member) return;
  const title = text(req.body.title, 180);
  const details = text(req.body.details, 10000) || null;
  const priority = req.body.priority || 'normal';
  const dueDate = date(req.body.due_date);
  const category = text(req.body.category, 80) || null;
  if (req.body.category != null && (typeof req.body.category !== 'string' || req.body.category.trim().length > 80)) return fail(res, 400, 'Category must be at most 80 characters.');
  const assignees = req.body.assignees;
  const milestoneId = req.body.milestone_id ? id(req.body.milestone_id) : null;
  if (req.body.milestone_id && !milestoneId) return fail(res, 400, 'Invalid milestone.');
  if (title.length < 3 || !priorities.includes(priority) || dueDate === 'invalid') return fail(res, 400, 'Enter a valid title, priority and deadline.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (!await lockProjectAccess(connection, member.project_id, req.user.user_id, editors)) { await connection.rollback(); return fail(res,409,'Research access changed. Refresh and retry.'); }
    if (!await checkAssignees(connection, member.project_id, assignees)) {
      await connection.rollback(); return fail(res, 400, 'Select one or more active research members.');
    }
    if (!await milestoneAllowed(connection, member.project_id, milestoneId)) {
      await connection.rollback(); return fail(res, 400, 'Choose an active milestone in this research.');
    }
    const [result] = await connection.query(`INSERT INTO tasks
      (project_id, created_by, title, details, priority, due_date, milestone_id, category)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [member.project_id, req.user.user_id, title, details, priority, dueDate, milestoneId, category]);
    for (const userId of assignees) {
      await connection.query('INSERT INTO task_assignees (project_id, task_id, user_id) VALUES (?, ?, ?)',
        [member.project_id, result.insertId, userId]);
    }
    for (const userId of assignees) {
      if (String(userId) !== String(req.user.user_id)) {
        await connection.query(
          'INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?)',
          [userId, member.project_id, `New task assigned: ${title}`]
        );
      }
    }
    await logActivity(connection, member.project_id, req.user.user_id, 'create', 'task', result.insertId);
    await connection.commit();
    res.status(201).json({ task_id: result.insertId });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.patch('/:projectId/:taskId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: editors, write: true });
  if (!member) return;
  const taskId = id(req.params.taskId);
  const title = text(req.body.title, 180);
  const details = text(req.body.details, 10000) || null;
  const priority = req.body.priority || 'normal';
  const dueDate = date(req.body.due_date);
  const category = text(req.body.category, 80) || null;
  if (req.body.category != null && (typeof req.body.category !== 'string' || req.body.category.trim().length > 80)) return fail(res, 400, 'Category must be at most 80 characters.');
  const assignees = req.body.assignees;
  let milestoneId = req.body.milestone_id ? id(req.body.milestone_id) : null;
  if (req.body.milestone_id && !milestoneId) return fail(res, 400, 'Invalid milestone.');
  if (!taskId || title.length < 3 || !priorities.includes(priority) || dueDate === 'invalid') return fail(res, 400, 'Check the task fields.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (!await lockProjectAccess(connection, member.project_id, req.user.user_id, editors)) { await connection.rollback(); return fail(res,409,'Research access changed. Refresh and retry.'); }
    const [tasks] = await connection.query("SELECT task_id, milestone_id, category, DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date FROM tasks WHERE task_id=? AND project_id=? FOR UPDATE", [taskId, member.project_id]);
    if (!tasks.length) { await connection.rollback(); return fail(res, 404, 'Task not found.'); }
    const [old] = await connection.query(`SELECT a.user_id, u.user_id IS NULL AS former_account
      FROM task_assignees a LEFT JOIN users u ON u.user_id=a.user_id WHERE a.task_id=?`, [taskId]);
    const hasFormer = old.some(row=>Boolean(row.former_account));
    if (!(Array.isArray(assignees) && assignees.length===0 && hasFormer) &&
        !await checkAssignees(connection, member.project_id, assignees)) {
      await connection.rollback(); return fail(res, 400, 'Select active team members.');
    }
    if (req.body.milestone_id === undefined) milestoneId = tasks[0].milestone_id;
    if (String(milestoneId) !== String(tasks[0].milestone_id) && !await milestoneAllowed(connection, member.project_id, milestoneId)) {
      await connection.rollback(); return fail(res, 400, 'Choose an active milestone in this research.');
    }
    const wanted = new Set(assignees.map(String));
    for (const row of old) {
      if (row.former_account || wanted.has(String(row.user_id))) continue;
      const [submissions] = await connection.query('SELECT COUNT(*) AS total FROM task_submissions WHERE task_id=? AND submitted_by=?', [taskId,row.user_id]);
      if (submissions[0].total) { await connection.rollback(); return fail(res, 409, 'Cannot unassign someone who has submitted work.'); }
      await connection.query('DELETE FROM task_assignees WHERE task_id=? AND user_id=?', [taskId,row.user_id]);
    }
    const existing = new Set(old.map(x=>String(x.user_id)));
    for (const userId of wanted) {
      if (!existing.has(userId)) {
        await connection.query('INSERT INTO task_assignees (project_id, task_id, user_id) VALUES (?, ?, ?)', [member.project_id,taskId,userId]);
        if (String(userId) !== String(req.user.user_id)) {
          await connection.query(
            'INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?)',
            [userId, member.project_id, `New task assigned: ${title}`]
          );
        }
      }
    }
    await connection.query('UPDATE tasks SET title=?, details=?, priority=?, due_date=?, milestone_id=?, category=? WHERE task_id=?',
      [title,details,priority,req.body.due_date===undefined?tasks[0].due_date:dueDate,milestoneId,req.body.category===undefined?tasks[0].category:category,taskId]);
    // Recalculate completion if assignment changes; retain cancelled state.
    await connection.query(`UPDATE tasks SET task_status=CASE
      WHEN task_status='cancelled' THEN 'cancelled'
      WHEN NOT EXISTS (SELECT 1 FROM task_assignees WHERE task_id=? AND assignee_status<>'approved') THEN 'completed'
      WHEN EXISTS (SELECT 1 FROM task_assignees WHERE task_id=? AND assignee_status<>'todo') THEN 'in_progress'
      ELSE 'open' END WHERE task_id=?`, [taskId,taskId,taskId]);
    await logActivity(connection, member.project_id, req.user.user_id, 'update', 'task', taskId);
    await connection.commit();
    res.json({ok:true});
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.delete('/:projectId/:taskId', asyncRoute(async (req, res) => {
  const member = await checkAccess(req, res, { roles: editors, write: true });
  if (!member) return;
  const taskId = id(req.params.taskId);
  if (!taskId) return fail(res, 400, 'Invalid task.');
  const connection=await db.getConnection();
  try { await connection.beginTransaction();
    if (!await lockProjectAccess(connection,member.project_id,req.user.user_id,editors)) {await connection.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const [result]=await connection.query('DELETE FROM tasks WHERE task_id=? AND project_id=?',[taskId,member.project_id]);
    if (!result.affectedRows) {await connection.rollback();return fail(res,404,'Task not found.');}
    await logActivity(connection,member.project_id,req.user.user_id,'delete','task',taskId);
    await connection.commit();res.json({ok:true});
  } catch(error){await connection.rollback();throw error;} finally{connection.release();}
}));

router.get('/:projectId/:taskId/submissions', asyncRoute(async (req,res) => {
  const member = await checkAccess(req,res);
  if (!member) return;
  const taskId = id(req.params.taskId);
  if (!taskId) return fail(res,400,'Invalid task.');
  const [rows] = await db.query(`
    SELECT s.submission_id, s.task_id, s.submitted_by, s.submission_text,
      s.submission_status, s.feedback, s.reviewed_by, s.reviewed_at, s.created_at,
      COALESCE(u.full_name, 'Former researcher') AS submitted_by_name
    FROM task_submissions s LEFT JOIN users u ON s.submitted_by=u.user_id
    JOIN tasks t ON s.task_id=t.task_id
    WHERE s.task_id=? AND t.project_id=?
    ORDER BY s.submission_id DESC`, [taskId,member.project_id]);
  res.json({submissions:rows});
}));

router.post('/:projectId/:taskId/submissions', asyncRoute(async (req,res) => {
  const member = await checkAccess(req,res,{write:true});
  if (!member) return;
  const taskId=id(req.params.taskId);
  const content=text(req.body.submission_text,12000);
  if (!taskId || content.length < 3) return fail(res,400,'Write a short description of your work.');
  const connection=await db.getConnection();
  try {
    await connection.beginTransaction();
    if (!await lockProjectAccess(connection, member.project_id, req.user.user_id, null)) { await connection.rollback(); return fail(res,409,'Research access changed. Refresh and retry.'); }
    // Lock the parent task first, so submissions and reviews use the same lock order.
    await connection.query('SELECT task_id FROM tasks WHERE task_id=? AND project_id=? FOR UPDATE',
      [taskId,member.project_id]);
    const [rows] = await connection.query(`
      SELECT a.assignee_status,t.task_status FROM task_assignees a
      JOIN tasks t ON a.task_id=t.task_id
      WHERE a.task_id=? AND t.project_id=? AND a.user_id=? FOR UPDATE`,
      [taskId,member.project_id,req.user.user_id]);
    if (!rows.length) { await connection.rollback(); return fail(res,403,'This task is not assigned to you.'); }
    if (!['todo','in_progress'].includes(rows[0].assignee_status) || rows[0].task_status==='cancelled') {
      await connection.rollback(); return fail(res,409,'This task already has a pending or approved submission.');
    }
    const [saved]=await connection.query('INSERT INTO task_submissions (task_id, submitted_by, submission_text) VALUES (?, ?, ?)',
      [taskId,req.user.user_id,content]);
    await connection.query("UPDATE task_assignees SET assignee_status='submitted' WHERE task_id=? AND user_id=?",[taskId,req.user.user_id]);
    await connection.query("UPDATE tasks SET task_status='in_progress' WHERE task_id=?",[taskId]);
    const [reviewers] = await connection.query(`
      SELECT user_id FROM project_members
      WHERE project_id=? AND member_status='active'
      AND project_role IN ('owner','supervisor','lead') AND user_id<>?`,
      [member.project_id, req.user.user_id]
    );
    for (const reviewer of reviewers) {
      await connection.query(
        'INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?, ?, ?)',
        [reviewer.user_id, member.project_id, 'A research task was submitted for review.']
      );
    }
    await logActivity(connection,member.project_id,req.user.user_id,'submit','submission',saved.insertId);
    await connection.commit();
    res.status(201).json({submission_id:saved.insertId});
  } catch(e) { await connection.rollback(); throw e; } finally {connection.release();}
}));

router.post('/:projectId/:taskId/submissions/:submissionId/review',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{roles:editors,write:true});
  if(!member) return;
  const taskId=id(req.params.taskId), submissionId=id(req.params.submissionId);
  const decision=req.body.decision;
  const feedback=text(req.body.feedback,5000)||null;
  if(!taskId || !submissionId || !['approve','revise'].includes(decision))return fail(res,400,'Invalid review.');
  const connection=await db.getConnection();
  try {
    await connection.beginTransaction();
    if (!await lockProjectAccess(connection, member.project_id, req.user.user_id, editors)) { await connection.rollback(); return fail(res,409,'Research access changed. Refresh and retry.'); }
    // Serialize competing reviews of different assignees on the same task.
    await connection.query('SELECT task_id FROM tasks WHERE task_id=? AND project_id=? FOR UPDATE',
      [taskId,member.project_id]);
    const [rows]=await connection.query(`SELECT s.submitted_by,s.submission_status,t.task_status
      FROM task_submissions s JOIN tasks t ON s.task_id=t.task_id
      WHERE s.submission_id=? AND s.task_id=? AND t.project_id=? FOR UPDATE`,[submissionId,taskId,member.project_id]);
    if(!rows.length || rows[0].submission_status!=='pending' || rows[0].task_status==='cancelled') {await connection.rollback();return fail(res,409,'Only pending submissions can be reviewed.');}
    if(String(rows[0].submitted_by)===String(req.user.user_id)) {
      // Only a genuinely solo project may self-review; supervised research needs another reviewer.
      const [others]=await connection.query(`SELECT COUNT(*) AS total FROM project_members
        WHERE project_id=? AND user_id<>? AND member_status='active'
          AND project_role IN ('owner','supervisor','lead')`, [member.project_id,req.user.user_id]);
      if (others[0].total > 0) {
        await connection.rollback(); return fail(res,403,'Another research lead or supervisor must review this submission.');
      }
    }
    const state=decision==='approve'?'approved':'revision';
    await connection.query('UPDATE task_submissions SET submission_status=?,feedback=?,reviewed_by=?,reviewed_at=NOW() WHERE submission_id=?',
      [state,feedback,req.user.user_id,submissionId]);
    await connection.query('UPDATE task_assignees SET assignee_status=? WHERE task_id=? AND user_id=?',
      [decision==='approve'?'approved':'in_progress',taskId,rows[0].submitted_by]);
    const [remaining]=await connection.query("SELECT COUNT(*) AS total FROM task_assignees WHERE task_id=? AND assignee_status<>'approved'",[taskId]);
    await connection.query('UPDATE tasks SET task_status=? WHERE task_id=?',
      [remaining[0].total===0?'completed':'in_progress',taskId]);
    const [[submitter]]=await connection.query('SELECT user_id FROM users WHERE user_id=?',[rows[0].submitted_by]);
    if(submitter) await connection.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',
      [rows[0].submitted_by,member.project_id,decision==='approve'?'Your task submission was approved.':'Your task submission needs revision.']);
    await logActivity(connection,member.project_id,req.user.user_id,state,'submission',submissionId);
    await connection.commit();
    res.json({ok:true});
  }catch(e){await connection.rollback();throw e;}finally{connection.release();}
}));
export default router;
