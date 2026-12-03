import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, fail, id } from '../../../Core/Middleware/shared.js';

export function registerNotificationRoutes(router) {
// One visibility rule for the inbox, unread counts, and read updates.
// EXISTS avoids multiplying notification records when joining other tables.
const visibleNotice = `(n.project_id IS NULL
  OR EXISTS (SELECT 1 FROM project_members m WHERE m.project_id=n.project_id
    AND m.user_id=n.recipient_id AND m.member_status='active')
  OR EXISTS (SELECT 1 FROM project_invitations i WHERE i.project_id=n.project_id
    AND i.invited_user_id=n.recipient_id AND i.invitation_status='pending'
    AND n.notification_text='You received a research invitation.'
    AND EXISTS (SELECT 1 FROM research_projects p WHERE p.project_id=n.project_id AND p.project_status='active'))
  OR (n.notification_text='Your team join request was declined.'
    AND EXISTS (SELECT 1 FROM team_join_requests j WHERE j.project_id=n.project_id
      AND j.user_id=n.recipient_id)))`;

router.get('/notifications', asyncRoute(async (req, res) => {
  const userId=req.user.user_id;
  const offset=Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset<0 || offset>1000000) return fail(res,400,'Invalid notification offset.');
  const pageSize=40;
  const [rows]=await db.query(`
    SELECT n.notification_id,n.project_id,n.notification_text,n.is_read,n.created_at,p.title AS project_title
    FROM notifications n LEFT JOIN research_projects p ON p.project_id=n.project_id
    WHERE n.recipient_id=? AND ${visibleNotice}
    ORDER BY n.created_at DESC,n.notification_id DESC LIMIT ? OFFSET ?`,[userId,pageSize+1,offset]);
  const [counts]=await db.query(`SELECT n.project_id, COUNT(*) AS total
    FROM notifications n WHERE n.recipient_id=? AND n.is_read=0 AND ${visibleNotice}
    GROUP BY n.project_id`,[userId]);
  res.json({notifications:rows.slice(0,pageSize),has_more:rows.length>pageSize,
    next_offset:offset+Math.min(rows.length,pageSize),
    unread_count:counts.reduce((sum,row)=>sum+Number(row.total),0),unread_by_project:counts});
}));

// Mark only this user's currently visible notifications, including older pages.
router.patch('/notifications/read-all',asyncRoute(async(req,res)=>{
  const [result]=await db.query(`UPDATE notifications n SET n.is_read=1
    WHERE n.recipient_id=? AND n.is_read=0 AND ${visibleNotice}`,[req.user.user_id]);
  res.json({ok:true,updated:result.affectedRows});
}));

router.patch('/notifications/:notificationId/read', asyncRoute(async (req, res) => {
  const notificationId = id(req.params.notificationId);
  if (!notificationId) return fail(res, 400, 'Invalid notification.');
  const [result] = await db.query(
    `UPDATE notifications n SET n.is_read=1 WHERE n.notification_id=? AND n.recipient_id=? AND ${visibleNotice}`,
    [notificationId, req.user.user_id]
  );
  if (!result.affectedRows) {
    // An already-read record is still a valid target (idempotent read).
    const [rows] = await db.query(`SELECT n.notification_id FROM notifications n
      WHERE n.notification_id=? AND n.recipient_id=? AND ${visibleNotice}`, [notificationId, req.user.user_id]);
    if (!rows.length) return fail(res, 404, 'Notification not found.');
  }
  res.json({ ok: true });
}));

}
