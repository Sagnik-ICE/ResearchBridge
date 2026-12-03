import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../../../Core/Database_Connection/db.js';
import { registerAccountDeletionRoute } from './accountDeletionRoute.js';
import { asyncRoute, fail, id } from '../../../Core/Middleware/shared.js';
import { hashPassword, verifyPassword, setSession, clearSession, revokeUserSessions } from '../../../Core/Security/security.js';

const router = Router();
const avatarDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../private_uploads/avatars');
const optionalFields = [
  ['institution', 180], ['department', 180], ['academic_title', 120],
  ['research_interests', 400], ['phone', 40], ['bio', 1500]
];
const passwordAttempts = new Map();
const attemptsWindow = 15 * 60 * 1000;

function checkPasswordAttempts(userId) {
  const old = passwordAttempts.get(String(userId));
  if (!old || Date.now() - old.first > attemptsWindow) return true;
  return old.count < 7;
}
function failedPassword(userId) {
  const key=String(userId), old=passwordAttempts.get(key);
  if (!old || Date.now() - old.first > attemptsWindow) passwordAttempts.set(key, { first: Date.now(), count: 1 });
  else old.count += 1;
}
function validString(value, max) {
  return typeof value === 'string' && value.trim().length <= max;
}
function safeAvatarName(filename) {
  return typeof filename === 'string' && /^[0-9a-f-]{36}\.jpg$/.test(filename);
}
function getPublicProfile(row) {
  const result = { user_id: row.user_id, full_name: row.full_name, email: row.email,
    created_at: row.created_at, has_avatar: Boolean(row.avatar_filename) };
  for (const [field] of optionalFields) result[field] = row[field] || '';
  return result;
}

router.get('/', asyncRoute(async (req, res) => {
  const [rows] = await db.query(`SELECT user_id, full_name, email, avatar_filename,
    institution, department, academic_title, research_interests, phone, bio, created_at
    FROM users WHERE user_id = ? AND account_status = 'active'`, [req.user.user_id]);
  if (!rows.length) return fail(res, 404, 'Profile not found.');
  res.json({ profile: getPublicProfile(rows[0]) });
}));

