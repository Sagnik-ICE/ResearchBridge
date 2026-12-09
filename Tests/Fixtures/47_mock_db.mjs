import { requiredAccountFks } from '../../Modules/Profile/Backend/accountDeletion.js';
// Synthetic in-memory DB adapter for isolated HTTP regression tests only.
// Does not implement MySQL semantics, locking, constraints or transaction isolation.
const users=new Map(), members=new Map(), invites=new Map(), notes=[], files=new Map(),aiHistory=new Map();
let uid=0,iid=0,fid=0;
const project={project_id:1,owner_id:1,title:'Synthetic research',research_area:'ICE',summary:'Test',project_status:'active',created_at:'2026-12-03'};
const row=v=>[v?[structuredClone(v)]:[]], rows=v=>[structuredClone(v)], result=v=>[v], u=id=>users.get(Number(id)), m=id=>members.get(Number(id)), inv=id=>[...invites.values()].find(i=>String(i.invitation_id)===String(id));
const active=id=>m(id)?.member_status==='active';
export const db={async query(sql,p=[]){
 const q=sql.replace(/\s+/g,' ').trim();
 if(q.includes('information_schema.KEY_COLUMN_USAGE'))return rows([...requiredAccountFks,['research_projects','owner_id','RESTRICT'],['project_invitations','invited_user_id','RESTRICT'],['project_invitations','invited_by','RESTRICT'],['notifications','recipient_id','RESTRICT'],['team_join_requests','user_id','RESTRICT'],['profile_items','user_id','CASCADE'],['ai_chat_history','user_id','CASCADE']].map(([table_name,column_name,delete_rule])=>({table_name,column_name,delete_rule})));
 if(q.startsWith('SELECT revision')&&q.includes('FROM ai_chat_history'))return row(aiHistory.get(p[0]+':'+p[1]));
 if(q.startsWith('INSERT INTO ai_chat_history')){const [user,project,revision,history_json]=p;aiHistory.set(user+':'+project,{revision,history_json});return result({affectedRows:1});}
 if(q.startsWith('UPDATE ai_chat_history')){const [revision,history_json,user,project]=p;aiHistory.set(user+':'+project,{revision,history_json});return result({affectedRows:1});}
 if(q==='SELECT 1')return rows([{ok:1}]);
 if(q.startsWith('INSERT INTO users ')){
  const [full_name,email,password_hash,institution,department,academic_title]=p;
  if([...users.values()].some(x=>x.email===email))throw Object.assign(new Error('duplicate'),{code:'ER_DUP_ENTRY'});
  const user_id=++uid;users.set(user_id,{user_id,full_name,email,password_hash,institution,department,academic_title,avatar_filename:null,account_status:'active',session_version:1});
  if(user_id===1)members.set(user_id,{user_id,project_role:'owner',member_status:'active'});return result({insertId:user_id});
 }
 if(q==='SELECT COUNT(*) AS total FROM research_projects WHERE owner_id=?')return rows([{total:Number(p[0])===1?1:0}]);
 if(q.includes('FROM task_assignees a')&&q.includes('WHERE a.user_id=?'))return rows([{total:Number(p[0])===5?1:0}]);
 if(q.startsWith('DELETE FROM profile_items')||q.startsWith('DELETE FROM team_join_requests'))return result({affectedRows:0});
 if(q==='DELETE FROM notifications WHERE recipient_id=?'){for(let i=notes.length-1;i>=0;i--)if(String(notes[i].recipient_id)===String(p[0]))notes.splice(i,1);return result({affectedRows:1});}
 if(q==='DELETE FROM project_invitations WHERE invited_user_id=? OR invited_by=?'){for(const [key,i] of invites)if(String(i.invited_user_id)===String(p[0])||String(i.invited_by)===String(p[0]))invites.delete(key);return result({affectedRows:1});}
 if(q.startsWith("UPDATE project_invitations SET invitation_status='cancelled'")&&q.includes('WHERE invited_by=')){for(const i of invites.values())if(i.invitation_status==='pending'&&String(i.invited_by)===String(p[0]))i.invitation_status='cancelled';return result({affectedRows:1});}
 if(q.startsWith("UPDATE project_members SET member_status='removed'")&&q.includes('WHERE user_id=')){if(m(p[0]))m(p[0]).member_status='removed';return result({affectedRows:1});}
 if(q.startsWith('DELETE m FROM project_members m')){if(![...files.values()].some(f=>String(f.uploaded_by)===String(p[0])))members.delete(Number(p[0]));return result({affectedRows:1});}
 if(q.startsWith('SELECT EXISTS(SELECT 1 FROM project_members'))return rows([{retained:m(p[0])?1:0}]);
 if(q==='DELETE FROM users WHERE user_id=?'){if(active(p[0])||[...invites.values()].some(i=>String(i.invited_by)===String(p[0])||String(i.invited_user_id)===String(p[0])))throw Object.assign(Error('referenced'),{code:'ER_ROW_IS_REFERENCED_2'});for(const k of aiHistory.keys())if(k.startsWith(p[0]+':'))aiHistory.delete(k);return result({affectedRows:users.delete(Number(p[0]))?1:0});}
 if(q.includes('FROM users WHERE email'))return row([...users.values()].find(x=>x.email===p[0]));
 if(q.includes('FROM users WHERE user_id'))return row(u(p[0]));
 if(q.startsWith('UPDATE users SET avatar_filename=')){u(p[1]).avatar_filename=p[0];return result({affectedRows:1});}
 if(q.startsWith('SELECT p.project_id, p.title, p.project_status, p.owner_id,'))return row(Number(p[0])===1&&m(p[1])?{...project,...m(p[1])}:null);
 if(q.startsWith('SELECT project_id, owner_id, title, project_status FROM research_projects'))return row(Number(p[0])===1?project:null);
 if(q.startsWith('SELECT project_role, member_status FROM project_members')||q.startsWith('SELECT member_status FROM project_members'))return row(Number(p[0])===1?m(p[1]):null);
 if(q.startsWith('SELECT project_id, owner_id, title, research_area,'))return row(Number(p[0])===1?project:null);
 if(q.startsWith('SELECT p.project_id, p.title, p.research_area, p.summary,'))return rows(active(p[0])?[{...project,...m(p[0]),member_count:[...members.values()].filter(x=>x.member_status==='active').length,task_count:0}]:[]);
 if(q.startsWith('SELECT i.invitation_id, i.project_id'))return rows([...invites.values()].filter(x=>x.invitation_status==='pending'&&Number(x.invited_user_id)===Number(p[0])).map(x=>({...x,project_title:project.title,invited_by:u(x.invited_by).full_name})));
 if(q.startsWith('SELECT invitation_id,invitation_status FROM project_invitations')||q.startsWith('SELECT invitation_id FROM project_invitations'))return row(invites.get(Number(p[1])));
 if(q.startsWith('INSERT INTO project_invitations ')){
  const [project_id,target,actor,role]=p;const key=Number(target);const old=invites.get(key);invites.set(key,{invitation_id:old?.invitation_id||++iid,project_id,invited_user_id:target,invited_by:actor,invited_role:role,invitation_status:'pending',created_at:'2026-12-03'});return result({affectedRows:1});
 }
 if(q.startsWith('SELECT project_id,invited_by FROM project_invitations')){const i=inv(p[0]);return row(i&&String(i.invited_user_id)===String(p[1])?i:null);}
 if(q.startsWith('SELECT i.*, p.project_status')){const i=inv(p[0]);return row(i?{...i,project_status:project.project_status}:null);}
 if(q.startsWith('INSERT INTO project_members ')){const [pid,who,role]=p;if(!active(who))members.set(Number(who),{user_id:Number(who),project_role:role,member_status:'active'});return result({affectedRows:1});}
 if(q.startsWith("UPDATE project_invitations SET invitation_status='cancelled'")){for(const i of invites.values())if(i.invitation_status==='pending'&&(String(i.invited_by)===String(p[1])||String(i.invited_user_id)===String(p[1])))i.invitation_status='cancelled';return result({affectedRows:1});}
 if(q.startsWith('UPDATE project_invitations SET invitation_status=?')){inv(p[1]).invitation_status=p[0];return result({affectedRows:1});}
 if(q.startsWith('UPDATE team_join_requests')||q.startsWith('INSERT INTO activity_logs'))return result({affectedRows:1});
 if(q.startsWith('SELECT COUNT(*) AS total FROM task_assignees'))return rows([{total:Number(p[1])===5?1:0}]);
 if(q.startsWith("UPDATE project_members SET member_status='removed'")){if(!active(p[1]))return result({affectedRows:0});m(p[1]).member_status='removed';return result({affectedRows:1});}
 if(q.startsWith('INSERT INTO notifications')){notes.push({recipient_id:Number(p[0]),project_id:Number(p[1]),notification_text:p[2],notification_id:notes.length+1,is_read:0,project_title:project.title,created_at:'2026-12-03'});return result({affectedRows:1});}
 if(q.startsWith('UPDATE notifications SET is_read=1')){for(const n of notes)if(n.recipient_id===Number(p[0])&&n.notification_text==='You received a research invitation.')n.is_read=1;return result({affectedRows:1});}
 if(q.startsWith('SELECT COALESCE(SUM(file_size),0) AS total FROM project_files'))return rows([{total:[...files.values()].reduce((s,f)=>s+f.file_size,0)}]);
 if(q.startsWith('INSERT INTO project_files')){const [project_id,uploaded_by,original_name,stored_name,mime_type,file_size,file_category]=p;files.set(++fid,{file_id:fid,project_id,uploaded_by,original_name,stored_name,mime_type,file_size,file_category});return result({insertId:fid});}
 if(q.startsWith('SELECT f.file_id,f.project_id,f.uploaded_by,'))return rows([...files.values()].filter(f=>String(f.project_id)===String(p[0])).map(f=>({...f,uploaded_by_name:u(f.uploaded_by)?.full_name||'Former researcher'})));
 if(q.startsWith('SELECT r.paper_id,r.project_id,r.added_by,'))return rows([]);
 if(q.startsWith('SELECT COUNT(*) AS total_files,COALESCE(SUM(file_size),0) AS total_bytes'))return rows([{total_files:files.size,total_bytes:[...files.values()].reduce((n,f)=>n+f.file_size,0)}]);
 if(q.startsWith('SELECT COUNT(*) AS total_papers'))return rows([{total_papers:0}]);
 if(q.startsWith('SELECT original_name,stored_name FROM project_files'))return row(files.get(Number(p[1])));
 if(q.startsWith('SELECT COUNT(*) AS total FROM notifications'))return rows([{total:0}]);
 if(q.startsWith('SELECT')&&(/FROM (research_projects|task_assignees|notifications|activity_logs|meetings|profile_items|team_join_requests)\b/.test(q)))return rows([]);
 throw new Error('Unexpected mock query: '+q);
},async getConnection(){return {query:db.query,async beginTransaction(){},async commit(){},async rollback(){},release(){}};}};
