import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, fail, id, text, checkAccess, lockProjectAccess, logActivity } from '../../../Core/Middleware/shared.js';

import { resolveMentions } from './mentions.js';

const router = Router();
async function activeMentionMembers(c,projectId){
  const [rows]=await c.query(`SELECT u.user_id,u.full_name FROM project_members m JOIN users u ON u.user_id=m.user_id WHERE m.project_id=? AND m.member_status='active' AND u.account_status='active'`,[projectId]);
  return rows;
}
async function writeMessage(req,res,member,work){
  const c=await db.getConnection();
  try{await c.beginTransaction();
    if(!await lockProjectAccess(c,member.project_id,req.user.user_id)){await c.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const result=await work(c);
    if(result.error){await c.rollback();return fail(res,result.status||404,result.error);}
    await c.commit();return res.status(result.message_id?201:200).json(result);
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}
router.get('/:projectId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res);
  if(!member)return;
  const [rows]=await db.query(`SELECT m.message_id,m.project_id,m.sender_id,m.message_text,m.created_at,m.edited_at,m.deleted_at,
        COALESCE(u.full_name, 'Former researcher') AS sender_name
      FROM messages m LEFT JOIN users u ON m.sender_id=u.user_id
      WHERE m.project_id=? ORDER BY m.message_id DESC LIMIT 100`,[member.project_id]);
  res.json({messages:rows.reverse()});
}));
router.post('/:projectId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const content=text(req.body.message_text,4000);
  if(!content)return fail(res,400,'Enter a message.');
  return writeMessage(req,res,member,async(c)=>{
  const resolved=resolveMentions(content,await activeMentionMembers(c,member.project_id),req.user.user_id);
  if(resolved.content.length>4000)return {error:"Message including mentions is too long.",status:400};
  const [result]=await c.query('INSERT INTO messages (project_id,sender_id,message_text) VALUES (?,?,?)',
    [member.project_id,req.user.user_id,resolved.content]);
  for(const recipient of resolved.recipients){
    await c.query('INSERT INTO notifications (recipient_id,project_id,notification_text) VALUES (?,?,?)',[recipient,member.project_id,'You were mentioned in a team discussion.']);
  }
  return {message_id:result.insertId};
  });
}));
router.patch('/:projectId/:messageId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const messageId=id(req.params.messageId);
  const content=text(req.body.message_text,4000);
  if(!messageId||!content)return fail(res,400,'Invalid message.');
  return writeMessage(req,res,member,async(c)=>{
  const resolved=resolveMentions(content,await activeMentionMembers(c,member.project_id),req.user.user_id);
  if(resolved.content.length>4000)return {error:"Message including mentions is too long.",status:400};
  const [result]=await c.query(`UPDATE messages SET message_text=?,edited_at=NOW()
    WHERE message_id=? AND project_id=? AND sender_id=? AND deleted_at IS NULL`,
    [resolved.content,messageId,member.project_id,req.user.user_id]);
  if(!result.affectedRows)return {error:'Message not found or not yours.'};
  return {ok:true};
  });
}));
router.delete('/:projectId/:messageId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const messageId=id(req.params.messageId);
  if(!messageId)return fail(res,400,'Invalid message.');
  return writeMessage(req,res,member,async(c)=>{
  const [result]=await c.query(`UPDATE messages SET message_text='[Message deleted]',deleted_at=NOW()
    WHERE message_id=? AND project_id=? AND sender_id=? AND deleted_at IS NULL`,
    [messageId,member.project_id,req.user.user_id]);
  if(!result.affectedRows)return {error:'Message not found or not yours.'};
  await logActivity(c,member.project_id,req.user.user_id,'delete','message',messageId);
  return {ok:true};
  });
}));
export default router;
