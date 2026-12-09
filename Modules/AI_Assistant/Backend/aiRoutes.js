import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { asyncRoute, checkAccess, fail } from '../../../Core/Middleware/shared.js';
import { AIError, generateReply, searchPapers } from './providers.js';
import { registerHistoryRoutes } from './historyStore.js';
const router=Router();
// Demonstration limits only: reset on server restart or UTC date change.
let day='',total=0,busy=0;const counts=new Map();
function reserve(user){
  const today=new Date().toISOString().slice(0,10);
  if(day!==today){day=today;total=0;counts.clear();}
  if(busy>=2||total>=10||(counts.get(user)||0)>=3)return false;
  total++;counts.set(user,(counts.get(user)||0)+1);busy++;return true;
}
function validText(value,max){return typeof value==='string'&&value.trim().length>0&&value.length<=max;}
function validHistory(h){return Array.isArray(h)&&h.length<=8&&h.length%2===0&&h.every((t,i)=>t&&t.role===(i%2?'assistant':'user')&&validText(t.text,12000))&&h.reduce((n,t)=>n+t.text.length,0)<=24000;}
async function execute(req,res,mode){
  if(!await checkAccess(req,res,{write:true}))return;
  if(req.body.publicOnly!==true)return fail(res,400,'Confirm that your input contains only public, non-sensitive information.');
  const prompt=req.body.prompt, history=req.body.history??[];
  if(!validText(prompt,mode==='chat'?4000:300)||!validHistory(history)||(mode==='papers'&&history.length))return fail(res,400,'Invalid or oversized AI request.');
  if(process.env.RB_AI_ENABLED!=='true')return fail(res,503,'AI prototype is disabled. Ask the administrator to configure it.');
  const key=mode==='chat'?process.env.RB_GEMINI_KEY:process.env.RB_OPENALEX_KEY;
  if(!key)return fail(res,503,mode==='chat'?'Gemini is not configured.':'OpenAlex is not configured.');
  if(!reserve(String(req.user.user_id)))return fail(res,429,'Prototype request limit reached. Try again later.');
  try {
    const result=mode==='chat'?{answer:await generateReply(prompt.trim(),history,{key,model:process.env.RB_GEMINI_MODEL||'gemini-3.5-flash-lite'})}:{papers:await searchPapers(prompt.trim(),{key})};
    // Re-check membership after the external request before releasing its result.
    if(!await checkAccess(req,res,{write:true}))return;
    return res.json(result);
  } catch(error){if(error instanceof AIError)return fail(res,error.status,error.message);return fail(res,503,'AI prototype is temporarily unavailable.');}
  finally{busy--;}
}
router.post('/:projectId/chat',asyncRoute((req,res)=>execute(req,res,'chat')));
router.post('/:projectId/papers',asyncRoute((req,res)=>execute(req,res,'papers')));
registerHistoryRoutes(router);
export default router;
