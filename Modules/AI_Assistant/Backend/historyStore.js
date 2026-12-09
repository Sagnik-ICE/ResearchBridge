// Keep AI history private to the authenticated user and research. No provider calls here.
import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, checkAccess, lockProjectAccess, fail } from '../../../Core/Middleware/shared.js';
const MAX_BYTES=500_000;
const bounded=(v,n)=>typeof v==='string'&&v.length<=n;
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const integer=v=>Number.isSafeInteger(v)&&v>0;
const blank=()=>({chats:[],selected:null});
export function normalizeHistory(value){
  if(!record(value)||!Array.isArray(value.chats)||value.chats.length>10)throw Error('Invalid history.');
  const ids=new Set();
  const chats=value.chats.map(c=>{
    if(!record(c)||!integer(c.id)||ids.has(c.id)||!bounded(c.title,42)||!Array.isArray(c.messages)||c.messages.length>200||typeof c.busy!=='boolean'||!bounded(c.error,500))throw Error('Invalid conversation.');
    ids.add(c.id);
    const messages=c.messages.map(m=>{
      if(!record(m))throw Error('Invalid message.');
      if(m.role==='user'&&['chat','papers'].includes(m.mode)&&bounded(m.text,m.mode==='papers'?300:4000))return {role:m.role,mode:m.mode,text:m.text};
      if(m.role==='assistant'&&bounded(m.text,12000))return {role:m.role,text:m.text};
      if(m.role==='papers'&&Array.isArray(m.papers)&&m.papers.length<=8){
        return {role:m.role,papers:m.papers.map(p=>{
          if(!record(p)||!bounded(p.title,500)||!bounded(p.source,100)||!/^https:\/\/openalex\.org\/W\d+$/.test(p.source)||!(p.year===null||Number.isInteger(p.year)))throw Error('Invalid paper.');
          let doi=null;
          if(p.doi!==null&&p.doi!==undefined){if(!bounded(p.doi,1000))throw Error('Invalid DOI.');const u=new URL(p.doi);if(u.origin!=='https://doi.org'||u.username||u.password||!u.pathname.startsWith('/10.'))throw Error('Invalid DOI.');doi=u.href;}
          return {title:p.title,year:p.year,source:p.source,doi};
        })};
      }
      throw Error('Invalid message.');
    });
    return {id:c.id,title:c.title,messages,busy:c.busy,error:c.error};
  });
  if(value.selected!==null&&!ids.has(value.selected))throw Error('Invalid selected chat.');
  const normalized={chats,selected:value.selected};
  if(Buffer.byteLength(JSON.stringify(normalized),'utf8')>MAX_BYTES)throw Error('History is full. Delete an older chat before continuing.');
  return normalized;
}
function decode(row){return row?{revision:Number(row.revision),history:normalizeHistory(typeof row.history_json==='string'?JSON.parse(row.history_json):row.history_json)}:{revision:0,history:blank()};}
function unavailable(res,error){if(error.code==='ER_NO_SUCH_TABLE')return fail(res,503,'AI history database setup is required. Ask the administrator to apply the history migration.');throw error;}
export function registerHistoryRoutes(router){
  router.get('/:projectId/history',asyncRoute(async(req,res)=>{
    if(!await checkAccess(req,res))return;
    try{
      const [[row]]=await db.query('SELECT revision, history_json FROM ai_chat_history WHERE user_id=? AND project_id=?',[req.user.user_id,req.params.projectId]);
      return res.json(decode(row));
    }catch(error){return unavailable(res,error);}
  }));
  router.put('/:projectId/history',asyncRoute(async(req,res)=>{
    if(!await checkAccess(req,res,{write:true}))return;
    const revision=req.body.revision;
    if(!Number.isSafeInteger(revision)||revision<0||revision>=4294967295)return fail(res,400,'Invalid history revision.');
    let history;try{history=normalizeHistory(req.body.history);}catch(error){return fail(res,400,error.message);}
    const c=await db.getConnection();
    try{
      await c.beginTransaction();
      if(!await lockProjectAccess(c,req.params.projectId,req.user.user_id)){await c.rollback();return fail(res,403,'Research access has changed.');}
      // The project lock serializes initial inserts and updates, even across browser tabs.
      const [[row]]=await c.query('SELECT revision FROM ai_chat_history WHERE user_id=? AND project_id=? FOR UPDATE',[req.user.user_id,req.params.projectId]);
      if(Number(row?.revision??0)!==revision){await c.rollback();return fail(res,409,'Chat history changed in another tab. Reload history before continuing.');}
      const json=JSON.stringify(history);
      if(row)await c.query('UPDATE ai_chat_history SET revision=?, history_json=? WHERE user_id=? AND project_id=?',[revision+1,json,req.user.user_id,req.params.projectId]);
      else await c.query('INSERT INTO ai_chat_history(user_id,project_id,revision,history_json) VALUES(?,?,?,?)',[req.user.user_id,req.params.projectId,revision+1,json]);
      await c.commit();return res.json({revision:revision+1,history});
    }catch(error){await c.rollback();return unavailable(res,error);}finally{c.release();}
  }));
}
