import { Router } from 'express';
import { db } from '../db.js';
import { asyncRoute, checkAccess, lockProjectAccess, fail, id, text, date, logActivity } from '../shared.js';

const router = Router();
const managers = ['owner', 'supervisor', 'lead'];
const milestoneStates = ['planned', 'active', 'completed'];
const meetingStates = ['scheduled', 'completed', 'cancelled'];

const validDate = date;
function validTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const [day,time] = value.split('T');
  if (validDate(day) === 'invalid' || +time.slice(0,2)>23 || +time.slice(3)>59) return null;
  return `${day} ${time}:00`;
}
function validLink(value) {
  const link = text(value,500);
  if (!link) return null;
  try { const u = new URL(link); return ['http:','https:'].includes(u.protocol) && !u.username && !u.password ? link : 'invalid'; }
  catch { return 'invalid'; }
}
async function announce(connection, projectId, actorId, message, recipient = null) {
  const [members] = recipient == null
    ? await connection.query("SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND user_id<>?",[projectId,actorId])
    : await connection.query("SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND user_id=? AND user_id<>?",[projectId,recipient,actorId]);
  for (const member of members) await connection.query('INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?,?,?)', [member.user_id,projectId,message]);
}

// Dedicated meeting endpoint does not depend on the historical progress schema.
router.get('/:projectId/meetings', asyncRoute(async (req,res)=>{
  const member=await checkAccess(req,res); if(!member)return;
  const [meetings]=await db.query(`SELECT m.meeting_id,m.project_id,m.created_by,m.title,
    DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS scheduled_at, m.meeting_link,
    m.meeting_location,m.agenda,m.meeting_status,u.full_name AS created_by_name
    FROM meetings m JOIN users u ON u.user_id=m.created_by
    WHERE m.project_id=? ORDER BY m.scheduled_at ASC,m.meeting_id ASC`,[member.project_id]);
  res.json({meetings});
}));

router.get('/:projectId', asyncRoute(async (req,res)=>{
  const member=await checkAccess(req,res); if(!member)return;
  const p=member.project_id;
  const [milestones]=await db.query(`SELECT m.milestone_id,m.project_id,m.title,m.due_date,m.milestone_status,m.sort_order,
    COUNT(t.task_id) AS task_total,
    SUM(CASE WHEN t.task_status='completed' THEN 1 ELSE 0 END) AS task_completed
    FROM milestones m LEFT JOIN tasks t ON t.milestone_id=m.milestone_id AND t.project_id=m.project_id AND t.task_status<>'cancelled'
    WHERE m.project_id=? GROUP BY m.milestone_id,m.project_id,m.title,m.due_date,m.milestone_status,m.sort_order
    ORDER BY m.sort_order,m.due_date,m.milestone_id`, [p]);
  const [updates]=await db.query(`SELECT u.update_id,u.project_id,u.author_id,u.accomplishments,u.blockers,u.next_steps,u.created_at,
    u.review_status,u.feedback,u.reviewed_by,u.reviewed_at,
    author.full_name AS author_name, reviewer.full_name AS reviewer_name
    FROM progress_updates u JOIN users author ON author.user_id=u.author_id
    LEFT JOIN users reviewer ON reviewer.user_id=u.reviewed_by
    WHERE u.project_id=? ORDER BY u.update_id DESC LIMIT 150`, [p]);
  const [meetings]=await db.query(`SELECT m.meeting_id,m.project_id,m.created_by,m.title,DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS scheduled_at,m.meeting_link,
    m.minutes,m.decisions,m.meeting_status, u.full_name AS created_by_name
    FROM meetings m JOIN users u ON u.user_id=m.created_by
    WHERE m.project_id=? ORDER BY (m.meeting_status='scheduled') DESC, m.scheduled_at DESC, m.meeting_id DESC LIMIT 120`,[p]);
  res.json({milestones,updates,meetings});
}));

