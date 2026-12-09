// Route inventory captured from the verified Build 4.8.1 baseline. No server or database writes.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const expected = {
  "auth": [
    "POST /register",
    "POST /login",
    "GET /me",
    "POST /logout"
  ],
  "projects": [
    "GET /",
    "POST /",
    "GET /:projectId",
    "PATCH /:projectId",
    "PATCH /:projectId/status",
    "DELETE /:projectId",
    "GET /:projectId/members",
    "POST /:projectId/invitations",
    "PATCH /:projectId/members/:userId",
    "POST /:projectId/leave",
    "DELETE /:projectId/members/:userId",
    "POST /:projectId/transfer-owner"
  ],
  "invitations": [
    "GET /",
    "POST /:invitationId/respond"
  ],
  "tasks": [
    "GET /mine",
    "GET /:projectId",
    "POST /:projectId",
    "PATCH /:projectId/:taskId",
    "DELETE /:projectId/:taskId",
    "GET /:projectId/:taskId/submissions",
    "POST /:projectId/:taskId/submissions",
    "POST /:projectId/:taskId/submissions/:submissionId/review"
  ],
  "messages": [
    "GET /:projectId",
    "POST /:projectId",
    "PATCH /:projectId/:messageId",
    "DELETE /:projectId/:messageId"
  ],
  "dashboard": [
    "GET /",
    "GET /notifications",
    "PATCH /notifications/read-all",
    "PATCH /notifications/:notificationId/read"
  ],
  "profile": [
    "GET /",
    "PATCH /",
    "DELETE /",
    "POST /password",
    "GET /avatar",
    "POST /avatar",
    "DELETE /avatar",
    "GET /items",
    "POST /items",
    "PATCH /items/:itemId",
    "DELETE /items/:itemId",
    "GET /team/:projectId/:userId",
    "GET /team/:projectId/:userId/avatar"
  ],
  "library": [
    "GET /:projectId",
    "POST /:projectId/files",
    "GET /:projectId/files/:fileId/download",
    "DELETE /:projectId/files/:fileId",
    "POST /:projectId/papers",
    "PATCH /:projectId/papers/:paperId",
    "DELETE /:projectId/papers/:paperId"
  ],
  "planning": [
    "GET /:projectId/meetings",
    "GET /:projectId",
    "GET /",
    "POST /:projectId/milestones",
    "PATCH /:projectId/milestones/:milestoneId",
    "DELETE /:projectId/milestones/:milestoneId",
    "POST /:projectId/updates",
    "PATCH /:projectId/updates/:updateId",
    "DELETE /:projectId/updates/:updateId",
    "POST /:projectId/updates/:updateId/review",
    "POST /:projectId/meetings",
    "PATCH /:projectId/meetings/:meetingId",
    "DELETE /:projectId/meetings/:meetingId"
  ],
  "team": [
    "GET /mine",
    "GET /:projectId",
    "PUT /:projectId/access",
    "DELETE /:projectId/access",
    "POST /join",
    "POST /:projectId/requests/:userId",
    "POST /:projectId/invitations",
    "POST /:projectId/direct"
  ]
};
expected.ai = ["POST /:projectId/chat", "POST /:projectId/papers", "GET /:projectId/history", "PUT /:projectId/history"];
const modules = {
  "ai": "../Modules/AI_Assistant/Backend/aiRoutes.js",
  "auth": "../Modules/Authentication/Backend/authRoutes.js",
  "projects": "../Modules/Research_Projects/Backend/projectRoutes.js",
  "invitations": "../Modules/Invitations/Backend/invitationsRoutes.js",
  "tasks": "../Modules/Task_Management/Backend/tasksRoutes.js",
  "messages": "../Modules/Discussion/Backend/messagesRoutes.js",
  "dashboard": "../Modules/Dashboard/Backend/dashboardRoutes.js",
  "profile": "../Modules/Profile/Backend/profileRoutes.js",
  "library": "../Modules/Research_Library/Backend/libraryRoutes.js",
  "planning": "../Modules/Progress_Tracking/Backend/planningRoutes.js",
  "team": "../Modules/Team_Management/Backend/teamRoutes.js"
};
let total=0;
for (const [name, file] of Object.entries(modules)) {
  const {default: router} = await import(file);
  const actual = router.stack.flatMap(s => Object.keys(s.route.methods).map(m => `${m.toUpperCase()} ${s.route.path}`));
  assert.deepEqual(actual, expected[name], name);
  total += actual.length;
}
const server = await fs.readFile(new URL('../Core/Server/server.js',import.meta.url),'utf8');
assert(server.includes("app.get('/api/health'"));
assert(server.includes("path.resolve(here, '../../Frontend')"));
assert(server.includes('express.static(frontend,'));
assert.equal(total,79);
assert(server.includes("app.use('/api/ai', requireUser, aiRoutes)"));
console.log('PASS | 75 original feature endpoints, 4 AI endpoints and health; original methods and paths unchanged.');
