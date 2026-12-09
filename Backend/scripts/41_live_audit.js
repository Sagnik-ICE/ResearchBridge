// Read-only database and storage audit. Run from Backend after installing Build 4.1.
import { db } from '../../Core/Database_Connection/db.js';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
let failed=0, warnings=0;
const report=(label,ok,detail)=>{console.log(`${ok?'PASS':'FAIL'} | ${label} | ${detail}`);if(!ok)failed++;};
const warn=(label,n)=>{console.log(`${n?'WARN':'PASS'} | ${label} | ${n}`);if(n)warnings++;};
const expected=['users','research_projects','project_members','project_invitations','milestones','tasks','task_assignees','task_submissions','messages','project_files','paper_references','progress_updates','meetings','notifications','activity_logs','team_access','team_join_requests','profile_items','ai_chat_history'];
async function zero(label,sql){const [[row]]=await db.query(sql);report(label,Number(row.n)===0,Number(row.n));}
async function storage(label,dir,records){
  const names=new Set(records.map(r=>r.name));let missing=0,wrongSize=0,invalid=0;
  for(const row of records){if(!row.name||path.basename(row.name)!==row.name||/[\\/]/.test(row.name)){invalid++;continue;}
    try{const file=await stat(path.join(dir,row.name));if(!file.isFile())missing++;else if(row.bytes!=null&&file.size!==Number(row.bytes))wrongSize++;}catch(err){if(err.code==='ENOENT')missing++;else throw err;}}
  let entries=[];try{entries=await readdir(dir,{withFileTypes:true});}catch(err){if(err.code!=='ENOENT')throw err;}
  report(`${label}: missing/invalid/size mismatch`,missing+wrongSize+invalid===0,`${missing}/${invalid}/${wrongSize}`);
  warn(`${label}: unreferenced files (do not delete automatically)`,entries.filter(x=>x.isFile()&&!names.has(x.name)).length);
}
try{
 const [tables]=await db.query("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 const names=new Set(tables.map(t=>t.name));const absent=expected.filter(t=>!names.has(t));report('19 expected tables present',!absent.length&&names.size===19,`${names.size} tables; missing: ${absent.join(', ')||'none'}`);
 const required={ai_chat_history:['user_id','project_id','revision','history_json'],project_members:['active_user_id'],users:['avatar_filename','session_version','institution'],tasks:['category','due_date','milestone_id'],meetings:['meeting_location','agenda','scheduled_at'],progress_updates:['review_status','feedback','reviewed_by','reviewed_at'],team_access:['team_code','password_hash'],team_join_requests:['request_status','reviewed_by'],profile_items:['item_type','visit_url'],project_files:['file_category','stored_name']};
 const [cols]=await db.query('SELECT TABLE_NAME AS t,COLUMN_NAME AS c,COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()');const columnSet=new Set(cols.map(x=>x.t+'.'+x.c));const missing=Object.entries(required).flatMap(([t,fields])=>fields.filter(c=>!columnSet.has(t+'.'+c)).map(c=>t+'.'+c));report('Required migration fields',!missing.length,missing.join(', ')||'present');
 if(absent.length||missing.length)throw new Error('Schema is incomplete; apply only the missing earlier migrations.');
 const category=cols.find(x=>x.t==='project_files'&&x.c==='file_category')?.type||'';report('All eight file categories',['literature','dataset','manuscript','results','other','review','models','presentations'].every(c=>category.includes("'"+c+"'")),category);
 await zero('Active memberships without live users',`SELECT COUNT(*) n FROM project_members m LEFT JOIN users u ON u.user_id=m.active_user_id WHERE m.member_status='active' AND u.user_id IS NULL`);
 await zero('Removed accounts with unresolved assignments',`SELECT COUNT(*) n FROM task_assignees a JOIN tasks t ON t.task_id=a.task_id LEFT JOIN users u ON u.user_id=a.user_id WHERE u.user_id IS NULL AND a.assignee_status<>'approved' AND t.task_status NOT IN ('completed','cancelled')`);
 await zero('Project owner missing or inactive membership',`SELECT COUNT(*) n FROM research_projects p LEFT JOIN project_members m ON m.project_id=p.project_id AND m.user_id=p.owner_id AND m.project_role='owner' AND m.member_status='active' WHERE m.user_id IS NULL`);
 await zero('Additional active owner roles',`SELECT COUNT(*) n FROM project_members m JOIN research_projects p ON p.project_id=m.project_id WHERE m.member_status='active' AND m.project_role='owner' AND m.user_id<>p.owner_id`);
 await zero('Task assignment outside project',`SELECT COUNT(*) n FROM task_assignees a LEFT JOIN tasks t ON t.task_id=a.task_id AND t.project_id=a.project_id LEFT JOIN project_members m ON m.project_id=a.project_id AND m.user_id=a.user_id WHERE t.task_id IS NULL OR m.user_id IS NULL`);
 await zero('Task without assignees',`SELECT COUNT(*) n FROM tasks t LEFT JOIN task_assignees a ON a.task_id=t.task_id WHERE a.task_id IS NULL`);
 await zero('Completed task with unresolved assignee',`SELECT COUNT(DISTINCT t.task_id) n FROM tasks t JOIN task_assignees a ON a.task_id=t.task_id WHERE t.task_status='completed' AND a.assignee_status<>'approved'`);
 await zero('Open assignment belonging to removed member',`SELECT COUNT(*) n FROM task_assignees a JOIN tasks t ON t.task_id=a.task_id JOIN project_members m ON m.project_id=a.project_id AND m.user_id=a.user_id WHERE m.member_status='removed' AND a.assignee_status<>'approved' AND t.task_status NOT IN ('completed','cancelled')`);
 await zero('More than one pending submission for same assignment',`SELECT COUNT(*) n FROM (SELECT task_id,submitted_by FROM task_submissions WHERE submission_status='pending' GROUP BY task_id,submitted_by HAVING COUNT(*)>1) x`);
 await zero('Submitted assignments with no pending submission',`SELECT COUNT(*) n FROM task_assignees a WHERE a.assignee_status='submitted' AND NOT EXISTS (SELECT 1 FROM task_submissions s WHERE s.task_id=a.task_id AND s.submitted_by=a.user_id AND s.submission_status='pending')`);
 await zero('Pending join request for active member',`SELECT COUNT(*) n FROM team_join_requests r JOIN project_members m ON m.project_id=r.project_id AND m.user_id=r.user_id WHERE r.request_status='pending' AND m.member_status='active'`);
 await zero('Projects exceeding 1 GB quota',`SELECT COUNT(*) n FROM (SELECT project_id FROM project_files GROUP BY project_id HAVING SUM(file_size)>1073741824) q`);
 const [files]=await db.query('SELECT stored_name AS name,file_size AS bytes FROM project_files');await storage('Library',path.resolve(here,'../storage/research_files'),files);
 const [avatars]=await db.query('SELECT avatar_filename AS name FROM users WHERE avatar_filename IS NOT NULL');await storage('Avatars',path.resolve(here,'../../private_uploads/avatars'),avatars);
 const [[fk]]=await db.query("SELECT COUNT(*) AS n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()");report('Foreign key constraints',Number(fk.n)===31,Number(fk.n));
 const [[legacy]]=await db.query('SELECT (SELECT COUNT(*) FROM milestones) AS milestones,(SELECT COUNT(*) FROM progress_updates) AS progress_updates,(SELECT COUNT(*) FROM paper_references) AS paper_references');console.log('INFO | Historical rows (retain for Build 4.2 review) | '+JSON.stringify(legacy));
 console.log(`RESULT | ${failed} failed checks; ${warnings} warning groups. No records changed.`);
}catch(err){console.error('Audit stopped:',err.message);failed++;}finally{await db.end();process.exitCode=failed?1:0;}
