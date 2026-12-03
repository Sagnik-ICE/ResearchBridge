export async function announce(connection, projectId, actorId, message, recipient = null) {
  const [members] = recipient == null
    ? await connection.query("SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND user_id<>?",[projectId,actorId])
    : await connection.query("SELECT user_id FROM project_members WHERE project_id=? AND member_status='active' AND user_id=? AND user_id<>?",[projectId,recipient,actorId]);
  for (const member of members) await connection.query('INSERT INTO notifications (recipient_id, project_id, notification_text) VALUES (?,?,?)', [member.user_id,projectId,message]);
}

