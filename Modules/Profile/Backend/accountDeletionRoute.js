import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../../../Core/Database_Connection/db.js';
import { hardDeleteAccount, assertDeletionSchema } from './accountDeletion.js';
import { asyncRoute, fail, id } from '../../../Core/Middleware/shared.js';
import { hashPassword, verifyPassword, setSession, clearSession, revokeUserSessions } from '../../../Core/Security/security.js';

export function registerAccountDeletionRoute(router, { checkPasswordAttempts, failedPassword, passwordAttempts, safeAvatarName, avatarDir }) {
// Delete the personal account without destroying other researchers' shared work.
router.delete('/', asyncRoute(async (req,res) => {
  const userId = req.user.user_id;
  const password = req.body?.current_password;
  if (req.body?.confirmation !== 'DELETE' || typeof password !== 'string' || !password || password.length > 128) {
    return fail(res,400,'Enter your current password and type DELETE to confirm.');
  }
  if (!checkPasswordAttempts(userId)) return fail(res,429,'Too many password attempts. Try later.');
  const c = await db.getConnection();
  let avatar = null, retained = false;
  try {
    await c.beginTransaction();
    const [[user]] = await c.query(`SELECT password_hash, session_version, avatar_filename, account_status
      FROM users WHERE user_id=? FOR UPDATE`,[userId]);
    if (!user || user.account_status !== 'active' || Number(user.session_version)!==req.sessionVersion) {
      await c.rollback(); return fail(res,401,'Please log in again.');
    }
    if (!await verifyPassword(password,user.password_hash)) {
      failedPassword(userId); await c.rollback(); return fail(res,403,'Current password is incorrect.');
    }
    passwordAttempts.delete(String(userId));
    const [[owned]] = await c.query('SELECT COUNT(*) AS total FROM research_projects WHERE owner_id=?',[userId]);
    if (Number(owned.total)>0) {
      await c.rollback(); return fail(res,409,'Transfer ownership or delete all research projects you own (including archived projects) before deleting your account.');
    }
    const [[open]] = await c.query(`SELECT COUNT(*) AS total FROM task_assignees a
      JOIN tasks t ON t.task_id=a.task_id WHERE a.user_id=? AND a.assignee_status<>'approved'
      AND t.task_status NOT IN ('completed','cancelled')`,[userId]);
    if (Number(open.total)>0) {
      await c.rollback(); return fail(res,409,'Resolve or reassign your open tasks before deleting your account.');
    }
    await assertDeletionSchema(c);
    avatar = user.avatar_filename;
    retained = await hardDeleteAccount(c,userId);
    await c.commit();
  } catch (error) { await c.rollback(); throw error; }
  finally { c.release(); }
  revokeUserSessions(userId);
  clearSession(req,res);
  // File storage is not transactional. Remove the now-unreferenced photo only after commit.
  let avatarCleanupPending = false;
  if (safeAvatarName(avatar)) {
    try { await unlink(path.join(avatarDir,avatar)); }
    catch (error) { if(error.code!=='ENOENT'){avatarCleanupPending=true;console.error('Deleted account avatar cleanup required:',avatar,error.code||'unknown');} }
  } else if (avatar) { avatarCleanupPending=true;console.error('Deleted account had an invalid avatar filename; manual cleanup required.'); }
  res.json({ok:true,history_retained:retained,avatar_cleanup_pending:avatarCleanupPending});
}, { exclusiveAccountDeletion: true }));

}
