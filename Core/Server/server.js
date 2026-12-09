import { express } from '../../Backend/src/runtimeDependencies.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../Database_Connection/db.js';
import { accountDeletionEpoch } from '../Middleware/shared.js';
import { checkSecret, requireUser } from '../Security/security.js';
import authRoutes from '../../Modules/Authentication/Backend/authRoutes.js';
import projectRoutes from '../../Modules/Research_Projects/Backend/projectRoutes.js';
import invitationRoutes from '../../Modules/Invitations/Backend/invitationsRoutes.js';
import taskRoutes from '../../Modules/Task_Management/Backend/tasksRoutes.js';
import messageRoutes from '../../Modules/Discussion/Backend/messagesRoutes.js';
import dashboardRoutes from '../../Modules/Dashboard/Backend/dashboardRoutes.js';
import profileRoutes from '../../Modules/Profile/Backend/profileRoutes.js';
import libraryRoutes from '../../Modules/Research_Library/Backend/libraryRoutes.js';
import planningRoutes from '../../Modules/Progress_Tracking/Backend/planningRoutes.js';
import teamRoutes from '../../Modules/Team_Management/Backend/teamRoutes.js';
import aiRoutes from '../../Modules/AI_Assistant/Backend/aiRoutes.js';

checkSecret();
const app = express();
app.disable('x-powered-by');
// Every authenticated request is scoped to its browser tab, including image and download URLs.
app.use('/api', (req,res,next)=>{res.set('Cache-Control','private, no-store');next();});
app.use((req,res,next)=>{
  res.set('Referrer-Policy','no-referrer');
  const match = /^\/api\/tab\/([a-f0-9]{32})(\/[^?]*)(\?.*)?$/.exec(req.url);
  if (match) {
    req.tabId = match[1];
    req.accountDeletionEpoch = accountDeletionEpoch();
    req.url = '/api' + match[2] + (match[3] || '');
  } else if (/^\/api(?:\/|$)/i.test(req.path) && req.path !== '/api/health') {
    return res.status(401).json({error:'Open ResearchBridge and sign in in this tab.'});
  }
  next();
});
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
app.use('/api/ai', requireUser, aiRoutes);
const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '../../Frontend');
// Only the public Frontend subfolder of each named feature is served.
const publicFeatures = ["Dashboard","Research_Projects","Progress_Tracking","Profile","Authentication","Invitations","Team_Management","Task_Management","Discussion","Meetings","Research_Library","Notifications","AI_Assistant"];
const publicOptions = { index:false, dotfiles:'ignore', setHeaders(res,file){if(/\.(?:html|js|css)$/i.test(file))res.set('Cache-Control','no-cache');} };
for(const feature of publicFeatures){
  app.use('/feature/'+feature,express.static(path.resolve(here,'../../Modules',feature,'Frontend'),publicOptions));
}
// Public shared files are explicitly mapped; backend utilities remain private.
const sharedRoot = path.resolve(here, '../../Shared');
const sharedFiles = {
  '/shared/ui.js': 'Components/ui.js',
  '/shared/workspace.js': 'Workspace/workspace.js',
  '/shared/workspaceEvents.js': 'Workspace/workspaceEvents.js',
  '/shared/workspaceState.js': 'Workspace/workspaceState.js',
  '/js/api.js': 'Utilities/api.js',
  '/branding38.css': 'Styles/branding38.css',
  '/collaboration-ui.css': 'Styles/collaboration-ui.css',
  '/compact-ui.css': 'Styles/compact-ui.css',
  '/pro-ui.css': 'Styles/pro-ui.css',
  '/professional35.css': 'Styles/professional35.css',
  '/professional36.css': 'Styles/professional36.css',
  '/refined-ui.css': 'Styles/refined-ui.css',
  '/styles.css': 'Styles/styles.css',
  '/assets/researchbridge-favicon.png': 'Assets/researchbridge-favicon.png',
  '/assets/researchbridge-logo.png': 'Assets/researchbridge-logo.png',
  '/assets/researchbridge-mark.png': 'Assets/researchbridge-mark.png',
};
for (const [url, relativeFile] of Object.entries(sharedFiles)) {
  app.get(url, (req,res) => {
    if (/\.(?:js|css)$/i.test(relativeFile)) res.set('Cache-Control','no-cache');
    res.sendFile(path.join(sharedRoot, relativeFile));
  });
}
app.get(['/', '/index.html'],(req,res)=>{res.set('Cache-Control','no-cache');res.sendFile(path.resolve(here,'../../Modules/Authentication/Frontend/index.html'));});
app.use(express.static(frontend, { index: 'index.html', dotfiles: 'ignore', setHeaders(res,file){if(/\.(?:html|js)$/i.test(file))res.set('Cache-Control','no-cache');} }));
app.get('/app', (req, res) => {res.set('Cache-Control','no-cache');res.sendFile(path.join(frontend, 'app.html'));});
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
