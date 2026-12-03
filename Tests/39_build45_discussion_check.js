const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const {resolveMentions}=await import('../Modules/Discussion/Backend/mentions.js');
const members=[{user_id:1,full_name:'Alex'},{user_id:2,full_name:'Dr. Rahman'},{user_id:3,full_name:'Dr. Rahman'},{user_id:4,full_name:'New [Name]'}];
assert.deepEqual(resolveMentions('@[fake](2) @[Dr. Rahman](2) @[Other](99) @[Alex](1)',members,1),{content:'@[Dr. Rahman](2) @[Dr. Rahman](2) @Other @Alex',recipients:['2']});
assert.deepEqual(resolveMentions('@[Dr. Rahman](2) @[Dr. Rahman](3) @[old](4)',members,1),{content:'@[Dr. Rahman](2) @[Dr. Rahman](3) @[New  Name](4)',recipients:['2','3','4']});
assert.deepEqual(resolveMentions('Normal email: hello@example.com and @plain name',members,1),{content:'Normal email: hello@example.com and @plain name',recipients:[]});
const routes=read('Modules/Discussion/Backend/messagesRoutes.js'),app=require('./Fixtures/R3_frontend_sources.cjs')(path.resolve(__dirname,'..'));
assert.ok(routes.includes('lockProjectAccess'));assert.ok(routes.includes("m.member_status='active' AND u.account_status='active'"));assert.ok(routes.includes('for(const recipient of resolved.recipients)'));assert.ok(routes.includes('You were mentioned in a team discussion.'));assert.equal((routes.match(/INSERT INTO notifications/g)||[]).length,1);
assert.ok(read('Modules/Team_Management/Backend/projectMembershipRoutes.js').includes('SHA2(u.avatar_filename,256) AS avatar_revision'));
assert.ok(app.includes('memberAvatar(sender)'));assert.ok(app.includes('encodeMentions(input.value.trim(),mentionSelections)'));assert.ok(app.includes("message==='You were mentioned in a team discussion.'?'discussion'"));assert.ok(read('Frontend/app.html').includes('/feature/Discussion/discussion45.css'));
console.log('PASS: team-scoped mention resolution, ID deduplication, self/outsider exclusion, duplicate-name disambiguation, avatar revision, notification and discussion wiring. No live DB writes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
