// No live database or installed backend packages required. Mock the DB dependency only.
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const uri=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
(async()=>{
 const db=globalThis.__rb41Db={query:async()=>{throw Error('Unexpected DB query');}};
 const shared=await import(uri(read('Core/Middleware/shared.js').replace("import { db } from '../Database_Connection/db.js';",'const db=globalThis.__rb41Db;').replace("export { date } from '../../Shared/Utilities/dates.js';",'export { date } from '+JSON.stringify(uri(read('Shared/Utilities/dates.js')))+';')));
 let calls=[];const project={project_id:10,owner_id:1,project_status:'active',title:'Test'};
 const con=(p,m)=>({query:async(sql,params)=>{calls.push(sql);assert(sql.includes('FOR UPDATE'));return [[sql.includes('FROM research_projects')?p:m]];}});
 assert.equal((await shared.lockProjectAccess(con(project,{project_role:'owner',member_status:'active'}),10,1,['owner'])).project_role,'owner');
 assert(calls[0].includes('research_projects')&&calls[1].includes('project_members'));
 assert.equal(await shared.lockProjectAccess(con(project,{project_role:'owner',member_status:'active'}),10,2,['owner']),null);
 assert.equal(await shared.lockProjectAccess(con(project,{project_role:'member',member_status:'removed'}),10,2),null);
 assert.equal(await shared.lockProjectAccess(con({...project,project_status:'archived'},null),10,1),null);
 assert(await shared.lockProjectAccess(con({...project,project_status:'archived'},{project_role:'owner',member_status:'active'}),10,1,['owner'],false));
 assert.equal(await shared.lockProjectAccess(con(project,{project_role:'member',member_status:'active'}),10,2,['owner','supervisor']),null);
 assert.equal(shared.date('2028-02-29'),'2028-02-29');assert.equal(shared.date('2026-02-29'),'invalid');
 const sec=await import(uri(read('Core/Security/security.js').replace("import { db } from '../Database_Connection/db.js';",'const db=globalThis.__rb41Db;')));
 process.env.AUTH_SECRET='test-only-secret-'.repeat(4);
 const hash=await sec.hashPassword('TestPassword1!');assert(await sec.verifyPassword('TestPassword1!',hash));assert(!await sec.verifyPassword('wrong',hash));assert(!await sec.verifyPassword('x'.repeat(129),hash));
 const tabId='a'.repeat(32);let cookie;sec.setSession({tabId},{cookie:(_n,v)=>cookie=v},1,2);
 const response=()=>({statusCode:200,status(n){this.statusCode=n;return this;},json(v){this.data=v;return this;}});
 let ok=false;db.query=async()=>[[{user_id:1,full_name:'Test',account_status:'active',session_version:2}]];
 await sec.requireUser({tabId,headers:{cookie:'rb_tab_session='+cookie}},response(),err=>{if(err)throw err;ok=true;});assert(ok);
 for(const bad of [cookie.split('.')[0]+'.'+'é'.repeat(43),cookie+'x']){const r=response();await sec.requireUser({tabId,headers:{cookie:'rb_tab_session='+bad}},r,err=>{throw err||Error('Unexpected authorization');});assert.equal(r.statusCode,401);}
 db.query=async()=>[[{user_id:1,account_status:'active',session_version:3}]];let r=response();await sec.requireUser({tabId,headers:{cookie:'rb_tab_session='+cookie}},r,err=>{throw err||Error('Unexpected authorization');});assert.equal(r.statusCode,401);
 // Route wiring and regression guards (source checks, not live SQL execution).
 for(const file of ["Modules/Research_Projects/Backend/projectRoutes.js", "Modules/Task_Management/Backend/tasksRoutes.js", "Modules/Discussion/Backend/messagesRoutes.js", "Modules/Research_Library/Backend/libraryRoutes.js", "Modules/Progress_Tracking/Backend/planningRoutes.js", "Modules/Invitations/Backend/invitationsRoutes.js"])assert(read(file).includes('lockProjectAccess'));
 const tasks=read('Modules/Task_Management/Backend/tasksRoutes.js');assert(!tasks.includes('LIMIT 200'));assert(tasks.includes("rows[0].task_status==='cancelled'"));
 const team=read('Modules/Team_Management/Backend/teamRoutes.js');assert(team.includes("invitation_status='cancelled'"));
 const profile=read('Modules/Profile/Backend/profileRoutes.js');assert(profile.includes('AND session_version=?'));assert(profile.includes('await replaceAvatar'));
 const app=require('./Fixtures/R3_frontend_sources.cjs')(path.resolve(__dirname,'..'));assert(app.includes("state.projectId!==requestProject"));assert(app.includes('restore archived research before removing files'));
 console.log('PASS: mocked transaction access checks, owner/archive/member rules, password hashing, invalid and revoked sessions, calendar dates, and Build 4.1 route wiring.');
})().catch(e=>{console.error(e);process.exitCode=1;});
