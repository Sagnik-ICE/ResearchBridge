// Real Express routes, real HTTP and cookies; synthetic database, never live MySQL.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import net from 'node:net';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'rb47-http-')), backend=path.join(tmp,'Backend');
let child,log='',checks=0;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const account=()=>({tab:randomBytes(16).toString('hex'),cookie:''});
const check=(name,fn)=>Promise.resolve().then(fn).then(()=>{checks++;console.log('PASS | '+name);});
let base;
async function start(){child=spawn(process.execPath,['src/server.js'],{cwd:backend,env:{...process.env,PORT:new URL(base).port,NODE_ENV:'development',RB_AI_ENABLED:'false',AUTH_SECRET:'test-only-secret-'.repeat(5)},stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>log+=x);child.stderr.on('data',x=>log+=x);for(let n=0;n<600;n++){if(child.exitCode!==null)break;try{if((await fetch(base+'/api/health')).ok)return;}catch{}await pause(50);}throw Error("Server startup failed. Exit code: "+child.exitCode+" | Log: "+log);}
async function stop(){if(!child||child.exitCode!==null)return;const exited=new Promise(r=>child.once('exit',r));child.kill();await exited;}
async function req(actor,method,url,body,status=200,extra={}){
 const headers={...extra};if(actor.cookie)headers.Cookie=actor.cookie;
 if(body!==undefined&&!Buffer.isBuffer(body)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
 const res=await fetch(base+'/api/tab/'+actor.tab+url,{method,headers,body,redirect:'error'});
 const raw=Buffer.from(await res.arrayBuffer());const data=res.headers.get('content-type')?.includes('application/json')?JSON.parse(raw):raw;
 assert.equal(res.status,status,method+' '+url+' '+JSON.stringify(data));
 const cookie=res.headers.get('set-cookie');if(cookie){assert(cookie.includes('HttpOnly'));assert(cookie.includes('Path=/api/tab/'+actor.tab));if(!url.endsWith('logout')&&!(method==='DELETE'&&url==='/profile'))assert(!/Max-Age|Expires=/i.test(cookie));actor.cookie=cookie.split(';')[0];}return data;
}
const get=(a,u,s)=>req(a,'GET',u,undefined,s),post=(a,u,b,s)=>req(a,'POST',u,b,s);
const O=account(),S=account(),L=account(),M=account(),X=account(),Y=account();
const email=n=>n.toLowerCase()+'@example.invalid';
const password='TestPassword!1234';
const send=(a,n,role='member',status=200)=>post(a,'/team/1/invitations',{email:email(n),role},status);
const respond=(a,i,decision='accept',status=200)=>post(a,'/invitations/'+i.invitation_id+'/respond',{decision},status);
try{
 await fs.mkdir(backend);await fs.cp(path.join(root,'Modules'),path.join(tmp,'Modules'),{recursive:true});await fs.cp(path.join(root,'Core'),path.join(tmp,'Core'),{recursive:true});await fs.cp(path.join(root,'Frontend'),path.join(tmp,'Frontend'),{recursive:true});await fs.cp(path.join(root,'Shared'),path.join(tmp,'Shared'),{recursive:true});await fs.cp(path.join(root,'Backend/src'),path.join(backend,'src'),{recursive:true});await fs.copyFile(path.join(root,'Backend/package.json'),path.join(backend,'package.json'));await fs.cp(path.join(root,'Backend/node_modules'),path.join(backend,'node_modules'),{recursive:true});await fs.copyFile(path.join(root,'Tests/Fixtures/47_mock_db.mjs'),path.join(tmp,'Core/Database_Connection/db.js'));
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+socket.address().port;await new Promise(r=>socket.close(r));await start();
 await check('Public frontend remains available; private module source is not served',async()=>{assert.equal((await fetch(base+'/app')).status,200);assert.equal((await fetch(base+'/js/app.js')).status,200);for(const url of ['/','/index.html','/feature/Authentication/auth.js','/feature/Invitations/invitationsPanel.js','/feature/Discussion/discussion45.css','/shared/workspace.js','/js/api.js','/styles.css','/assets/researchbridge-logo.png'])assert.equal((await fetch(base+url)).status,200,url);for(const url of ['/feature/Profile/../Backend/accountDeletion.js','/feature/Profile/%2e%2e%2fBackend/accountDeletion.js','/feature/Profile/Backend/accountDeletion.js','/shared/../../Backend/.env','/Modules/Profile/Backend/accountDeletion.js','/Backend/src/server.js','/Backend/.env','/Core/Server/server.js','/Core/Database_Connection/db.js','/Core/Security/security.js','/shared/Utilities/dates.js','/Shared/Utilities/dates.js','/shared/dates.js','/shared/package.json','/private_uploads/avatars/secret.jpg'])assert.equal((await fetch(base+url)).status,404);});
 await check('All relocated public resources return the exact original bytes',async()=>{for(const [url,file] of Object.entries({"/professional36.css": "Shared/Styles/professional36.css", "/collaboration-ui.css": "Shared/Styles/collaboration-ui.css", "/pro-ui.css": "Shared/Styles/pro-ui.css", "/compact-ui.css": "Shared/Styles/compact-ui.css", "/branding38.css": "Shared/Styles/branding38.css", "/refined-ui.css": "Shared/Styles/refined-ui.css", "/styles.css": "Shared/Styles/styles.css", "/professional35.css": "Shared/Styles/professional35.css", "/assets/researchbridge-favicon.png": "Shared/Assets/researchbridge-favicon.png", "/assets/researchbridge-logo.png": "Shared/Assets/researchbridge-logo.png", "/assets/researchbridge-mark.png": "Shared/Assets/researchbridge-mark.png", "/js/api.js": "Shared/Utilities/api.js", "/shared/ui.js": "Shared/Components/ui.js", "/shared/workspace.js": "Shared/Workspace/workspace.js", "/shared/workspaceState.js": "Shared/Workspace/workspaceState.js", "/shared/workspaceEvents.js": "Shared/Workspace/workspaceEvents.js"})){const r=await fetch(base+url);assert.equal(r.status,200,url);assert.deepEqual(Buffer.from(await r.arrayBuffer()),await fs.readFile(path.join(root,file)),url);}});
 await check('Register without photos, six independent tab-scoped cookies',async()=>{for(const [a,n] of [[O,'Owner'],[S,'Supervisor'],[L,'Lead'],[M,'Member'],[X,'Assigned'],[Y,'Outsider']]){const r=await post(a,'/auth/register',{full_name:n,email:email(n),password,institution:'Test',department:'ICE',academic_title:'Researcher'},201);assert(r.user.user_id);assert.equal((await get(a,'/auth/me')).user.has_avatar,false);}});
 await check('No cross-scope cookie replay or unscoped legacy access',async()=>{await get({tab:M.tab,cookie:O.cookie},'/auth/me',401);assert.equal((await fetch(base+'/api/auth/me',{headers:{cookie:O.cookie}})).status,401);});
 await check('AI prototype is authenticated, project-scoped, consent-gated and disabled without configuration',async()=>{
  assert.equal((await fetch(base+'/feature/AI_Assistant/aiPanel.js')).status,200);
  assert.equal((await fetch(base+'/feature/AI_Assistant/ai.css')).status,200);
  assert.equal((await fetch(base+'/Modules/AI_Assistant/Backend/providers.js')).status,404);
  assert.equal((await fetch(base+'/feature/AI_Assistant/Backend/providers.js')).status,404);
  await post(account(),'/ai/1/chat',{prompt:'Public question',publicOnly:true},401);
  await post(Y,'/ai/1/papers',{prompt:'Public topic',publicOnly:true},403);
  await post(O,'/ai/1/chat',{prompt:'Public question'},400);
  await post(O,'/ai/1/chat',{prompt:'Public question',publicOnly:true,history:[{role:'assistant',text:'invalid'}]},400);
  await post(O,'/ai/1/chat',{prompt:'Public question',publicOnly:true},503);
  await post(O,'/ai/1/papers',{prompt:'Public topic',publicOnly:true},503);
 });
 await check('Pending invitations do not grant membership; recipient alone accepts',async()=>{const i=await send(O,'Supervisor','supervisor');await get(S,'/projects/1',403);assert.equal((await get(S,'/invitations')).invitations[0].invitation_id,i.invitation_id);await respond(M,i,'accept',404);await respond(S,i);assert.equal((await get(S,'/projects/1')).project.project_role,'supervisor');await respond(S,i,'accept',404);});
 await check('Lead and supervisor can invite ordinary members; elevated roles restricted',async()=>{await respond(L,await send(O,'Lead','lead'));await send(S,'Member','lead',403);await send(M,'Outsider','member',403);const i=await send(S,'Member');await respond(M,i,'decline');await get(M,'/projects/1',403);const retry=await send(L,'Member');await post(O,'/team/1/direct',{email:email('Member')},409);await respond(M,retry);await get(M,'/projects/1');});
 await check('Owner protected; leave cancels outgoing invites and supports rejoining',async()=>{await post(O,'/projects/1/leave',{},403);await post(Y,'/projects/1/leave',{},403);const pending=await send(S,'Outsider');await post(S,'/projects/1/leave',{});await get(S,'/projects/1',403);assert.equal((await get(Y,'/invitations')).invitations.length,0);await respond(Y,pending,'accept',404);await respond(S,await send(O,'Supervisor','supervisor'));await post(M,'/projects/1/leave',{});await get(M,'/projects/1',403);await respond(M,await send(O,'Member'));});
 await check('AI history persists through logout and login, is private, and rejects stale writes',async()=>{
  const a='/ai/1/history',h={chats:[{id:1,title:'Test',messages:[{role:'user',mode:'chat',text:'Public question'},{role:'assistant',text:'Public answer'}],busy:false,error:''}],selected:1};
  await get(account(),a,401);await get(Y,a,403);await get(M,'/ai/99/history',403);
  assert.equal((await get(M,a)).revision,0);assert.equal((await req(M,'PUT',a,{revision:0,history:h})).revision,1);
  assert.equal((await get(O,a)).history.chats.length,0);await req(M,'PUT',a,{revision:0,history:h},409);
  await req(M,'PUT',a,{revision:1,history:{chats:[{id:1}],selected:1}},400);
  await post(M,'/auth/logout',{});await get(M,a,401);await post(M,'/auth/login',{email:email('Member'),password});assert.deepEqual((await get(M,a)).history,h);
  await req(M,'PUT',a,{revision:1,history:{chats:[],selected:null}});assert.equal((await get(M,a)).history.chats.length,0);
  await req(M,'PUT',a,{revision:2,history:h});
 });
 await check('Open task guard prevents orphaned assignments',async()=>{await respond(X,await send(O,'Assigned'));await post(X,'/projects/1/leave',{},409);await get(X,'/projects/1');});
 await check('Profile photo can be added, read and removed later',async()=>{const image=await fs.readFile(path.join(root,'Tests/Fixtures/uat_avatar.jpg'));await post(M,'/profile/avatar',{image_data:'data:image/jpeg;base64,'+image.toString('base64')});assert((await get(M,'/profile/avatar')).equals(image));assert.equal((await get(M,'/auth/me')).user.has_avatar,true);await req(M,'DELETE','/profile/avatar');await get(M,'/profile/avatar',404);});
 await check('Scoped raw library upload/download and outsider denial',async()=>{const bytes=Buffer.from('synthetic file');const f=await req(M,'POST','/library/1/files',bytes,201,{'Content-Type':'application/octet-stream','X-File-Name':'test.txt','X-File-Category':'other'});assert((await get(O,'/library/1/files/'+f.file_id+'/download')).equals(bytes));await get(Y,'/library/1/files/'+f.file_id+'/download',403);});
 await check('Logout revokes current token, preserves other tab; login again is isolated',async()=>{const old={...M};await post(M,'/auth/logout',{});await get(old,'/auth/me',401);assert.equal((await get(O,'/auth/me')).user.full_name,'Owner');await post(M,'/auth/login',{email:email('Member'),password});assert.equal((await get(M,'/auth/me')).user.full_name,'Member');await get(old,'/auth/me',401);});
 await check('Account deletion verifies password, confirmation, ownership and open tasks',async()=>{
  const body={current_password:password,confirmation:'DELETE'};
  await req(M,'DELETE','/profile',{...body,confirmation:'NO'},400);
  await req(M,'DELETE','/profile',{...body,current_password:'wrong'},403);
  await get(M,'/auth/me');await req(O,'DELETE','/profile',body,409);await req(X,'DELETE','/profile',body,409);
 });
 await check('Delete member account, revoke both tabs, retain shared file, allow email reuse',async()=>{
  const second=account();await post(second,'/auth/login',{email:email('Member'),password});const old={...M};
  const image=await fs.readFile(path.join(root,'Tests/Fixtures/uat_avatar.jpg'));await post(M,'/profile/avatar',{image_data:'data:image/jpeg;base64,'+image.toString('base64')});
  const result=await req(M,'DELETE','/profile',{current_password:password,confirmation:'DELETE'});assert.equal(result.history_retained,true);assert.equal(result.avatar_cleanup_pending,false);
  await get(old,'/auth/me',401);await get(second,'/auth/me',401);await post(second,'/auth/login',{email:email('Member'),password},401);
  assert.equal((await get(O,'/auth/me')).user.full_name,'Owner');assert((await get(O,'/library/1/files/1/download')).equals(Buffer.from('synthetic file')));assert.equal((await get(O,'/library/1')).files[0].uploaded_by_name,'Former researcher');
  const fresh=await post(second,'/auth/register',{full_name:'Member again',email:email('Member'),password,institution:'Test',department:'ICE',academic_title:'Researcher'},201);assert.notEqual(fresh.user.user_id,4);await get(second,'/projects/1',403);
  const removed=await req(second,'DELETE','/profile',{current_password:password,confirmation:'DELETE'});assert.equal(removed.history_retained,false);await get(second,'/auth/me',401);
 });
 await check('Server restart invalidates still-held cookies',async()=>{await stop();await start();await get(O,'/auth/me',401);await get(M,'/auth/me',401);});
 console.log(`RESULT | ${checks} passed | synthetic database only`);
}catch(e){console.error(log);throw e;}finally{await stop();await fs.rm(tmp,{recursive:true,force:true});}