// Upcoming meetings use the shared Bangladesh civil time convention (UTC+06:00).
router.get('/', asyncRoute(async (req,res)=>{
  const [events]=await db.query(`SELECT m.project_id,p.title AS project_title,'meeting' AS kind,m.title,
    DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS event_date,m.meeting_id AS record_id
    FROM meetings m JOIN research_projects p ON p.project_id=m.project_id AND p.project_status='active'
    JOIN project_members pm ON pm.project_id=m.project_id AND pm.user_id=? AND pm.member_status='active'
    WHERE m.scheduled_at>=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 6 HOUR) AND m.meeting_status='scheduled'
    ORDER BY m.scheduled_at ASC LIMIT 18`,[req.user.user_id]);
  res.json({events});
}));

router.post('/:projectId/milestones',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const title=text(req.body.title,180),due=validDate(req.body.due_date),order=Number(req.body.sort_order??0);
  if(title.length<3||String(req.body.title).trim().length>180||due==='invalid'||!Number.isInteger(order)||order<0||order>10000)return fail(res,400,'Check the milestone title, date and order.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    const [result]=await connection.query('INSERT INTO milestones (project_id,title,due_date,sort_order) VALUES (?,?,?,?)',[m.project_id,title,due,order]);
    await logActivity(connection,m.project_id,req.user.user_id,'create','milestone',result.insertId);
    await announce(connection,m.project_id,req.user.user_id,`New research milestone: ${title}`);
    await connection.commit();res.status(201).json({milestone_id:result.insertId});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));
router.patch('/:projectId/milestones/:milestoneId',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const mid=id(req.params.milestoneId),title=text(req.body.title,180),due=validDate(req.body.due_date),order=Number(req.body.sort_order??0),status=req.body.milestone_status;
  if(!mid||title.length<3||String(req.body.title).trim().length>180||due==='invalid'||!milestoneStates.includes(status)||!Number.isInteger(order)||order<0||order>10000)return fail(res,400,'Check the milestone fields.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    const [records]=await connection.query('SELECT milestone_id FROM milestones WHERE project_id=? AND milestone_id=? FOR UPDATE',[m.project_id,mid]);
    if(!records.length){await connection.rollback();return fail(res,404,'Milestone not found.');}
    if(status==='completed'){
      const [open]=await connection.query("SELECT COUNT(*) AS total FROM tasks WHERE project_id=? AND milestone_id=? AND task_status NOT IN ('completed','cancelled')",[m.project_id,mid]);
      if(open[0].total){await connection.rollback();return fail(res,409,'Finish or cancel linked tasks before completing this milestone.');}
    }
    await connection.query('UPDATE milestones SET title=?,due_date=?,sort_order=?,milestone_status=? WHERE project_id=? AND milestone_id=?',[title,due,order,status,m.project_id,mid]);
    await logActivity(connection,m.project_id,req.user.user_id,'update','milestone',mid);
    await connection.commit();res.json({ok:true});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));
router.delete('/:projectId/milestones/:milestoneId',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const mid=id(req.params.milestoneId);if(!mid)return fail(res,400,'Invalid milestone.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    const [rows]=await connection.query('SELECT milestone_id FROM milestones WHERE project_id=? AND milestone_id=? FOR UPDATE',[m.project_id,mid]);
    if(!rows.length){await connection.rollback();return fail(res,404,'Milestone not found.');}
    const [linked]=await connection.query('SELECT COUNT(*) AS total FROM tasks WHERE project_id=? AND milestone_id=?',[m.project_id,mid]);
    if(linked[0].total){await connection.rollback();return fail(res,409,'Reassign or remove linked tasks first.');}
    await connection.query('DELETE FROM milestones WHERE project_id=? AND milestone_id=?',[m.project_id,mid]);
    await logActivity(connection,m.project_id,req.user.user_id,'delete','milestone',mid);
    await connection.commit();res.json({ok:true});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));

