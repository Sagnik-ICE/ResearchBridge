const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'Frontend');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = read('app.html'), login = read('../Modules/Authentication/Frontend/index.html'), js = require('./Fixtures/R3_frontend_sources.cjs')(path.resolve(root,'..'));
assert(!app.includes('Workspace /') && !js.includes('Workspace /'));
assert(js.includes('My Research / ${state.project?.title'));
assert(app.includes('/assets/researchbridge-mark.png'));
assert(login.includes('/assets/researchbridge-logo.png'));
for (const html of [app, login]) {
  assert(html.includes('/assets/researchbridge-favicon.png'));
  assert(html.includes('/branding38.css'));
}
for (const file of ['researchbridge-mark.png','researchbridge-logo.png','researchbridge-favicon.png']) {
  const data=fs.readFileSync(path.join(root,'../Shared/Assets',file));
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
}
console.log('PASS: breadcrumb labels, project context, approved logo assets, login/sidebar branding and favicon.');
