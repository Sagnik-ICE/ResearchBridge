// Additive migration only. Run with the backend stopped and a verified database backup.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
const backend=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.dirname(backend),mode=process.argv[2]||'--check';
const schema=await fs.readFile(path.join(root,'Database/Table_Create/19_ai_chat_history.sql'),'utf8');
const conf=dotenv.parse(await fs.readFile(path.join(backend,'.env'),'utf8'));
const host=conf.DB_HOST||'127.0.0.1',live=conf.DB_NAME||'researchbridge';
assert(['127.0.0.1','localhost','::1'].includes(host)&&live==='researchbridge','Local researchbridge only');
assert(['--check','--test','--apply'].includes(mode));
if(mode==='--apply')assert(process.argv.includes('--backup-confirmed'),'Backup required');
const settings={host,port:Number(conf.DB_PORT||3306),user:conf.DB_USER||'root',password:conf.DB_PASSWORD||'',multipleStatements:false};
async function verify(c){
  const [cols]=await c.query("SELECT COLUMN_NAME name,COLUMN_TYPE type,IS_NULLABLE nullable FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_chat_history' ORDER BY ORDINAL_POSITION");
  assert.deepEqual(cols.map(x=>x.name),['user_id','project_id','revision','history_json','updated_at']);
  assert(cols.every(x=>x.nullable==='NO'));assert(/^bigint(?:\(\d+\))? unsigned$/.test(cols[0].type));assert.equal(cols[1].type,cols[0].type);assert(/^int(?:\(\d+\))? unsigned$/.test(cols[2].type));assert.equal(cols[3].type,'json');assert.equal(cols[4].type,'timestamp');
  const [pk]=await c.query("SELECT COLUMN_NAME name FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_chat_history' AND CONSTRAINT_NAME='PRIMARY' ORDER BY ORDINAL_POSITION");assert.deepEqual(pk.map(x=>x.name),['user_id','project_id']);
  const [fks]=await c.query("SELECT k.COLUMN_NAME col,k.REFERENCED_TABLE_NAME parent,k.REFERENCED_COLUMN_NAME parent_col,r.DELETE_RULE rule_name FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='ai_chat_history' AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.COLUMN_NAME");
  assert.deepEqual(fks.map(x=>[x.col,x.parent,x.parent_col,x.rule_name]),[['project_id','research_projects','project_id','CASCADE'],['user_id','users','user_id','CASCADE']]);
  const [[engine]]=await c.query("SELECT ENGINE engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_chat_history'");assert.equal(engine.engine,'InnoDB');
}
async function inspect(c){
  const [[counts]]=await c.query("SELECT (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE') tables_n,(SELECT COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()) fk_n,(SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_chat_history') present");
  const present=Number(counts.present);assert.equal(Number(counts.tables_n),18+present);assert.equal(Number(counts.fk_n),29+2*present);
  if(present)await verify(c);console.log(`${present?'READY':'PENDING'} | ${counts.tables_n} tables | ${counts.fk_n} foreign keys`);return present;
}
async function test(){
  const c=await mysql.createConnection(settings),name='researchbridge_ai_history_test_'+randomBytes(8).toString('hex');let created=false;
  try{await c.query('CREATE DATABASE `'+name+'`');created=true;await c.query('USE `'+name+'`');
    await c.query('CREATE TABLE users(user_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB');await c.query('CREATE TABLE research_projects(project_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB');
    await c.query(schema);await c.query(schema);await verify(c);
    await c.query('INSERT INTO users VALUES(1),(2)');await c.query('INSERT INTO research_projects VALUES(1),(2)');
    await c.query("INSERT INTO ai_chat_history(user_id,project_id,revision,history_json) VALUES(1,1,1,'{}'),(2,1,1,'{}'),(1,2,1,'{}')");
    await assert.rejects(c.query("INSERT INTO ai_chat_history(user_id,project_id,revision,history_json) VALUES(3,1,1,'{}')"),e=>e.code==='ER_NO_REFERENCED_ROW_2');
    await c.query('DELETE FROM users WHERE user_id=2');const [[a]]=await c.query('SELECT COUNT(*) n FROM ai_chat_history');assert.equal(Number(a.n),2);
    await c.query('DELETE FROM research_projects WHERE project_id=1');const [[b]]=await c.query('SELECT COUNT(*) n FROM ai_chat_history');assert.equal(Number(b.n),1);
    console.log('[PASS] Isolated schema, idempotency, account and project cascade tests');
  }finally{try{if(created)await c.query('DROP DATABASE `'+name+'`');}finally{await c.end();}}
}
try{
 if(mode==='--test'||mode==='--apply')await test();
 if(mode!=='--test'){const c=await mysql.createConnection({...settings,database:live});try{const present=await inspect(c);if(mode==='--apply'&&!present){await c.query(schema);await inspect(c);console.log('[PASS] Only the AI history table was added.');}}finally{await c.end();}}
}catch(error){console.error('[STOP]',error.message);process.exitCode=1;}