router.post('/:projectId/updates',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{write:true});if(!m)return;
  const accomplishments=text(req.body.accomplishments,10000),blockers=text(req.body.blockers,5000)||null,next=text(req.body.next_steps,5000)||null;
  if(accomplishments.length<5||String(req.body.accomplishments).trim().length>10000)return fail(res,400,'Describe completed work (at least five characters).');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    const [result]=await connection.query('INSERT INTO progress_updates (project_id,author_id,accomplishments,blockers,next_steps) VALUES (?,?,?,?,?)',[m.project_id,req.user.user_id,accomplishments,blockers,next]);
    await logActivity(connection,m.project_id,req.user.user_id,'create','progress',result.insertId);
    const [reviewers]=await connection.query("SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND project_role IN ('owner','supervisor','lead') AND user_id<>?",[m.project_id,req.user.user_id]);
    for(const reviewer of reviewers) await connection.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',[reviewer.user_id,m.project_id,'A research progress update is ready for review.']);
    await connection.commit();res.status(201).json({update_id:result.insertId});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));
router.patch('/:projectId/updates/:updateId',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{write:true});if(!m)return;
  const uid=id(req.params.updateId),accomplishments=text(req.body.accomplishments,10000),blockers=text(req.body.blockers,5000)||null,next=text(req.body.next_steps,5000)||null;
  if(!uid||accomplishments.length<5)return fail(res,400,'Invalid progress update.');
  const [result]=await db.query("UPDATE progress_updates SET accomplishments=?,blockers=?,next_steps=? WHERE update_id=? AND project_id=? AND author_id=? AND review_status='pending'",[accomplishments,blockers,next,uid,m.project_id,req.user.user_id]);
  if(!result.affectedRows)return fail(res,409,'Only your pending updates can be edited.');
  await logActivity(db,m.project_id,req.user.user_id,'update','progress',uid);
  res.json({ok:true});
}));
router.delete('/:projectId/updates/:updateId',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{write:true});if(!m)return;
  const uid=id(req.params.updateId);if(!uid)return fail(res,400,'Invalid progress update.');
  const [result]=await db.query("DELETE FROM progress_updates WHERE update_id=? AND project_id=? AND author_id=? AND review_status='pending'",[uid,m.project_id,req.user.user_id]);
  if(!result.affectedRows)return fail(res,409,'Only your pending updates can be deleted.');
  await logActivity(db,m.project_id,req.user.user_id,'delete','progress',uid);res.json({ok:true});
}));
router.post('/:projectId/updates/:updateId/review',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const uid=id(req.params.updateId),decision=req.body.decision,feedback=text(req.body.feedback,5000)||null;
  if(!uid||!['acknowledged','revision'].includes(decision)||(decision==='revision'&&(!feedback||feedback.length<3)))return fail(res,400,'Select a review decision and enter feedback for revisions.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    const [rows]=await connection.query('SELECT author_id,review_status FROM progress_updates WHERE project_id=? AND update_id=? FOR UPDATE',[m.project_id,uid]);
    if(!rows.length||rows[0].review_status!=='pending'){await connection.rollback();return fail(res,409,'This progress update is not pending.');}
    if(String(rows[0].author_id)===String(req.user.user_id)){
      const [others]=await connection.query("SELECT COUNT(*) AS total FROM project_members WHERE project_id=? AND user_id<>? AND member_status='active' AND project_role IN ('owner','supervisor','lead')",[m.project_id,req.user.user_id]);
      if(others[0].total){await connection.rollback();return fail(res,403,'Another supervisor or lead must review your update.');}
    }
    await connection.query('UPDATE progress_updates SET review_status=?,feedback=?,reviewed_by=?,reviewed_at=NOW() WHERE project_id=? AND update_id=?',[decision,feedback,req.user.user_id,m.project_id,uid]);
    await announce(connection,m.project_id,req.user.user_id,decision==='acknowledged'?'Your research progress was reviewed.':'Your research progress needs revision.',rows[0].author_id);
    await logActivity(connection,m.project_id,req.user.user_id,decision,'progress',uid);
    await connection.commit();res.json({ok:true});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));

