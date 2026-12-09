// The historical member key is distinct from the nullable active-account FK.
// No placeholder user is needed; do not reuse old AUTO_INCREMENT user IDs.
export const requiredAccountFks = [
  ['project_members','active_user_id','RESTRICT'],
  ['task_submissions','reviewed_by','SET NULL'],
  ['progress_updates','reviewed_by','SET NULL'],
  ['activity_logs','actor_id','SET NULL'],
  ['team_join_requests','reviewed_by','SET NULL']
];
export async function accountFks(connection) {
  const [rows]=await connection.query(`SELECT k.TABLE_NAME AS table_name,k.COLUMN_NAME AS column_name,k.CONSTRAINT_NAME AS constraint_name,r.DELETE_RULE AS delete_rule
    FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
    ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
    WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME='users' AND k.REFERENCED_COLUMN_NAME='user_id'`);
  return rows;
}
export async function assertDeletionSchema(c) {
  const rows=await accountFks(c);
  const expected=[...requiredAccountFks,['research_projects','owner_id','RESTRICT'],['project_invitations','invited_user_id','RESTRICT'],['project_invitations','invited_by','RESTRICT'],['notifications','recipient_id','RESTRICT'],['team_join_requests','user_id','RESTRICT'],['profile_items','user_id','CASCADE']];
  if(rows.some(r=>r.table_name==='ai_chat_history'))expected.push(['ai_chat_history','user_id','CASCADE']); if(rows.length!==expected.length||!expected.every(([t,col,rule])=>rows.some(r=>r.table_name===t&&r.column_name===col&&(r.delete_rule===rule||(rule==='RESTRICT'&&r.delete_rule==='NO ACTION')))))throw Error('Build 4.8.1 account-deletion migration is required.');
}
// Caller must lock the user, verify password or exact legacy marker, and check ownership/open tasks.
// All SQL operations belong to the caller's transaction; any failure rolls back everything.
export async function hardDeleteAccount(c,userId) {
  await c.query('DELETE FROM profile_items WHERE user_id=?',[userId]);
  await c.query('DELETE FROM notifications WHERE recipient_id=?',[userId]);
  await c.query('DELETE FROM team_join_requests WHERE user_id=?',[userId]);
  await c.query('DELETE FROM project_invitations WHERE invited_user_id=? OR invited_by=?',[userId,userId]);
  await c.query("UPDATE project_members SET member_status='removed' WHERE user_id=? AND member_status='active'",[userId]);
  // Keep membership history only when shared records actually reference it.
  const links=[['tasks','created_by'],['task_assignees','user_id'],['messages','sender_id'],['project_files','uploaded_by'],['paper_references','added_by'],['progress_updates','author_id'],['meetings','created_by']];
  const unused=links.map(([t,col])=>`NOT EXISTS (SELECT 1 FROM ${t} x WHERE x.project_id=m.project_id AND x.${col}=m.user_id)`).join(' AND ');
  await c.query(`DELETE m FROM project_members m WHERE m.user_id=? AND ${unused}`,[userId]);
  const [[history]]=await c.query(`SELECT EXISTS(SELECT 1 FROM project_members WHERE user_id=?) OR EXISTS(SELECT 1 FROM activity_logs WHERE actor_id=?) OR EXISTS(SELECT 1 FROM task_submissions WHERE reviewed_by=?) OR EXISTS(SELECT 1 FROM progress_updates WHERE reviewed_by=?) OR EXISTS(SELECT 1 FROM team_join_requests WHERE reviewed_by=?) AS retained`,[userId,userId,userId,userId,userId]);
  const [deleted]=await c.query('DELETE FROM users WHERE user_id=?',[userId]);
  if(deleted.affectedRows!==1)throw Error('Account was not deleted.');
  return Boolean(Number(history.retained));
}
