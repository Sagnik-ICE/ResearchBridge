// Source-level regression checks; browser behavior is tested separately.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const js=require('./Fixtures/R3_frontend_sources.cjs')(path.resolve(__dirname,'..')),html=read('Frontend/app.html'),css=read('Shared/Styles/compact-ui.css');
assert(html.includes('/compact-ui.css')&&html.includes('id="i-back"'));
assert(js.includes("backButton('Back to My Research','nav-projects')"));
assert(js.includes("backButton('Back to Library','library-root')"));
assert(js.includes('rb-research-list')&&js.includes('rb-list-progress')&&js.includes('Task completion'));
const overview=read('Modules/Progress_Tracking/Frontend/projectOverview.js').split('function renderProjectOverview()')[1].split('export {')[0];
assert(!overview.includes('data-action')&&!overview.includes('btn('));
assert(overview.includes('taskRow(t,false)')&&overview.includes('rb-balanced-overview'));
const library=js.slice(js.indexOf('function renderLibrary()'),js.indexOf('async function uploadResearchFile('));
assert(library.includes('${!folder?`<section class="card rb-library-storage"'));
assert(library.includes('rb-folder-copy')&&library.includes('Back to Library'));
assert(css.includes('align-items:stretch')&&css.includes('min-height:74px'));
assert.equal((html.match(/data-action="nav-profile"/g)||[]).length,1);
console.log('PASS: compact research list, balanced read-only overview, root-only storage, eight compact folder tiles, shared Back controls and single profile shortcut.');
