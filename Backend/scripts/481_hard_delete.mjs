// Run with the backend STOPPED. Never disable foreign key checks.
// --check is read-only; --test creates only a uniquely named disposable schema.
// --apply requires a verified backup, tests the exact legacy-to-new migration first.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import {accountFks,assertDeletionSchema,hardDeleteAccount} from '../../Modules/Profile/Backend/accountDeletion.js';
import schema from './schema.cjs';
const backend=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.dirname(backend);
const mode=process.argv[2]||'--check';
const flag=process.argv[3];
assert(['--check','--test','--apply','--purge'].includes(mode),'Use --check, --test, --apply or --purge');
if(['--apply','--purge'].includes(mode))assert(flag==='--backup-confirmed','Verified database backup required.');
const conf=dotenv.parse(await fs.readFile(path.join(backend,'.env'),'utf8'));
const host=conf.DB_HOST||'127.0.0.1',live=conf.DB_NAME||'researchbridge';
assert(['localhost','127.0.0.1','::1'].includes(host),'Local MySQL only');
assert(live==='researchbridge','Expected database researchbridge; refusing another target');
const settings={host,port:Number(conf.DB_PORT||3306),user:conf.DB_USER||'root',password:conf.DB_PASSWORD||'',multipleStatements:false};
const qid=s=>{assert(/^[a-zA-Z0-9_]+$/.test(s));return '`'+s+'`';};
const legacy=JSON.parse(await fs.readFile(path.join(root,'Tests','Fixtures','481_legacy_tables.json'),'utf8'));
const direct=[['task_submissions','reviewed_by','fk_submission_reviewer'],['progress_updates','reviewed_by','fk_progress_reviewer'],['activity_logs','actor_id','fk_activity_actor'],['team_join_requests','reviewed_by','fk_join_reviewer']];
const fixed=[['research_projects','owner_id','RESTRICT'],['project_invitations','invited_user_id','RESTRICT'],['project_invitations','invited_by','RESTRICT'],['notifications','recipient_id','RESTRICT'],['team_join_requests','user_id','RESTRICT'],['profile_items','user_id','CASCADE']];
const ruleIs=(r,rule)=>r.delete_rule===rule||(rule==='RESTRICT'&&r.delete_rule==='NO ACTION');
const marker=`account_status='disabled' AND full_name='Deleted researcher' AND password_hash='deleted' AND email REGEXP '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@deleted[.]invalid$' AND institution IS NULL AND department IS NULL AND academic_title IS NULL AND research_interests IS NULL AND phone IS NULL AND bio IS NULL AND avatar_filename IS NULL`;
async function inspect(c,{allowPartial=false}={}){
  const [tables]=await c.query("SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
  const actualTables=schema.tables.filter(name=>name!=='ai_chat_history'||tables.some(t=>t.name===name)); const expectedFixed=[...fixed,...(actualTables.includes('ai_chat_history')?[['ai_chat_history','user_id','CASCADE']]:[])];
  assert.deepEqual(tables.map(x=>x.name).sort(),[...actualTables].sort(),'Unexpected/missing base tables; stop.');
  const [allFks]=await c.query(`SELECT k.TABLE_NAME t,k.COLUMN_NAME col,k.REFERENCED_TABLE_NAME parent,k.REFERENCED_COLUMN_NAME parent_col,k.CONSTRAINT_NAME name,k.ORDINAL_POSITION pos,r.DELETE_RULE rule_name FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL`);
  // Compare all unchanged relationships to the released SQL, including composite order.
  const unchangedExpected=[];
  for(const name of actualTables){const sql=await fs.readFile(path.join(root,'Database','Table_Create',String(schema.tables.indexOf(name)+1).padStart(2,'0')+'_'+name+'.sql'),'utf8');
    for(const match of sql.matchAll(/FOREIGN KEY\s*\(([^)]+)\)\s*REFERENCES\s+(\w+)\s*\(([^)]+)\)\s*ON DELETE\s+(RESTRICT|CASCADE|SET NULL)/gi)){
      if(match[2]==='users')continue;
      const child=match[1].split(',').map(s=>s.trim()),parent=match[3].split(',').map(s=>s.trim());
      unchangedExpected.push([name,match[2],match[4],child,parent]);
    }
  }
  const groups=new Map();for(const r of allFks.filter(x=>x.parent!=='users')){const key=r.t+'.'+r.name;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
  assert.equal(groups.size,unchangedExpected.length,'Unexpected non-user foreign keys');
  for(const [t,p,rule,child,parent] of unchangedExpected)assert([...groups.values()].some(g=>{g.sort((a,b)=>a.pos-b.pos);return g.length===child.length&&g.every((x,i)=>x.t===t&&x.parent===p&&x.col===child[i]&&x.parent_col===parent[i]&&(x.rule_name===rule||(rule==='RESTRICT'&&x.rule_name==='NO ACTION')));}),`Unexpected relationship ${t} -> ${p}`);
  const refs=await accountFks(c);
  const find=(t,col)=>refs.filter(x=>x.table_name===t&&x.column_name===col);
  for(const [t,col,rule] of expectedFixed){const a=find(t,col);assert(a.length===1&&ruleIs(a[0],rule),`Unexpected ${t}.${col} constraint`);}
  for(const r of refs)assert(expectedFixed.some(([t,col])=>r.table_name===t&&r.column_name===col)|| (r.table_name==='project_members'&&['user_id','active_user_id'].includes(r.column_name)&&ruleIs(r,'RESTRICT'))||direct.some(([t,col])=>r.table_name===t&&r.column_name===col&&(ruleIs(r,'RESTRICT')||ruleIs(r,'SET NULL'))),'Unknown user foreign key');
  for(const [t,col] of direct){const a=find(t,col);assert(a.length<=1&&(allowPartial||a.length===1),`Missing/duplicate ${t}.${col} constraint`);}
  const oldMember=find('project_members','user_id'),newMember=find('project_members','active_user_id');assert(oldMember.length<=1&&newMember.length<=1&&(allowPartial||oldMember.length+newMember.length===1),'Unexpected membership FK');
  const [columns]=await c.query("SELECT COLUMN_NAME name, EXTRA extra, GENERATION_EXPRESSION expr FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_members' AND COLUMN_NAME='active_user_id'");
  if(columns.length){console.log("[DEBUG]", JSON.stringify(columns[0]));const expr=String(columns[0].expr).replace(/[`()\s]/g,'').toLowerCase().replace(/_utf8mb4/g,'').replace(/_utf8mb3/g,'').split(String.fromCharCode(92,39)).join(String.fromCharCode(39));assert(columns[0].extra.includes('STORED GENERATED')&&expr==="casewhenmember_status='active'thenuser_idelsenullend",'Unexpected active_user_id expression');}
  const old=oldMember.length===1&&!newMember.length&&!columns.length&&direct.every(([t,col])=>find(t,col).length===1&&ruleIs(find(t,col)[0],'RESTRICT'));
  const current=!oldMember.length&&newMember.length===1&&columns.length===1&&direct.every(([t,col])=>find(t,col).length===1&&ruleIs(find(t,col)[0],'SET NULL'));
  if(current)await assertDeletionSchema(c);
  const [[n]]=await c.query(`SELECT COUNT(*) n FROM users WHERE ${marker}`);
  console.log(`${old?'LEGACY':current?'READY':'PARTIAL'} | ${actualTables.length} tables | ${groups.size+refs.length} foreign keys | ${n.n} legacy deleted-account rows`);
  return {old,current,refs,columns};
}
async function migrate(c){
  let state=await inspect(c,{allowPartial:true});
  if(!state.columns.length)await c.query("ALTER TABLE project_members ADD COLUMN active_user_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN member_status='active' THEN user_id ELSE NULL END) STORED");
  let refs=await accountFks(c);
  if(!refs.some(r=>r.table_name==='project_members'&&r.column_name==='active_user_id'))await c.query('ALTER TABLE project_members ADD CONSTRAINT fk_member_active_user FOREIGN KEY (active_user_id) REFERENCES users(user_id) ON DELETE RESTRICT');
  const old=refs.find(r=>r.table_name==='project_members'&&r.column_name==='user_id');
  if(old)await c.query('ALTER TABLE project_members DROP FOREIGN KEY '+qid(old.constraint_name));
  for(const [table,col,name] of direct){
    refs=await accountFks(c);const existing=refs.find(r=>r.table_name===table&&r.column_name===col);
    if(existing&&ruleIs(existing,'SET NULL'))continue;
    if(existing)await c.query(`ALTER TABLE ${qid(table)} DROP FOREIGN KEY ${qid(existing.constraint_name)}`);
    if(col==='actor_id')await c.query('ALTER TABLE activity_logs MODIFY COLUMN actor_id BIGINT UNSIGNED NULL');
    await c.query(`ALTER TABLE ${qid(table)} ADD CONSTRAINT ${qid(name)} FOREIGN KEY (${qid(col)}) REFERENCES users(user_id) ON DELETE SET NULL`);
  }
  const objects=await fs.readFile(path.join(root,'Database','Queries','07_database_objects.sql'),'utf8');
  const view=objects.match(/CREATE OR REPLACE VIEW v_assigned_tasks AS[\s\S]*?;/)[0];await c.query(view);
  state=await inspect(c);assert(state.current);console.log('[PASS] Hard-deletion schema verified');
}
async function purge(c){
  await assertDeletionSchema(c);await c.beginTransaction();
  try {
    const [rows]=await c.query(`SELECT user_id FROM users WHERE ${marker} FOR UPDATE`);
    for(const {user_id:id} of rows){
      const [[owner]]=await c.query('SELECT COUNT(*) n FROM research_projects WHERE owner_id=?',[id]);
      const [[open]]=await c.query("SELECT COUNT(*) n FROM task_assignees a JOIN tasks t ON t.task_id=a.task_id WHERE a.user_id=? AND a.assignee_status<>'approved' AND t.task_status NOT IN ('completed','cancelled')",[id]);
      assert(!Number(owner.n)&&!Number(open.n),'Legacy row still owns research or unresolved tasks; no rows removed.');
      await hardDeleteAccount(c,id);
    }
    await c.commit();console.log(`[PASS] ${rows.length} exact legacy anonymized user row(s) permanently removed`);
  }catch(e){await c.rollback();throw e;}
}
async function test(){
  const c=await mysql.createConnection(settings),testDb='researchbridge_481_test_'+randomBytes(8).toString('hex');let made=false;
  try{
    await c.query('CREATE DATABASE '+qid(testDb)+' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');made=true;await c.query('USE '+qid(testDb));
    for(let i=0;i<schema.tables.length;i++){const name=schema.tables[i];await c.query(legacy[name]||await fs.readFile(path.join(root,'Database','Table_Create',String(i+1).padStart(2,'0')+'_'+name+'.sql'),'utf8'));}
    const [[{db}]]=await c.query('SELECT DATABASE() db');assert.equal(db,testDb);
    await c.query("INSERT INTO users(user_id,full_name,email,password_hash,account_status) VALUES(1,'Owner','owner@example.invalid','test','active'),(2,'Deleted researcher','12345678-1234-1234-1234-123456789abc@deleted.invalid','deleted','disabled'),(3,'Active researcher','active@example.invalid','test','active'),(4,'Deleted researcher','real@example.invalid','test','disabled')");
    await c.query("INSERT INTO research_projects(project_id,owner_id,title) VALUES(1,1,'Synthetic project')");
    await c.query("INSERT INTO project_members(project_id,user_id,project_role,member_status) VALUES(1,1,'owner','active'),(1,2,'member','removed'),(1,3,'member','active')");
    await c.query("INSERT INTO tasks(task_id,project_id,created_by,title,task_status) VALUES(1,1,2,'Shared task','completed')");
    await c.query("INSERT INTO task_assignees(project_id,task_id,user_id,assignee_status) VALUES(1,1,2,'approved')");
    await c.query("INSERT INTO task_submissions(task_id,submitted_by,submission_text,submission_status,reviewed_by) VALUES(1,2,'Preserved submission','approved',2)");
    await c.query("INSERT INTO messages(project_id,sender_id,message_text) VALUES(1,2,'Preserved message')");
    await c.query("INSERT INTO project_files(project_id,uploaded_by,original_name,stored_name,file_size) VALUES(1,2,'paper.pdf','synthetic.pdf',100)");
    await c.query("INSERT INTO paper_references(project_id,added_by,title) VALUES(1,2,'Paper')");
    await c.query("INSERT INTO progress_updates(project_id,author_id,accomplishments,reviewed_by) VALUES(1,2,'Progress',2)");
    await c.query("INSERT INTO meetings(project_id,created_by,title,scheduled_at) VALUES(1,2,'Meeting','2026-12-03 12:00:00')");
    await c.query("INSERT INTO activity_logs(project_id,actor_id,action_name,entity_type) VALUES(1,2,'create','message')");
    await c.query("INSERT INTO team_join_requests(project_id,user_id,request_status,reviewed_by) VALUES(1,3,'approved',2)");
    await c.query("INSERT INTO project_invitations(project_id,invited_user_id,invited_by) VALUES(1,3,2)");
    await c.query("INSERT INTO notifications(recipient_id,project_id,notification_text) VALUES(2,1,'Private')");
    await c.query("INSERT INTO profile_items(user_id,item_type,title) VALUES(2,'other','Private')");
    assert((await inspect(c)).old);await migrate(c);await migrate(c);await purge(c);
    const [[count]]=await c.query('SELECT COUNT(*) n FROM users WHERE user_id=2');assert.equal(Number(count.n),0);
    for(const t of ['tasks','task_assignees','task_submissions','messages','project_files','paper_references','progress_updates','meetings','activity_logs','team_join_requests']){const [[n]]=await c.query('SELECT COUNT(*) n FROM '+qid(t));assert.equal(Number(n.n),1,t);}
    for(const t of ['project_invitations','notifications','profile_items']){const [[n]]=await c.query('SELECT COUNT(*) n FROM '+qid(t));assert.equal(Number(n.n),0,t);}
    for(const [t,col] of direct){const [[n]]=await c.query(`SELECT COUNT(*) n FROM ${qid(t)} WHERE ${qid(col)} IS NULL`);assert.equal(Number(n.n),1,t);}
    const [[member]]=await c.query('SELECT member_status,active_user_id FROM project_members WHERE user_id=2');assert.equal(member.member_status,'removed');assert.equal(member.active_user_id,null);
    const [[view]]=await c.query('SELECT assigned_to FROM v_assigned_tasks');assert.equal(view.assigned_to,'Former researcher');
    await assert.rejects(c.query("UPDATE project_members SET member_status='active' WHERE user_id=2"),e=>e.code==='ER_NO_REFERENCED_ROW_2');
    await assert.rejects(c.query('DELETE FROM users WHERE user_id=3'),e=>e.code==='ER_ROW_IS_REFERENCED_2');
    await assert.rejects(c.query('DELETE FROM users WHERE user_id=1'),e=>e.code==='ER_ROW_IS_REFERENCED_2');
    const [[unrelated]]=await c.query('SELECT COUNT(*) n FROM users WHERE user_id=4');assert.equal(Number(unrelated.n),1);
    await c.beginTransaction();await hardDeleteAccount(c,3);await c.rollback();const [[rollback]]=await c.query('SELECT COUNT(*) n FROM users WHERE user_id=3');assert.equal(Number(rollback.n),1);
    await c.beginTransaction();await hardDeleteAccount(c,3);await c.commit();const [[removed]]=await c.query('SELECT COUNT(*) n FROM users WHERE user_id=3');assert.equal(Number(removed.n),0);
    const [[noMembership]]=await c.query('SELECT COUNT(*) n FROM project_members WHERE user_id=3');assert.equal(Number(noMembership.n),0);
    console.log('[PASS] Legacy migration, idempotency, exact tombstone purge, all historical rows, FK guards, rollback and unused-membership cleanup');
  }finally{try{if(made)await c.query('DROP DATABASE '+qid(testDb));}finally{await c.end();}}
}
try{
  if(mode==='--test'||mode==='--apply')await test();
  if(mode!=='--test'){
    const c=await mysql.createConnection({...settings,database:live});
    try{const state=await inspect(c,{allowPartial:true});if(mode==='--apply')await migrate(c);if(mode==='--purge'){assert(state.current,'Finish migration before purge');await purge(c);}if(mode==='--check')console.log('[READ ONLY] No changes made.');}finally{await c.end();}
  }
}catch(e){console.error('[STOP]',e.message);console.error('Keep backend stopped on a migration failure. DDL is not transactional; use the verified backup or inspect and resume safely.');process.exitCode=1;}
