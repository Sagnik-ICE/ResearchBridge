import { Router } from 'express';
import { db } from '../db.js';
import { asyncRoute, fail, id } from '../shared.js';

const router = Router();

// Read-only dashboard. Every project query is restricted to the signed-in member.
router.get('/', asyncRoute(async (req, res) => {
  const userId = req.user.user_id;

  const [research] = await db.query(`
    SELECT p.project_id,
      COUNT(t.task_id) AS total_tasks,
      SUM(CASE WHEN t.task_status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
      SUM(CASE WHEN t.task_status NOT IN ('completed','cancelled') THEN 1 ELSE 0 END) AS open_tasks
    FROM research_projects p
    JOIN project_members m ON m.project_id = p.project_id
    LEFT JOIN tasks t ON t.project_id = p.project_id AND t.task_status <> 'cancelled'
    WHERE m.user_id = ? AND m.member_status = 'active'
    GROUP BY p.project_id`, [userId]);

  // Pending invitations are visible only to their recipient. Project notices
  // remain visible only to active members or pending invitees, except a requester’s own declined-request notice.
  const [notifications] = await db.query(`
    SELECT n.notification_id, n.project_id, n.notification_text, n.is_read,
      n.created_at, p.title AS project_title
    FROM notifications n
    LEFT JOIN research_projects p ON p.project_id = n.project_id
    LEFT JOIN project_members m ON m.project_id = n.project_id
      AND m.user_id = n.recipient_id AND m.member_status = 'active'
    LEFT JOIN project_invitations i ON i.project_id = n.project_id
      AND i.invited_user_id = n.recipient_id AND i.invitation_status = 'pending'
    WHERE n.recipient_id = ? AND (n.project_id IS NULL OR m.user_id IS NOT NULL OR i.invitation_id IS NOT NULL OR (n.notification_text='Your team join request was declined.' AND EXISTS (SELECT 1 FROM team_join_requests j WHERE j.project_id=n.project_id AND j.user_id=n.recipient_id)))
    ORDER BY n.created_at DESC, n.notification_id DESC LIMIT 40`, [userId]);

  const [unread] = await db.query(`
    SELECT COUNT(*) AS total FROM notifications n
    LEFT JOIN project_members m ON m.project_id = n.project_id
      AND m.user_id = n.recipient_id AND m.member_status='active'
    LEFT JOIN project_invitations i ON i.project_id=n.project_id
      AND i.invited_user_id=n.recipient_id AND i.invitation_status='pending'
    WHERE n.recipient_id=? AND n.is_read=0
      AND (n.project_id IS NULL OR m.user_id IS NOT NULL OR i.invitation_id IS NOT NULL OR (n.notification_text='Your team join request was declined.' AND EXISTS (SELECT 1 FROM team_join_requests j WHERE j.project_id=n.project_id AND j.user_id=n.recipient_id)))`, [userId]);

  const [unreadByProject] = await db.query(`
    SELECT n.project_id, COUNT(*) AS total FROM notifications n
    JOIN project_members m ON m.project_id=n.project_id
      AND m.user_id=n.recipient_id AND m.member_status='active'
    WHERE n.recipient_id=? AND n.is_read=0
    GROUP BY n.project_id`, [userId]);

  const [activity] = await db.query(`
    SELECT a.activity_id, a.project_id, p.title AS project_title,
      a.action_name AS action, a.entity_type, a.created_at, u.full_name AS actor_name
    FROM activity_logs a
    JOIN project_members m ON m.project_id=a.project_id
      AND m.user_id=? AND m.member_status='active'
    JOIN research_projects p ON p.project_id=a.project_id
    JOIN users u ON u.user_id=a.actor_id
    ORDER BY a.created_at DESC, a.activity_id DESC LIMIT 14`, [userId]);

  res.json({ research, notifications, unread_count: unread[0].total, unread_by_project: unreadByProject, activity });
}));

// One visibility rule for the inbox, unread counts, and read updates.
// EXISTS avoids multiplying notification records when joining other tables.
const visibleNotice = `(n.project_id IS NULL
  OR EXISTS (SELECT 1 FROM project_members m WHERE m.project_id=n.project_id
    AND m.user_id=n.recipient_id AND m.member_status='active')
  OR EXISTS (SELECT 1 FROM project_invitations i WHERE i.project_id=n.project_id
    AND i.invited_user_id=n.recipient_id AND i.invitation_status='pending')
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

export default router;
