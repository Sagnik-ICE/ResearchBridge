// Build 4.5 — live HTTP + MySQL acceptance in an isolated disposable schema.
// Run from Backend. No production records, uploads or configuration are modified.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import net from 'node:net';
const backend=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.dirname(backend);
import schemaBuilder from './schema.cjs';
// The released verification SQL is line-delimited, with DELIMITER blocks for routines.
// Never execute its CREATE DATABASE or USE directives. All remaining statements are allowlisted.
function parseSchema(sql) {
  let delimiter=';', buf='', result=[];
  for(const raw of sql.split(/\r?\n/)) {
    const line=raw.trim();
    if(!line||line.startsWith('--'))continue;
    if(/^DELIMITER\s+/i.test(line)){assert(!buf.trim());delimiter=line.split(/\s+/)[1];continue;}
    buf+=raw+'\n';
    if(!line.endsWith(delimiter))continue;
    const s=buf.trim().slice(0,-delimiter.length).trim();buf='';
    if(/^SELECT COUNT\(\*\) AS total_tables FROM information_schema\.TABLES WHERE TABLE_SCHEMA=DATABASE\(\) AND TABLE_TYPE='BASE TABLE'$/i.test(s)||/^SELECT COUNT\(\*\) AS total_foreign_keys FROM information_schema\.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE\(\)$/i.test(s))continue;
    if(/^CREATE DATABASE researchbridge_verify\s+CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci$/i.test(s)||/^USE researchbridge_verify$/i.test(s))continue;
    assert(/^(CREATE TABLE IF NOT EXISTS \w+\s*\(|CREATE OR REPLACE VIEW \w+ AS\b|DROP PROCEDURE IF EXISTS GetResearchTaskSummary$|CREATE PROCEDURE GetResearchTaskSummary\(|DROP TRIGGER IF EXISTS trg_approve_all_assignees$|CREATE TRIGGER trg_approve_all_assignees\b)/i.test(s),'Unexpected statement in test schema: '+s.slice(0,120));
    assert(!/\bresearchbridge(?:_verify)?\s*\./i.test(s),'Qualified application schema is forbidden');
    result.push(s);
  }
  assert(!buf.trim(),'Unterminated schema SQL');
  assert.equal(result.filter(s=>/^CREATE TABLE/i.test(s)).length,19);
  assert.equal(result.filter(s=>/^CREATE OR REPLACE VIEW/i.test(s)).length,2);
  assert.equal(result.filter(s=>/^CREATE PROCEDURE/i.test(s)).length,1);
  assert.equal(result.filter(s=>/^CREATE TRIGGER/i.test(s)).length,1);
  return result;
}
const statements=parseSchema(schemaBuilder.buildSchema('researchbridge_verify'));
if(process.argv.includes('--self-test')) {
  console.log(`PASS | isolated schema parser | ${statements.length} allowed statements; no CREATE DATABASE/USE from source`);
  process.exit(0);
}
const {default:dotenv}=await import('dotenv');
const {default:mysql}=await import('mysql2/promise');
const config=dotenv.parse(await fs.readFile(path.join(backend,'.env'),'utf8'));
const host=config.DB_HOST||'127.0.0.1';
if(!['127.0.0.1','localhost','::1'].includes(host))throw new Error('UAT supports local MySQL only. No remote database will be contacted.');
const schema='researchbridge_uat_'+Date.now()+'_'+randomBytes(4).toString('hex');
assert(/^researchbridge_uat_\d+_[a-f0-9]{8}$/.test(schema));
const sandbox=path.join(backend,'.uat-'+schema);
const copyBackend=path.join(sandbox,'Backend');
const reportDir=path.join(root,'Tests','Reports');
const reportPath=path.join(reportDir,schema+'.json');
const rows=[];let conn,child,created=false,copyCreated=false,base,stopped=false,log='',failure;
const report=(name,status,detail='')=>{rows.push({name,status,detail});console.log(`${status} | ${name}${detail?' | '+detail:''}`);};
const step=async(name,fn)=>{try{const v=await fn();report(name,'PASS');return v;}catch(e){report(name,'FAIL',e.message);throw e;}};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function freePort(){const s=net.createServer();await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve);});const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function stopChild(){if(!child||stopped)return;stopped=true;if(child.exitCode!==null||child.signalCode!==null)return;const ended=new Promise(r=>child.once('exit',r));child.kill();await Promise.race([ended,pause(3000)]);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await Promise.race([ended,pause(3000)]);}if(child.exitCode===null&&child.signalCode===null)throw Error('Could not stop isolated test server');}
const account=(label)=>({label,email:label.toLowerCase()+'@example.invalid',cookie:'',id:null,tabId:randomBytes(16).toString('hex')});
const O=account('Owner'),S=account('Supervisor'),L=account('Lead'),M=account('Member'),X=account('Requester'),Y=account('Outsider');
const password='Uat!'+randomBytes(10).toString('hex'),newPassword='New!'+randomBytes(10).toString('hex');
const title='UAT Collaboration Project';
const teamCode='48392017',teamPassword='Team!849';
async function request(actor,method,route,body,expected=200,opts={}){
  assert(base&&route.startsWith('/api/'));const headers={...(opts.headers||{})};
  if(actor?.cookie)headers.cookie=actor.cookie;
  if(body!==undefined&&!Buffer.isBuffer(body)){headers['content-type']='application/json';body=JSON.stringify(body);}
  const scopedRoute=route==='/api/health'?route:'/api/tab/'+(actor?.tabId||randomBytes(16).toString('hex'))+route.slice(4);
  const r=await fetch(base+scopedRoute,{method,headers,body,signal:AbortSignal.timeout(15000),redirect:'error'});
  const raw=Buffer.from(await r.arrayBuffer());let data;
  if(r.headers.get('content-type')?.includes('application/json')){data=JSON.parse(raw.toString());}else data=raw;
  assert((Array.isArray(expected)?expected:[expected]).includes(r.status),`${method} ${route}: expected ${expected}, received ${r.status}${data?.error?' ('+data.error+')':''}`);
  const cookie=r.headers.get('set-cookie');if(actor&&cookie&&r.ok)actor.cookie=cookie.split(';')[0];
  return data;
}
const get=(u,p,status=200)=>request(u,'GET',p,undefined,status);
const post=(u,p,b,status=200)=>request(u,'POST',p,b,status);
const patch=(u,p,b,status=200)=>request(u,'PATCH',p,b,status);
const del=(u,p,b,status=200)=>request(u,'DELETE',p,b,status);
const has=(list,field,val)=>list.some(x=>String(x[field])===String(val));
try {
  await fs.mkdir(reportDir,{recursive:true});
  console.log('Isolated schema:',schema,'| live schema is not selected.');
  conn=await mysql.createConnection({host,port:Number(config.DB_PORT||3306),user:config.DB_USER||'root',password:config.DB_PASSWORD||'',multipleStatements:false,connectTimeout:10000});
  await step('Create new isolated database',async()=>{await conn.query('CREATE DATABASE `'+schema+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');created=true;await conn.query('USE `'+schema+'`');for(const s of statements)await conn.query(s);const [[r]]=await conn.query('SELECT DATABASE() db');assert.equal(r.db,schema);const [[t]]=await conn.query("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");assert.equal(Number(t.n),19);const [[f]]=await conn.query('SELECT COUNT(*) n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()');assert.equal(Number(f.n),31);});
  const port=await freePort();base='http://127.0.0.1:'+port;
  await step('Start isolated backend on loopback',async()=>{await fs.mkdir(sandbox);copyCreated=true;await fs.cp(path.join(root,'Modules'),path.join(sandbox,'Modules'),{recursive:true});await fs.cp(path.join(root,'Core'),path.join(sandbox,'Core'),{recursive:true});await fs.cp(path.join(root,'Shared'),path.join(sandbox,'Shared'),{recursive:true});await fs.cp(path.join(root,'Frontend'),path.join(sandbox,'Frontend'),{recursive:true});await fs.mkdir(copyBackend);await fs.cp(path.join(backend,'src'),path.join(copyBackend,'src'),{recursive:true});await fs.copyFile(path.join(backend,'package.json'),path.join(copyBackend,'package.json'));await fs.mkdir(path.join(copyBackend,'scripts'));await fs.copyFile(path.join(backend,'scripts','41_live_audit.js'),path.join(copyBackend,'scripts','41_live_audit.js'));const authFile=path.join(sandbox,'Modules','Authentication','Backend','authRoutes.js');
const authCode=await fs.readFile(authFile,'utf8');
assert(authCode.includes('current.count >= 15'));
await fs.writeFile(authFile,authCode.replace('current.count >= 15','current.count >= 30'));
const server=path.join(sandbox,'Core','Server','server.js');let source=await fs.readFile(server,'utf8');assert(source.includes('app.listen(port, () =>'));source=source.replace('app.listen(port, () =>',"app.listen(port, '127.0.0.1', () =>");await fs.writeFile(server,source);const env={...process.env,...config,DB_HOST:host,DB_NAME:schema,PORT:String(port),NODE_ENV:'development',AUTH_SECRET:randomBytes(48).toString('hex')};child=spawn(process.execPath,[server],{cwd:copyBackend,env,stdio:['ignore','pipe','pipe'],windowsHide:true});child.stdout.on('data',b=>{log+=b.toString();});child.stderr.on('data',b=>{log+=b.toString();});let spawnError;child.on('error',e=>{spawnError=e;});for(let i=0;i<100;i++){if(spawnError)throw spawnError;if(child.exitCode!==null)throw Error('Test backend exited before startup; inspect isolated server log');if(log.includes('ResearchBridge ready at http://localhost:'+port))break;await pause(100);}assert(log.includes('ResearchBridge ready at http://localhost:'+port),'Test server did not start');assert.equal((await get(null,'/api/health')).database,'connected');});
  const avatar=await fs.readFile(path.join(root,'Tests/Fixtures/uat_avatar.jpg'));const image_data='data:image/jpeg;base64,'+avatar.toString('base64');
  const registration=u=>({full_name:'UAT '+u.label,email:u.email,password,institution:'Test University',department:'ICE',academic_title:'Researcher'});
  await step('Anonymous access denied',()=>get(null,'/api/projects',401));
  await step('Registration still requires academic details',()=>post(null,'/api/auth/register',{...registration(O),institution:''},400));
  await step('Register six separate accounts without photos',async()=>{for(const u of [O,S,L,M,X,Y]){const r=await post(u,'/api/auth/register',registration(u),201);u.id=r.user.user_id;assert(u.cookie);const me=(await get(u,'/api/auth/me')).user;assert.equal(String(me.user_id),String(u.id));assert.equal(me.has_avatar,false);}});
  await step('Duplicate email and wrong password rejected',async()=>{await post(null,'/api/auth/register',registration(O),409);await post(null,'/api/auth/login',{email:O.email,password:'Wrong!12345'},401);});
  let p,q,t,mid,fid,item,msg;
  const projectBody={title,research_area:'Networking',summary:'Synthetic test only'};
  await step('Create two independent projects',async()=>{p=(await post(O,'/api/projects',projectBody,201)).project_id;q=(await post(Y,'/api/projects',{title:'Unrelated Project'},201)).project_id;assert(p&&q&&p!==q);assert(!has((await get(Y,'/api/projects')).projects,'project_id',p));});
  const P=()=>'/api/projects/'+p,T=()=>'/api/team/'+p,K=()=>'/api/tasks/'+p,F=()=>'/api/library/'+p,G=()=>'/api/messages/'+p,H=()=>'/api/planning/'+p+'/meetings';
  const sendInvite=(actor,target,role='member')=>post(actor,T()+'/invitations',{email:target.email,role});
  const respond=(actor,inv,decision='accept',status=200)=>post(actor,'/api/invitations/'+inv.invitation_id+'/respond',{decision},status);
  await step('Invitations require recipient consent; owner, supervisor and lead can invite',async()=>{
    const s=await sendInvite(O,S,'supervisor');await get(S,P(),403);assert(has((await get(S,'/api/invitations')).invitations,'invitation_id',s.invitation_id));
    assert((await get(S,'/api/dashboard/notifications')).notifications.some(n=>n.notification_text==='You received a research invitation.'));
    await respond(Y,s,'accept',404);await respond(S,s);await respond(S,s,'accept',404);
    const l=await sendInvite(O,L,'lead');await respond(L,l);
    const m=await sendInvite(S,M);await respond(M,m,'decline');await get(M,P(),403);
    const retry=await sendInvite(L,M);await post(O,T()+'/direct',{email:M.email},409);await get(M,P(),403);await respond(M,retry);await get(M,P());
    assert(has((await get(M,'/api/projects')).projects,'project_id',p));assert.equal((await get(M,'/api/invitations')).invitations.length,0);
  });
  await step('Only authorized users leave; supervisor and lead can leave and rejoin by consent',async()=>{
    await post(O,P()+'/leave',{},403);await post(Y,P()+'/leave',{},403);
    const pending=await sendInvite(S,Y);await post(S,P()+'/leave',{});await get(S,P(),403);assert.equal((await get(Y,'/api/invitations')).invitations.length,0);await respond(Y,pending,'accept',404);
    await respond(S,await sendInvite(O,S,'supervisor'));await post(L,P()+'/leave',{});await get(L,P(),403);await respond(L,await sendInvite(O,L,'lead'));
    await post(M,P()+'/leave',{});await get(M,P(),403);await respond(M,await sendInvite(O,M));
  });
  await step('Privilege escalation and duplicate membership denied',async()=>{await post(S,T()+'/direct',{email:Y.email,role:'lead'},403);await post(M,T()+'/direct',{email:Y.email},403);await post(O,T()+'/direct',{email:M.email},409);await get(L,T(),403);});
  await step('Team credentials validation and global uniqueness',async()=>{await request(O,'PUT',T()+'/access',{team_code:'12',password:teamPassword},400);await request(O,'PUT',T()+'/access',{team_code:teamCode,password:'abcdef'},400);await request(M,'PUT',T()+'/access',{team_code:teamCode,password:teamPassword},403);await request(S,'PUT',T()+'/access',{team_code:teamCode,password:teamPassword});await request(Y,'PUT','/api/team/'+q+'/access',{team_code:teamCode,password:teamPassword},409);const r=await get(O,T());assert.equal(r.access.team_code,teamCode);assert(!('password_hash' in r.access));});
  await step('Wrong credentials denied; join request remains pending',async()=>{await post(X,'/api/team/join',{team_code:teamCode,password:'wrong'},403);await post(X,'/api/team/join',{team_code:teamCode,password:teamPassword});await post(X,'/api/team/join',{team_code:teamCode,password:teamPassword});await get(X,P(),403);assert.equal((await get(O,T())).requests.length,1);});
  await step('Reject then re-request; approval is authorized and idempotency guarded',async()=>{await post(M,T()+'/requests/'+X.id,{decision:'approved'},403);await post(S,T()+'/requests/'+X.id,{decision:'declined'});assert((await get(X,'/api/dashboard/notifications')).notifications.some(n=>n.notification_text.includes('declined')));await post(X,'/api/team/join',{team_code:teamCode,password:teamPassword});const results=await Promise.all([post(O,T()+'/requests/'+X.id,{decision:'approved'},[200,409]),post(S,T()+'/requests/'+X.id,{decision:'approved'},[200,409])]);assert.equal(results.filter(r=>r.ok).length,1);await get(X,P());});
  await step('Cross-project access denied for every active module',async()=>{for(const route of [P(),P()+'/members',K(),F(),G(),H(),'/api/profile/team/'+p+'/'+M.id])await get(Y,route,403);});
  const taskBody={title:'Synthetic multi-assignee task',details:'Validate review',category:'Validation',priority:'normal',due_date:'2027-01-15',assignees:[M.id,X.id]};
  await step('Task validation and role restrictions',async()=>{await post(M,K(),taskBody,403);await post(S,K(),{...taskBody,assignees:[Y.id]},400);await post(S,K(),{...taskBody,due_date:'2027-02-30'},400);await post(S,K(),{...taskBody,assignees:[M.id,M.id]},400);});
  await step('Lead creates multi-assignee task with exact calendar date',async()=>{t=(await post(L,K(),taskBody,201)).task_id;const own=(await get(M,'/api/tasks/mine')).tasks.find(r=>String(r.task_id)===String(t));assert.equal(own.due_date,taskBody.due_date);assert.equal(own.assignee_status,'todo');assert(has((await get(X,'/api/tasks/mine')).tasks,'task_id',t));});
  await step('Task edit preserves calendar date and rejects premature completion',async()=>{await patch(S,K()+'/'+t,{...taskBody,title:'Edited synthetic task'});const row=(await get(M,K())).tasks.find(r=>String(r.task_id)===String(t));assert.equal(row.title,'Edited synthetic task');assert.equal(row.due_date,taskBody.due_date);await assert.rejects(conn.query("UPDATE tasks SET task_status='completed' WHERE task_id=?",[t]),e=>e.sqlState==='45000');});
  await step('Open assignment prevents removal; unassigned submission rejected',async()=>{await del(O,P()+'/members/'+M.id,undefined,409);await post(M,P()+'/leave',{},409);await del(M,'/api/profile',{current_password:password,confirmation:'DELETE'},409);await post(L,K()+'/'+t+'/submissions',{submission_text:'Not assigned'},403);});
  let subM,subX;
  await step('Concurrent duplicate submissions allow exactly one pending record',async()=>{const r=await Promise.all([post(M,K()+'/'+t+'/submissions',{submission_text:'First work'},[201,409]),post(M,K()+'/'+t+'/submissions',{submission_text:'Second work'},[201,409])]);assert.equal(r.filter(x=>x.submission_id).length,1);subM=r.find(x=>x.submission_id).submission_id;});
  const review=(u,s,decision,status=200)=>post(u,K()+'/'+t+'/submissions/'+s+'/review',{decision,feedback:'Synthetic feedback'},status);
  await step('Member cannot review; revision permits resubmission',async()=>{await review(X,subM,'approve',403);await review(S,subM,'revise');subM=(await post(M,K()+'/'+t+'/submissions',{submission_text:'Revised work'},201)).submission_id;await review(O,subM,'approve');const task=(await get(O,K())).tasks.find(r=>String(r.task_id)===String(t));assert.equal(task.task_status,'in_progress');});
  await step('Final assignee approval completes task and dashboard totals',async()=>{subX=(await post(X,K()+'/'+t+'/submissions',{submission_text:'Other work'},201)).submission_id;await review(L,subX,'approve');await review(L,subX,'approve',409);const task=(await get(O,K())).tasks.find(r=>String(r.task_id)===String(t));assert.equal(task.task_status,'completed');assert(task.assignees.every(a=>a.assignee_status==='approved'));const d=(await get(O,'/api/dashboard')).research.find(r=>String(r.project_id)===String(p));assert.equal(Number(d.total_tasks),1);assert.equal(Number(d.completed_tasks),1);});
  const bytes=Buffer.from('synthetic UAT file\n');const upload=(u,name,body,status)=>request(u,'POST',F()+'/files',body,status,{headers:{'content-type':'application/octet-stream','x-file-name':encodeURIComponent(name),'x-file-category':'dataset'}});
  await step('Library rejects disguised and unauthorized files',async()=>{await upload(M,'fake.pdf',bytes,415);await upload(Y,'private.txt',bytes,403);});
  await step('Library upload, scoped download and exact content',async()=>{fid=(await upload(M,'uat.txt',bytes,201)).file_id;assert((await get(X,F()+'/files/'+fid+'/download')).equals(bytes));await get(Y,F()+'/files/'+fid+'/download',403);await del(X,F()+'/files/'+fid,undefined,403);assert.equal(Number((await get(O,F())).totals.bytes),bytes.length);});
  await step('Discussion write/edit/delete permissions',async()=>{msg=(await post(M,G(),{message_text:'Test discussion'},201)).message_id;await patch(X,G()+'/'+msg,{message_text:'Not my message'},404);await patch(M,G()+'/'+msg,{message_text:'Edited discussion'});assert((await get(S,G())).messages.some(m=>m.message_text==='Edited discussion'));await del(M,G()+'/'+msg);assert((await get(S,G())).messages.some(m=>m.message_text==='[Message deleted]'));});
  await step('Mentions notify current teammates once, not outsiders or sender',async()=>{
    const count=async user=>Number((await conn.query("SELECT COUNT(*) n FROM notifications WHERE recipient_id=? AND project_id=? AND notification_text='You were mentioned in a team discussion.'",[user.id,p]))[0][0].n);
    const before=await Promise.all([count(S),count(L),count(M),count(Y)]);
    const message=await post(M,G(),{message_text:`@[fake](${S.id}) @[UAT Supervisor](${S.id}) @[UAT Lead](${L.id}) @[UAT Member](${M.id}) @[UAT Outsider](${Y.id})`},201);
    const row=(await get(S,G())).messages.find(m=>String(m.message_id)===String(message.message_id));
    assert.equal(row.message_text,`@[UAT Supervisor](${S.id}) @[UAT Supervisor](${S.id}) @[UAT Lead](${L.id}) @UAT Member @UAT Outsider`);
    assert.deepEqual(await Promise.all([count(S),count(L),count(M),count(Y)]),[before[0]+1,before[1]+1,before[2],before[3]]);
    assert((await get(S,'/api/dashboard/notifications')).notifications.some(n=>n.notification_text==='You were mentioned in a team discussion.'));
    await patch(M,G()+'/'+message.message_id,{message_text:`Updated @[UAT Supervisor](${S.id})`});assert.equal(await count(S),before[0]+1);
    await del(M,G()+'/'+message.message_id);
  });
  const meeting={title:'UAT review',scheduled_at:'2027-01-20T14:30',meeting_link:'https://example.invalid/meeting',meeting_location:'Test lab',agenda:'Synthetic agenda'};
  await step('Meeting create/edit and civil-time roundtrip',async()=>{await post(M,H(),meeting,403);mid=(await post(S,H(),meeting,201)).meeting_id;await patch(L,H()+'/'+mid,{...meeting,agenda:'Updated agenda',meeting_status:'scheduled'});const r=(await get(M,H())).meetings.find(m=>String(m.meeting_id)===String(mid));assert.equal(r.scheduled_at,meeting.scheduled_at);assert.equal(r.agenda,'Updated agenda');});
  await step('Profile edit, portfolio and teammate privacy',async()=>{await patch(M,'/api/profile',{...registration(M),phone:'+880 12345',bio:'Synthetic bio'});await post(M,'/api/profile/items',{item_type:'publication',title:'Test publication'},400);await post(M,'/api/profile/items',{item_type:'publication',title:'Test publication',visit_url:'https://example.invalid/article'},201);item=(await get(M,'/api/profile/items')).items[0].item_id;const r=await get(L,'/api/profile/team/'+p+'/'+M.id);assert.equal(r.profile.bio,'Synthetic bio');assert(!('phone' in r.profile)&&!('password_hash' in r.profile)&&!('email' in r.profile));assert(has(r.items,'item_id',item));await del(X,'/api/profile/items/'+item,undefined,404);await patch(M,'/api/profile/items/'+item,{item_type:'achievement',title:'Test award'});assert((await get(M,'/api/profile/items')).items.some(i=>i.title==='Test award'));});
  await step('Profile photo replacement and protected photo access',async()=>{await post(M,'/api/profile/avatar',{image_data});assert((await get(L,'/api/profile/team/'+p+'/'+M.id+'/avatar')).equals(avatar));await get(Y,'/api/profile/team/'+p+'/'+M.id+'/avatar',404);await del(M,'/api/profile/avatar');await get(M,'/api/profile/avatar',404);await post(M,'/api/profile/avatar',{image_data});});
  await step('Member photo version changes on replacement and removal',async()=>{
    const getMember=async()=> (await get(S,P()+'/members')).members.find(m=>String(m.user_id)===String(M.id));
    const before=await getMember();assert(before.has_avatar&&/^[a-f0-9]{64}$/i.test(before.avatar_revision));assert(!('avatar_filename' in before));
    await post(M,'/api/profile/avatar',{image_data});const after=await getMember();assert(after.has_avatar&&after.avatar_revision!==before.avatar_revision);
    await del(M,'/api/profile/avatar');const removed=await getMember();assert(!removed.has_avatar&&removed.avatar_revision===null);
    await post(M,'/api/profile/avatar',{image_data});
  });
  await step('Notification recipient isolation and mark all read',async()=>{const x=await get(M,'/api/dashboard/notifications');assert(x.unread_count>0);const n=x.notifications[0].notification_id;await patch(Y,'/api/dashboard/notifications/'+n+'/read',{},404);await patch(M,'/api/dashboard/notifications/'+n+'/read',{});await patch(M,'/api/dashboard/notifications/read-all',{});assert.equal(Number((await get(M,'/api/dashboard/notifications')).unread_count),0);});
  await step('Password change revokes old session',async()=>{const old={cookie:M.cookie,tabId:M.tabId};await post(M,'/api/profile/password',{current_password:password,new_password:newPassword});await get(old,'/api/auth/me',401);await get(M,'/api/auth/me');await post(null,'/api/auth/login',{email:M.email,password},401);await post(M,'/api/auth/login',{email:M.email,password:newPassword});});
  await step('Persistent AI history: private users, projects, stale saves and relogin',async()=>{
    const a='/api/ai/'+p+'/history',b='/api/ai/'+q+'/history';
    const history={chats:[{id:1,title:'Public test',messages:[{role:'user',mode:'chat',text:'Public test'}],busy:false,error:''}],selected:1};
    const put=(actor,url,revision,history,status=200)=>request(actor,'PUT',url,{revision,history},status);
    await get(null,a,401);await get(Y,a,403);await get(M,b,403);
    assert.equal((await get(M,a)).revision,0);assert.equal((await put(M,a,0,history)).revision,1);
    assert.equal((await get(O,a)).history.chats.length,0);assert.equal((await get(Y,b)).history.chats.length,0);
    await put(M,a,0,history,409);await post(M,'/api/auth/logout',{});await get(M,a,401);await post(M,'/api/auth/login',{email:M.email,password:newPassword});
    assert.deepEqual((await get(M,a)).history,history);await put(M,a,1,{chats:[],selected:null});assert.equal((await get(M,a)).history.chats.length,0);
    await put(Y,b,0,history);
  });
  await step('Archive enforces read-only; restore enables changes',async()=>{await patch(O,P()+'/status',{status:'archived'});await get(M,P());await get(M,'/api/ai/'+p+'/history');await request(M,'PUT','/api/ai/'+p+'/history',{revision:2,history:{chats:[],selected:null}},409);await post(M,G(),{message_text:'Not allowed'},409);await post(S,H(),meeting,409);await del(O,P(),{confirm_title:title},409);await patch(O,P()+'/status',{status:'active'});});
  await step('Transfer ownership and revoke previous owner privileges',async()=>{await post(O,P()+'/transfer-owner',{user_id:S.id});assert.equal((await get(O,P())).project.project_role,'member');assert.equal((await get(S,P())).project.project_role,'owner');await patch(O,P()+'/status',{status:'archived'},403);await patch(S,P()+'/members/'+X.id,{role:'member'});await del(S,P()+'/members/'+X.id);await get(X,P(),403);await get(X,F()+'/files/'+fid+'/download',403);});
  await step('Legacy invitation cannot grant access after inviter loses authority',async()=>{await conn.query("INSERT INTO project_invitations (project_id,invited_user_id,invited_by,invited_role) VALUES (?,?,?,'supervisor') ON DUPLICATE KEY UPDATE invited_by=VALUES(invited_by),invited_role='supervisor',invitation_status='pending',responded_at=NULL",[p,Y.id,O.id]);const [[r]]=await conn.query('SELECT invitation_id FROM project_invitations WHERE project_id=? AND invited_user_id=?',[p,Y.id]);await respond(Y,r,'accept',409);await get(Y,P(),403);await respond(Y,r,'decline');});
  await step('Disable team code and reject future joins',async()=>{await del(S,T()+'/access');await post(Y,'/api/team/join',{team_code:teamCode,password:teamPassword},403);assert.equal((await get(S,T())).access,null);});
  await step('Delete profile requires password, confirmation and ownership resolution',async()=>{
    await del(S,'/api/profile',{current_password:password,confirmation:'DELETE'},409);
    await patch(Y,'/api/projects/'+q+'/status',{status:'archived'});
    await del(Y,'/api/profile',{current_password:password,confirmation:'DELETE'},409);
    await patch(Y,'/api/projects/'+q+'/status',{status:'active'});
    await del(M,'/api/profile',{current_password:'wrong',confirmation:'DELETE'},403);
    await del(M,'/api/profile',{current_password:newPassword,confirmation:'no'},400);
    await get(M,'/api/auth/me');
  });
  await step('Delete active member profile, retain shared history, revoke all sessions',async()=>{
    const d=account('DeleteHistory');d.id=(await post(d,'/api/auth/register',registration(d),201)).user.user_id;
    await respond(d,await sendInvite(S,d,'supervisor'));
    await patch(d,'/api/profile',{...registration(d),phone:'+880 1234',bio:'Personal bio',research_interests:'Personal interests'});
    await post(d,'/api/profile/items',{item_type:'achievement',title:'Personal item'},201);
    await post(d,'/api/profile/avatar',{image_data});
    const [[photo]]=await conn.query('SELECT avatar_filename FROM users WHERE user_id=?',[d.id]);
    const file=path.join(sandbox,'private_uploads','avatars',photo.avatar_filename);await fs.access(file);
    const message=(await post(d,G(),{message_text:'Shared work to preserve'},201)).message_id;
    const historyTask=(await post(d,K(),{title:'Historical task',assignees:[d.id]},201)).task_id;
    const historySub=(await post(d,K()+'/'+historyTask+'/submissions',{submission_text:'Historical submission'},201)).submission_id;
    await post(S,K()+'/'+historyTask+'/submissions/'+historySub+'/review',{decision:'approve'});
    const historyFile=(await upload(d,'historical.txt',bytes,201)).file_id;
    const extra=Y; // Existing outsider avoids exceeding the login/register rate limit.
    const pending=await sendInvite(d,extra);
    const second=account('SecondTab');await post(second,'/api/auth/login',{email:d.email,password});
    await request(d,'PUT','/api/ai/'+p+'/history',{revision:0,history:{chats:[],selected:null}});
    const result=await del(d,'/api/profile',{current_password:password,confirmation:'DELETE'});
    assert(result.history_retained&&!result.avatar_cleanup_pending);await assert.rejects(fs.access(file),e=>e.code==='ENOENT');
    await get(d,'/api/auth/me',401);await get(second,'/api/auth/me',401);await post(null,'/api/auth/login',{email:d.email,password},401);
    const [[removedUser]]=await conn.query('SELECT COUNT(*) n FROM users WHERE user_id=?',[d.id]);assert.equal(Number(removedUser.n),0);
    for(const [table,col] of [['profile_items','user_id'],['notifications','recipient_id'],['ai_chat_history','user_id']]){const [[n]]=await conn.query(`SELECT COUNT(*) n FROM ${table} WHERE ${col}=?`,[d.id]);assert.equal(Number(n.n),0);}
    const [[member]]=await conn.query('SELECT member_status,active_user_id FROM project_members WHERE project_id=? AND user_id=?',[p,d.id]);assert.equal(member.member_status,'removed');assert.equal(member.active_user_id,null);
    const [[saved]]=await conn.query('SELECT message_text FROM messages WHERE message_id=?',[message]);assert.equal(saved.message_text,'Shared work to preserve');const visible=(await get(S,G())).messages.find(x=>String(x.message_id)===String(message));assert.equal(visible.sender_name,'Former researcher');
    const historical=(await get(S,K())).tasks.find(x=>String(x.task_id)===String(historyTask));assert.equal(historical.created_by_name,'Former researcher');assert.equal(historical.assignees[0].full_name,'Former researcher');assert.equal(Number(historical.assignees[0].former_account),1);
    await patch(S,K()+'/'+historyTask,{title:'Updated historical task',assignees:[]});
    const after=(await get(S,K())).tasks.find(x=>String(x.task_id)===String(historyTask));assert.equal(after.task_status,'completed');assert.equal(after.assignees.length,1);
    const sub=(await get(S,K()+'/'+historyTask+'/submissions')).submissions[0];assert.equal(sub.submitted_by_name,'Former researcher');assert.equal(sub.submission_text,'Historical submission');
    const fileRow=(await get(S,F())).files.find(x=>String(x.file_id)===String(historyFile));assert.equal(fileRow.uploaded_by_name,'Former researcher');assert((await get(S,F()+'/files/'+historyFile+'/download')).equals(bytes));
    await del(S,F()+'/files/'+historyFile);
    await respond(extra,pending,'accept',404);await get(S,'/api/profile/team/'+p+'/'+d.id,403);
    const fresh=account('Reuse');const r=await post(fresh,'/api/auth/register',registration(d),201);assert.notEqual(String(r.user.user_id),String(d.id));await get(fresh,P(),403);
    const unused=await del(fresh,'/api/profile',{current_password:password,confirmation:'DELETE'});assert.equal(unused.history_retained,false);
    const [[n]]=await conn.query('SELECT COUNT(*) n FROM users WHERE user_id=?',[r.user.user_id]);assert.equal(Number(n.n),0);
    await get(S,P());
  });
  await step('Integrity audit on isolated populated database and files',async()=>{const env={...process.env,...config,DB_HOST:host,DB_NAME:schema};const output=await new Promise((resolve,reject)=>{const proc=spawn(process.execPath,[path.join(copyBackend,'scripts','41_live_audit.js')],{cwd:copyBackend,env,windowsHide:true});let out='';proc.stdout.on('data',b=>out+=b);proc.stderr.on('data',b=>out+=b);proc.on('error',reject);proc.on('close',code=>resolve({code,out}));});assert.equal(output.code,0,output.out);assert(output.out.includes('0 failed checks; 0 warning groups'),output.out);});
  await step('Delete synthetic files, meetings, portfolio and research',async()=>{await del(S,F()+'/files/'+fid);await del(S,H()+'/'+mid);await del(M,'/api/profile/items/'+item);await del(S,P(),{confirm_title:'wrong'},400);await del(S,P(),{confirm_title:title});await get(S,P(),403);await del(Y,'/api/projects/'+q,{confirm_title:'Unrelated Project'});const [[r]]=await conn.query('SELECT COUNT(*) n FROM research_projects');assert.equal(Number(r.n),0);const [[a]]=await conn.query('SELECT COUNT(*) n FROM ai_chat_history');assert.equal(Number(a.n),0);});
  await step('Logout revokes this tab only; other tab stays authenticated',async()=>{const old={cookie:M.cookie,tabId:M.tabId};await post(M,'/api/auth/logout',{});await get(M,'/api/auth/me',401);await get(old,'/api/auth/me',401);assert.equal(String((await get(O,'/api/auth/me')).user.user_id),String(O.id));});
} catch(e){failure=e;console.error('UAT stopped:',e.message);} finally {
  try{await stopChild();if(created&&conn){assert(/^researchbridge_uat_\d+_[a-f0-9]{8}$/.test(schema));await conn.query('DROP DATABASE `'+schema+'`');report('Remove only generated test schema','PASS');}if(copyCreated){await fs.rm(sandbox,{recursive:true,force:true,maxRetries:4,retryDelay:250});report('Remove isolated backend and uploaded test files','PASS');}}catch(e){failure||=e;report('Isolated cleanup','FAIL',e.message+'; inspect '+schema+' / '+sandbox);}
  if(conn)await conn.end().catch(()=>{});
  const passed=rows.filter(r=>r.status==='PASS').length,failed=rows.filter(r=>r.status==='FAIL').length;
  await fs.mkdir(reportDir,{recursive:true});await fs.writeFile(reportPath,JSON.stringify({schema,passed,failed,completed:!failure,checks:rows,serverLog:log.slice(-16000),scope:'Isolated live API / MySQL; browser acceptance is manual'},null,2));
  console.log(`RESULT | ${passed} passed; ${failed} failed; ${failure?'INCOMPLETE':'COMPLETE'}`);console.log('Report:',reportPath);if(failure)process.exitCode=1;
}