router.post('/:projectId/meetings',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const title=text(req.body.title,180),time=validTime(req.body.scheduled_at),link=validLink(req.body.meeting_link),location=text(req.body.meeting_location,250)||null,agenda=text(req.body.agenda,5000)||null;
  if(title.length<3||String(req.body.title).trim().length>180||!time||link==='invalid')return fail(res,400,'Check meeting title, date, and link.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    if(!await lockProjectAccess(connection,m.project_id,req.user.user_id,managers)){await connection.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const [result]=await connection.query('INSERT INTO meetings (project_id,created_by,title,scheduled_at,meeting_link,meeting_location,agenda) VALUES (?,?,?,?,?,?,?)',[m.project_id,req.user.user_id,title,time,link,location,agenda]);
    await logActivity(connection,m.project_id,req.user.user_id,'create','meeting',result.insertId);
    await announce(connection,m.project_id,req.user.user_id,`Research meeting scheduled: ${title} (${time.slice(0,16)} Bangladesh time)`);
    await connection.commit();res.status(201).json({meeting_id:result.insertId});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));
router.patch('/:projectId/meetings/:meetingId',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const mid=id(req.params.meetingId),title=text(req.body.title,180),time=validTime(req.body.scheduled_at),link=validLink(req.body.meeting_link),location=text(req.body.meeting_location,250)||null,agenda=text(req.body.agenda,5000)||null,status=req.body.meeting_status;
  if(!mid||title.length<3||String(req.body.title).trim().length>180||!time||link==='invalid'||!meetingStates.includes(status))return fail(res,400,'Check the meeting fields.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    if(!await lockProjectAccess(connection,m.project_id,req.user.user_id,managers)){await connection.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const [rows]=await connection.query("SELECT title,DATE_FORMAT(scheduled_at,'%Y-%m-%d %H:%i:%s') AS scheduled_at,meeting_status,meeting_link,meeting_location,agenda FROM meetings WHERE project_id=? AND meeting_id=? FOR UPDATE",[m.project_id,mid]);
    if(!rows.length){await connection.rollback();return fail(res,404,'Meeting not found.');}
    await connection.query('UPDATE meetings SET title=?,scheduled_at=?,meeting_link=?,meeting_location=?,agenda=?,meeting_status=? WHERE project_id=? AND meeting_id=?',[title,time,link,location,agenda,status,m.project_id,mid]);
    const old=rows[0];
    if(old.title!==title||old.scheduled_at!==time||old.meeting_status!==status||old.meeting_link!==link||old.meeting_location!==location||old.agenda!==agenda)
      await announce(connection,m.project_id,req.user.user_id,`Meeting ${status==='cancelled'?'cancelled':'updated'}: ${title} (${time.slice(0,16)} Bangladesh time)`);
    await logActivity(connection,m.project_id,req.user.user_id,'update','meeting',mid);
    await connection.commit();res.json({ok:true});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));
router.delete('/:projectId/meetings/:meetingId',asyncRoute(async(req,res)=>{
  const m=await checkAccess(req,res,{roles:managers,write:true});if(!m)return;
  const mid=id(req.params.meetingId);if(!mid)return fail(res,400,'Invalid meeting.');
  const connection=await db.getConnection();
  try{await connection.beginTransaction();
    if(!await lockProjectAccess(connection,m.project_id,req.user.user_id,managers)){await connection.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const [rows]=await connection.query('SELECT title,minutes,decisions FROM meetings WHERE project_id=? AND meeting_id=? FOR UPDATE',[m.project_id,mid]);
    if(!rows.length){await connection.rollback();return fail(res,404,'Meeting not found.');}
    // Historical minutes/decisions are not exposed in the simplified UI: preserve them by cancelling, not deleting.
    if(rows[0].minutes||rows[0].decisions){await connection.rollback();return fail(res,409,'This meeting has historical notes. Cancel it instead to preserve its record.');}
    await connection.query('DELETE FROM meetings WHERE project_id=? AND meeting_id=?',[m.project_id,mid]);
    await announce(connection,m.project_id,req.user.user_id,`Meeting removed: ${rows[0].title}`);
    await logActivity(connection,m.project_id,req.user.user_id,'delete','meeting',mid);
    await connection.commit();res.json({ok:true});
  }catch(err){await connection.rollback();throw err;}finally{connection.release();}
}));
export default router;
