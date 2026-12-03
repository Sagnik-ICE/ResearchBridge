import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { db } from '../../../Core/Database_Connection/db.js';
import { hashPassword, verifyPassword, setSession, clearSession, requireUser } from '../../../Core/Security/security.js';
import { asyncRoute, fail, text } from '../../../Core/Middleware/shared.js';

const router = Router();
const attempts = new Map();
const PERIOD = 15 * 60 * 1000;
function loginLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  for(const [ip,entry] of attempts) if(now-entry.first>PERIOD) attempts.delete(ip);
  const current = attempts.get(key);
  if (current && now - current.first < PERIOD && current.count >= 15) return fail(res, 429, 'Too many attempts. Try again later.');
  if (!current || now - current.first > PERIOD) attempts.set(key, { first: now, count: 1 });
  else current.count++;
  next();
}

router.post('/register', loginLimit, asyncRoute(async (req, res) => {
  const fullName = text(req.body.full_name, 120);
  const email = text(req.body.email, 190).toLowerCase();
  const password = req.body.password;
  if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 10 || password.length > 128) {
    return fail(res, 400, 'Enter a name, valid email, and password of at least 10 characters.');
  }
  const institution=text(req.body.institution,180), department=text(req.body.department,180), academicTitle=text(req.body.academic_title,120);
  if(!institution||!department||!academicTitle)return fail(res,400,'Institution, department/field and position are required.');
  const hash = await hashPassword(password);
  try {
    const [result] = await db.query('INSERT INTO users (full_name,email,password_hash,institution,department,academic_title) VALUES (?,?,?,?,?,?)', [fullName,email,hash,institution,department,academicTitle]);
    setSession(req, res, result.insertId);
    res.status(201).json({ user: { user_id: result.insertId, full_name: fullName, email } });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return fail(res, 409, 'This email is already registered.');
    throw error;
  }
}));

router.post('/login', loginLimit, asyncRoute(async (req, res) => {
  const email = text(req.body.email, 190).toLowerCase();
  const password = req.body.password;
  if (!email || typeof password !== 'string' || password.length>128) return fail(res, 400, 'Enter email and password.');
  const [rows] = await db.query('SELECT user_id, full_name, email, password_hash, account_status, session_version FROM users WHERE email = ?', [email]);
  if (!rows.length || !await verifyPassword(password, rows[0].password_hash) || rows[0].account_status !== 'active') {
    return fail(res, 401, 'Incorrect email or password.');
  }
  setSession(req, res, rows[0].user_id, rows[0].session_version);
  res.json({ user: { user_id: rows[0].user_id, full_name: rows[0].full_name, email } });
}));
router.get('/me', requireUser, (req, res) => res.json({ user: req.user }));
router.post('/logout', (req, res) => { clearSession(req, res); res.json({ ok: true }); });
export default router;
