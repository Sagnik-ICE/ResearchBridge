import { db } from '../Database_Connection/db.js';

// Account deletion is exclusive among application mutations in this single-server deployment.
// Ordinary concurrent writes are unchanged. Hold the guard until the handler actually finishes,
// even if the client disconnects while a database operation is still running.
let pendingWrites = 0;
let deletingAccount = false;
let deletionEpoch = 0;
export const accountDeletionEpoch = () => deletionEpoch;
export const asyncRoute = (handler, { exclusiveAccountDeletion = false } = {}) => (req, res, next) => {
  const write = !['GET','HEAD','OPTIONS'].includes(req.method);
  if (!write) return Promise.resolve().then(() => handler(req,res,next)).catch(next);
  if (deletingAccount || (exclusiveAccountDeletion && pendingWrites > 0) ||
      (req.accountDeletionEpoch !== undefined && req.accountDeletionEpoch !== deletionEpoch)) {
    return fail(res,409,'An account deletion or another update is in progress. Please retry.');
  }
  if (exclusiveAccountDeletion) deletingAccount = true;
  else pendingWrites++;
  return Promise.resolve().then(() => handler(req,res,next)).catch(next).finally(() => {
    if (exclusiveAccountDeletion) { deletionEpoch++; deletingAccount = false; }
    else pendingWrites--;
  });
};
export function fail(res, status, message) { return res.status(status).json({ error: message }); }
export function id(value) { return /^[1-9]\d*$/.test(String(value)) ? String(value) : null; }
export function text(value, max = 180) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
export { date } from '../../Shared/Utilities/dates.js';

export async function membership(projectId, userId, connection = db) {
  const [rows] = await connection.query(`
    SELECT p.project_id, p.title, p.project_status, p.owner_id,
           m.project_role, m.member_status
    FROM research_projects p
    JOIN project_members m ON m.project_id = p.project_id
    WHERE p.project_id = ? AND m.user_id = ?`, [projectId, userId]);
  return rows[0] && rows[0].member_status === 'active' ? rows[0] : null;
}
export async function checkAccess(req, res, { roles = null, write = false } = {}) {
  const projectId = id(req.params.projectId);
  if (!projectId) { fail(res, 400, 'Invalid project.'); return null; }
  const member = await membership(projectId, req.user.user_id);
  if (!member) { fail(res, 403, 'You are not a member of this research.'); return null; }
  if (roles && !roles.includes(member.project_role)) { fail(res, 403, 'You do not have permission for this action.'); return null; }
  if (write && member.project_status !== 'active') { fail(res, 409, 'Archived research is read-only.'); return null; }
  return member;
}
export async function logActivity(connection, projectId, userId, action, entityType, entityId = null) {
  await connection.query('INSERT INTO activity_logs (project_id, actor_id, action_name, entity_type, entity_id) VALUES (?, ?, ?, ?, ?)',
    [projectId, userId, action, entityType, entityId]);
}

// Call inside a transaction, before locking child records.
// All callers take the project lock before the member lock.
export async function lockProjectAccess(connection, projectId, userId, roles = null, write = true) {
  const [[project]] = await connection.query('SELECT project_id, owner_id, title, project_status FROM research_projects WHERE project_id=? FOR UPDATE', [projectId]);
  if (!project || (write && project.project_status !== 'active')) return null;
  const [[member]] = await connection.query('SELECT project_role, member_status FROM project_members WHERE project_id=? AND user_id=? FOR UPDATE', [projectId,userId]);
  if (!member || member.member_status !== 'active' || (roles && !roles.includes(member.project_role))) return null;
  if (member.project_role === 'owner' && String(project.owner_id) !== String(userId)) return null;
  return {...project,...member};
}
