import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, checkAccess, lockProjectAccess, fail, id, text, date, logActivity } from '../../../Core/Middleware/shared.js';

import { announce } from '../../Notifications/Backend/announce.js';

const managers = ['owner', 'supervisor', 'lead'];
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

export function registerMeetingReadRoute(router) {
// Dedicated meeting endpoint does not depend on the historical progress schema.
router.get('/:projectId/meetings', asyncRoute(async (req,res)=>{
  const member=await checkAccess(req,res); if(!member)return;
  const [meetings]=await db.query(`SELECT m.meeting_id,m.project_id,m.created_by,m.title,
    DATE_FORMAT(m.scheduled_at,'%Y-%m-%dT%H:%i') AS scheduled_at, m.meeting_link,
    m.meeting_location,m.agenda,m.meeting_status,COALESCE(u.full_name, 'Former researcher') AS created_by_name
    FROM meetings m LEFT JOIN users u ON u.user_id=m.created_by
    WHERE m.project_id=? ORDER BY m.scheduled_at ASC,m.meeting_id ASC`,[member.project_id]);
  res.json({meetings});
}));

}

export function registerMeetingWriteRoutes(router) {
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
}
