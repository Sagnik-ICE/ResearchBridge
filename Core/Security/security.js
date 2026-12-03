import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from '../Database_Connection/db.js';

const scrypt = promisify(scryptCallback);
const cookieName = 'rb_tab_session';
const lifespan = 8 * 60 * 60 * 1000;
// Ephemeral sessions: restarting the backend invalidates all existing sessions.
const activeSessions = new Map();
const validTab = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const cookiePath = req => `/api/tab/${req.tabId}`;


function secret() {
  const value = process.env.AUTH_SECRET || '';
  if (value.length < 48 || value === 'REPLACE_WITH_RANDOM_LONG_SECRET') {
    throw new Error('Set AUTH_SECRET (at least 48 random characters) in Backend/.env');
  }
  return value;
}
export function checkSecret() { secret(); }

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const value = await scrypt(password, salt, 64);
  return `scrypt:${salt}:${value.toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length > 128) return false;
  const [algorithm, salt, original] = String(stored || '').split(':');
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(original || '')) return false;
  const computed = await scrypt(password, salt, 64);
  return timingSafeEqual(computed, Buffer.from(original, 'hex'));
}
function signature(data) { return createHmac('sha256', secret()).update(data).digest('base64url'); }
function issueToken(userId, sessionVersion, tabId) {
  const payload = Buffer.from(JSON.stringify({ userId: String(userId), sessionVersion, tabId, nonce: randomBytes(16).toString('hex'), expires: Date.now() + lifespan })).toString('base64url');
  return `${payload}.${signature(payload)}`;
}
function readToken(value) {
  if (!value || value.length > 2048) return null;
  const [payload, hmac, extra] = value.split('.');
  if (!payload || !hmac || extra || !/^[A-Za-z0-9_-]{43}$/.test(hmac)) return null;
  const expected = signature(payload);
  if (hmac.length !== expected.length || !timingSafeEqual(Buffer.from(hmac), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!/^[1-9]\d*$/.test(data.userId || '') || !Number.isFinite(data.expires) || data.expires < Date.now()) return null;
    return { userId: data.userId, sessionVersion: Number(data.sessionVersion ?? 1), tabId: data.tabId, expires: data.expires };
  } catch { return null; }
}
function getCookie(req) {
  const text = req.headers.cookie || '';
  for (const part of text.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === cookieName) return value.join('=');
  }
  return null;
}
export function setSession(req, res, userId, sessionVersion = 1) {
  if (!validTab(req.tabId)) throw new Error('Missing tab session scope.');
  const now = Date.now();
  for (const [tab, session] of activeSessions) if (session.expires <= now) activeSessions.delete(tab);
  const token = issueToken(userId, sessionVersion, req.tabId);
  activeSessions.set(req.tabId, { token, userId: String(userId), expires: now + lifespan });
  // Session cookie (no Max-Age or Expires). Separate cookie path for each tab.
  res.cookie(cookieName, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: cookiePath(req)
  });
}
export function revokeUserSessions(userId) {
  for (const [tab, session] of activeSessions) {
    if (session.userId === String(userId)) activeSessions.delete(tab);
  }
}
export function clearSession(req, res) {
  const value = getCookie(req);
  if (validTab(req.tabId) && value && activeSessions.get(req.tabId)?.token === value) {
    activeSessions.delete(req.tabId);
  }
  res.clearCookie(cookieName, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: cookiePath(req) });
}
export async function requireUser(req, res, next) {
  try {
    const value = getCookie(req);
    const id = readToken(value);
    const session = activeSessions.get(req.tabId);
    if (!validTab(req.tabId) || !id || id.tabId !== req.tabId || !session || session.token !== value || session.expires <= Date.now()) return res.status(401).json({ error: 'Please log in.' });
    const [rows] = await db.query('SELECT user_id, full_name, email, account_status, session_version, avatar_filename FROM users WHERE user_id = ?', [id.userId]);
    if (activeSessions.get(req.tabId)?.token !== value || !rows.length || rows[0].account_status !== 'active' || Number(rows[0].session_version) !== id.sessionVersion) return res.status(401).json({ error: 'Please log in again.' });
    req.sessionVersion = id.sessionVersion;
    req.user = { user_id: rows[0].user_id, full_name: rows[0].full_name, email: rows[0].email, account_status: rows[0].account_status, has_avatar: Boolean(rows[0].avatar_filename) };
    next();
  } catch (error) { next(error); }
}
