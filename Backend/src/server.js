import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { checkSecret, requireUser } from './security.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import invitationRoutes from './routes/invitations.js';
import taskRoutes from './routes/tasks.js';
import messageRoutes from './routes/messages.js';
import dashboardRoutes from './routes/dashboard.js';
import profileRoutes from './routes/profile.js';
import libraryRoutes from './routes/library.js';
import planningRoutes from './routes/planning.js';
import teamRoutes from './routes/team.js';

checkSecret();
const app = express();
app.disable('x-powered-by');
app.use('/api', (req,res,next)=>{res.set('Cache-Control','private, no-store');next();});
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');next();});
app.use(express.json({ limit: '800kb' })); // Avatar images are capped separately in the profile route.
app.use((req, res, next) => {
  // Browser requests must originate from this website, not a third-party page.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin) {
      try { const parsed = new URL(origin); if (!['http:','https:'].includes(parsed.protocol) || parsed.host !== host || parsed.origin !== origin) return res.status(403).json({ error: 'Invalid request origin.' }); }
      catch { return res.status(403).json({ error: 'Invalid request origin.' }); }
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Cross-site requests are not allowed.' });
  }
  if (req.is('application/json') && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))) return res.status(400).json({error:'Expected a JSON object.'});
  req.body = req.body || {};
  next();
});
app.get('/api/health', async (req, res, next) => {
  try { await db.query('SELECT 1'); res.json({ status: 'ok', database: 'connected' }); }
  catch (error) { next(error); }
});
app.use('/api/auth', authRoutes);
app.use('/api/projects', requireUser, projectRoutes);
app.use('/api/invitations', requireUser, invitationRoutes);
app.use('/api/tasks', requireUser, taskRoutes);
app.use('/api/messages', requireUser, messageRoutes);
app.use('/api/dashboard', requireUser, dashboardRoutes);
app.use('/api/profile', requireUser, profileRoutes);
app.use('/api/library', requireUser, libraryRoutes);
app.use('/api/planning', requireUser, planningRoutes);
app.use('/api/team', requireUser, teamRoutes);
const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '../../Frontend');
app.use(express.static(frontend, { index: 'index.html', dotfiles: 'ignore' }));
app.get('/app', (req, res) => res.sendFile(path.join(frontend, 'app.html')));
app.use((req, res) => res.status(404).json({ error: 'Page or API not found.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') return res.status(400).json({error:'Invalid JSON request.'});
  if (error.type === 'entity.too.large') return res.status(413).json({error:'Request is too large.'});
  console.error(`[${new Date().toISOString()}]`, error.code || error.message, error.sqlMessage || '');
  // A Build 1 database requires the one-time Build 3 progress-review migration.
  const missingReviewField = error.code === 'ER_BAD_FIELD_ERROR' &&
    /(?:review_status|reviewed_by|reviewed_at|feedback)/i.test(error.sqlMessage || '');
  if (req.path.startsWith('/api/planning/') && missingReviewField) {
    return res.status(503).json({ error: 'Planning database fields are missing. Back up MySQL and consult the archived 02_progress_review.sql migration.' });
  }
  if (error.code === 'ER_BAD_FIELD_ERROR' && /(?:category|meeting_location|agenda)/i.test(error.sqlMessage || '') && /\/api\/(tasks|planning)/.test(req.path)) {
    return res.status(503).json({ error: 'Database fields are missing. Back up MySQL and consult the archived 03_workflow_simplification.sql migration.' });
  }
  if(error.code==='ER_NO_SUCH_TABLE' && /team_access|team_join_requests|profile_items/.test(error.sqlMessage||'')) return res.status(503).json({error:'Team/profile tables are missing. Back up MySQL and consult the archived 05_team_profiles.sql migration.'});
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'This record already exists.' });
  if (error.code?.startsWith('ER_ROW_IS_REFERENCED') || error.code === 'ER_NO_REFERENCED_ROW_2') return res.status(409).json({ error: 'This action conflicts with related records.' });
  if (['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(error.code)) return res.status(409).json({error:'Another update is in progress. Refresh and retry.'});
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
const port = Number(process.env.PORT || 3000);
try {
  await db.query('SELECT 1');
  app.listen(port, () => console.log(`ResearchBridge ready at http://localhost:${port}`));
} catch (error) {
  console.error('Could not connect to researchbridge MySQL database:', error.message);
  process.exit(1);
}