router.patch('/', asyncRoute(async (req, res) => {
  const body = req.body || {};
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (fullName.length < 2 || fullName.length > 120 ||
      email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail(res, 400, 'Enter a valid name and email.');
  }
  if (optionalFields.some(([key, length]) => !validString(body[key] ?? '', length))) {
    return fail(res, 400, 'One or more profile fields are too long.');
  }
  if (body.phone && !/^[0-9+()\-\s]{0,40}$/.test(body.phone.trim())) {
    return fail(res, 400, 'Enter a valid phone number.');
  }
  const [users] = await db.query('SELECT email, password_hash, session_version FROM users WHERE user_id=?', [req.user.user_id]);
  if (!users.length) return fail(res, 404, 'Account not found.');
  if(Number(users[0].session_version)!==req.sessionVersion)return fail(res,401,'Please log in again.');
  const changingEmail = email !== users[0].email;
  if (changingEmail) {
    if (!checkPasswordAttempts(req.user.user_id)) return fail(res, 429, 'Too many password attempts. Try later.');
    if (typeof body.current_password !== 'string' ||
        !await verifyPassword(body.current_password, users[0].password_hash)) {
      failedPassword(req.user.user_id);
      return fail(res, 403, 'Current password is required to change email.');
    }
    passwordAttempts.delete(String(req.user.user_id));
  }
  try {
    const [result]=await db.query(`UPDATE users SET full_name=?, email=?, institution=?, department=?,
      academic_title=?, research_interests=?, phone=?, bio=?,
      session_version = session_version + ? WHERE user_id=? AND session_version=?`,
      [fullName, email, ...optionalFields.map(([field]) => (body[field] || '').trim()),
       changingEmail ? 1 : 0, req.user.user_id, users[0].session_version]);
    if(!result.affectedRows)return fail(res,409,'Account details changed in another session. Refresh and retry.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return fail(res, 409, 'This email is already in use.');
    throw error;
  }
  if (changingEmail) {
    setSession(req, res, req.user.user_id, Number(users[0].session_version)+1);
  }
  const [[updated]] = await db.query(`SELECT user_id, full_name, email, avatar_filename,
    institution, department, academic_title, research_interests, phone, bio, created_at
    FROM users WHERE user_id=?`, [req.user.user_id]);
  res.json({ profile: getPublicProfile(updated) });
}));

registerAccountDeletionRoute(router, { checkPasswordAttempts, failedPassword, passwordAttempts, safeAvatarName, avatarDir });

router.post('/password', asyncRoute(async (req, res) => {
  const current = req.body?.current_password;
  const next = req.body?.new_password;
  if (typeof current !== 'string' || typeof next !== 'string' || next.length < 10 || next.length > 128) {
    return fail(res, 400, 'Enter your current password and a new password of 10–128 characters.');
  }
  if (!checkPasswordAttempts(req.user.user_id)) return fail(res, 429, 'Too many password attempts. Try later.');
  const [[user]] = await db.query('SELECT password_hash,session_version FROM users WHERE user_id=?', [req.user.user_id]);
  if(user && Number(user.session_version)!==req.sessionVersion)return fail(res,401,'Please log in again.');
  if (!user || !await verifyPassword(current, user.password_hash)) {
    failedPassword(req.user.user_id);
    return fail(res, 403, 'Current password is incorrect.');
  }
  if (await verifyPassword(next, user.password_hash)) return fail(res, 400, 'New password must differ from the current password.');
  const hash = await hashPassword(next);
  // Condition prevents overwriting a password if it was changed in another session.
  const [result] = await db.query(`UPDATE users SET password_hash=?, session_version=session_version+1
    WHERE user_id=? AND password_hash=? AND session_version=?`, [hash, req.user.user_id, user.password_hash,user.session_version]);
  if (!result.affectedRows) return fail(res, 409, 'Password changed in another session. Sign in again.');
  setSession(req, res, req.user.user_id, Number(user.session_version)+1);
  passwordAttempts.delete(String(req.user.user_id));
  res.json({ ok: true });
}));

router.get('/avatar', asyncRoute(async (req, res) => {
  const [[row]] = await db.query('SELECT avatar_filename FROM users WHERE user_id=?', [req.user.user_id]);
  if (!row || !safeAvatarName(row.avatar_filename)) return fail(res, 404, 'No profile photo uploaded.');
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.type('image/jpeg');
  res.sendFile(path.join(avatarDir, row.avatar_filename), error => { if(error && !res.headersSent) res.status(404).end(); });
}));

async function replaceAvatar(userId,filename){
  const c=await db.getConnection();
  try{await c.beginTransaction();const [[old]]=await c.query('SELECT avatar_filename FROM users WHERE user_id=? FOR UPDATE',[userId]);
    if(!old)throw new Error('Account not found.');
    await c.query('UPDATE users SET avatar_filename=? WHERE user_id=?',[filename,userId]);
    await c.commit();return old.avatar_filename;
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}

router.post('/avatar', asyncRoute(async (req, res) => {
  const data = req.body?.image_data;
  if (typeof data !== 'string' || data.length > 550000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)) {
    return fail(res, 400, 'Upload a JPG, PNG or WebP photo (maximum 5 MB before resizing).');
  }
  const buffer = Buffer.from(data.slice('data:image/jpeg;base64,'.length), 'base64');
  if (buffer.length < 100 || buffer.length > 250000 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff ||
      buffer[buffer.length-2] !== 0xff || buffer[buffer.length-1] !== 0xd9) {
    return fail(res, 400, 'Invalid or oversized profile image.');
  }
  const filename = `${randomUUID()}.jpg`;
  await mkdir(avatarDir, { recursive: true, mode: 0o700 });
  const file = path.join(avatarDir, filename);
  await writeFile(file, buffer, { flag:'wx', mode:0o600 });
  try {
    const old=await replaceAvatar(req.user.user_id,filename);
    if (safeAvatarName(old)) await unlink(path.join(avatarDir, old)).catch(()=>{});
  } catch (error) { await unlink(file).catch(()=>{}); throw error; }
  res.json({ ok: true, has_avatar: true });
}));

router.delete('/avatar', asyncRoute(async (req, res) => {
  const old=await replaceAvatar(req.user.user_id,null);
  if (safeAvatarName(old)) await unlink(path.join(avatarDir, old)).catch(()=>{});
  res.json({ ok: true, has_avatar: false });
}));

// Profile items are explicitly selected public-facing portfolio entries, not live research records.
const types=['publication','project','achievement','other'];
function itemValues(body){
 const type=body.item_type,title=String(body.title||'').trim(),description=String(body.description||'').trim(),url=String(body.visit_url||'').trim();
 if(!types.includes(type)||!title||title.length>250||description.length>3000||url.length>1000)return null;
 if(type==='publication'&&!url)return null;
 if(url){try{const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password)return null;}catch{return null;}}
 return [type,title,description||null,url||null];
}
async function items(userId){const [rows]=await db.query('SELECT item_id,item_type,title,description,visit_url FROM profile_items WHERE user_id=? ORDER BY item_type,item_id DESC',[userId]);return rows;}
router.get('/items',asyncRoute(async(req,res)=>res.json({items:await items(req.user.user_id)})));
router.post('/items',asyncRoute(async(req,res)=>{const v=itemValues(req.body);if(!v)return fail(res,400,'Enter a valid title and HTTP(S) link (required for publications).');await db.query('INSERT INTO profile_items (user_id,item_type,title,description,visit_url) VALUES (?,?,?,?,?)',[req.user.user_id,...v]);res.status(201).json({ok:true});}));
router.patch('/items/:itemId',asyncRoute(async(req,res)=>{const v=itemValues(req.body);if(!id(req.params.itemId)||!v)return fail(res,400,'Invalid portfolio entry.');const [r]=await db.query('UPDATE profile_items SET item_type=?,title=?,description=?,visit_url=? WHERE item_id=? AND user_id=?',[...v,req.params.itemId,req.user.user_id]);if(!r.affectedRows)return fail(res,404,'Entry not found.');res.json({ok:true});}));
router.delete('/items/:itemId',asyncRoute(async(req,res)=>{if(!id(req.params.itemId))return fail(res,400,'Invalid portfolio entry.');const [r]=await db.query('DELETE FROM profile_items WHERE item_id=? AND user_id=?',[req.params.itemId,req.user.user_id]);if(!r.affectedRows)return fail(res,404,'Entry not found.');res.json({ok:true});}));
async function teammate(req){if(!id(req.params.projectId)||!id(req.params.userId))return null;const [rows]=await db.query(`SELECT u.user_id,u.full_name,u.institution,u.department,u.academic_title,u.research_interests,u.bio,u.avatar_filename FROM users u JOIN project_members m ON m.user_id=u.user_id JOIN project_members viewer ON viewer.project_id=m.project_id WHERE m.project_id=? AND m.user_id=? AND viewer.user_id=? AND m.member_status='active' AND viewer.member_status='active' AND u.account_status='active'`,[req.params.projectId,req.params.userId,req.user.user_id]);return rows[0];}
router.get('/team/:projectId/:userId',asyncRoute(async(req,res)=>{const row=await teammate(req);if(!row)return fail(res,403,'Profile is restricted to current team members.');const {avatar_filename,...profile}=row;res.json({profile:{...profile,has_avatar:Boolean(avatar_filename)},items:await items(row.user_id)});}));
router.get('/team/:projectId/:userId/avatar',asyncRoute(async(req,res)=>{const row=await teammate(req);if(!row||!safeAvatarName(row.avatar_filename))return fail(res,404,'Profile photo unavailable.');res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});res.type('image/jpeg');res.sendFile(path.join(avatarDir,row.avatar_filename),err=>{if(err&&!res.headersSent)res.status(404).end();});}));
export default router;
