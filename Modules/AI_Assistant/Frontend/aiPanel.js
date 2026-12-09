import { api, e } from '/js/api.js';
import { state, active } from '/shared/workspaceState.js';
import { renderMarkdown, historyKey, loadHistory } from '/feature/AI_Assistant/aiPresentation.js';
// Server-backed history. The local map is only a workspace cache.
const sessions=new Map();
let leaving=false;
window.addEventListener('pagehide',()=>{leaving=true;});
const currentKey=()=>JSON.stringify([String(state.user?.user_id),String(state.projectId)]);
function session(){
  const key=currentKey();
  if(!sessions.has(key)){
    const s={chats:[],selected:null,revision:0,loading:true,locked:false,storageError:'',project:String(state.projectId),user:String(state.user?.user_id)};
    sessions.set(key,s);queueMicrotask(()=>reload(key,s,true));
  }
  return sessions.get(key);
}
function selected(s){return s.chats.find(c=>c.id===s.selected);}
function makeChat(s){if(s.chats.length>=10)return null;const c={id:Math.max(0,...s.chats.map(x=>x.id))+1,title:'New chat',messages:[],busy:false,error:''};s.chats.push(c);s.selected=c.id;return c;}
function snapshot(s){return {chats:structuredClone(s.chats),selected:s.selected};}
function assign(s,data){s.revision=data.revision;s.chats=data.history.chats.map(c=>({...c,busy:false,error:c.busy?'Previous request was interrupted. You can send a new question.':c.error}));s.selected=data.history.selected;}
function live(s){return !leaving&&String(state.user?.user_id)===s.user;}
async function reload(key,s,importLegacy=false){
  s.loading=true;s.storageError='';redraw(key);
  try{
    const data=await api(`/ai/${s.project}/history`);if(!live(s))return;
    assign(s,data);
    // Import a still-open pre-update tab only when no server history has ever existed.
    if(importLegacy&&data.revision===0&&currentKey()===key&&active()){
      const old=loadHistory(historyKey(s.user,s.project));
      if(old.chats.length)await commit(s,{chats:old.chats,selected:old.selected});
    }
  }catch(error){s.storageError=error.message;s.revision=null;}
  finally{s.loading=false;redraw(key);}
}
async function commit(s,next){
  if(!live(s)||s.revision===null)throw Error('Reload chat history before continuing.');
  const data=await api(`/ai/${s.project}/history`,{method:'PUT',body:{revision:s.revision,history:next}});
  if(!live(s))throw Error('Session ended.');
  s.revision=data.revision;s.chats=data.history.chats;s.selected=data.history.selected;
}
function papersHtml(papers){return papers.length?`<ol class="rb-ai-papers">${papers.map(p=>`<li><strong>${e(p.title)}</strong> ${e(p.year??'Year unknown')}<br><a href="${e(p.source)}" target="_blank" rel="noopener noreferrer">OpenAlex record</a>${p.doi?` · <a href="${e(p.doi)}" target="_blank" rel="noopener noreferrer">DOI</a>`:''}</li>`).join('')}</ol>`:'No matching publication records were returned.';}
function contents(){
  const s=session(),c=selected(s),editable=active()&&!s.loading&&!s.locked&&s.revision!==null;
  return `<div class="rb-ai-header"><div><h2>ResearchBridge AI</h2><p>Prototype · Gemini research assistance and OpenAlex paper discovery</p></div><button type="button" class="btn btn-primary" data-ai="new" ${s.chats.length>=10||!editable?'disabled':''}>+ New chat</button></div>
  <p class="rb-ai-note">Private chats are saved to your account for this research, including after signing out. Send only public, non-sensitive information. External services may retain or use submitted text.</p>
  <div class="rb-ai-layout"><aside class="rb-ai-sidebar"><h3>Your chats</h3><button type="button" class="btn btn-outline" data-ai="reload" ${s.locked||s.loading?'disabled':''}>Refresh chats</button>${s.chats.map(x=>`<div class="rb-ai-chat-row"><button type="button" class="btn ${x.id===s.selected?'btn-primary':'btn-outline'}" data-ai="select" data-chat="${x.id}" ${s.locked||s.loading?'disabled':''}>${e(x.title)}</button><button type="button" class="btn btn-outline" data-ai="delete" data-chat="${x.id}" aria-label="Delete ${e(x.title)}" ${!editable?'disabled':''}>Delete</button></div>`).join('')||'<p>No chats yet.</p>'}</aside>
  <section class="rb-ai-conversation"><div class="rb-ai-messages" aria-live="polite">${c?.messages.map(m=>`<div class="rb-ai-message rb-ai-${m.role}"><strong>${m.role==='user'?'You':m.role==='papers'?'OpenAlex results':'AI Assistant'}</strong><div class="${m.role==='assistant'?'rb-ai-markdown':'rb-ai-plain'}">${m.role==='papers'?papersHtml(m.papers):m.role==='assistant'?renderMarkdown(m.text):e(m.text)}</div></div>`).join('')||'<p>Ask a research question, paste a public text excerpt, or find relevant papers.</p>'}${c?.busy?'<p>Retrieving response…</p>':''}${c?.error?`<p role="alert" class="rb-ai-error">${e(c.error)}</p>`:''}${s.loading?'<p>Loading saved chats…</p>':''}${s.storageError?`<p role="status" class="rb-ai-error">${e(s.storageError)}</p><button type="button" class="btn btn-outline" data-ai="reload" ${s.locked||s.loading?'disabled':''}>Reload history</button>`:''}</div>
  ${editable?`<form id="rbAiForm"><label for="rbAiPrompt">Research question or public search keywords</label><textarea id="rbAiPrompt" name="prompt" rows="3" maxlength="4000" required placeholder="Ask about your research…" ${c?.busy?'disabled':''}></textarea><p class="rb-ai-send-note">By selecting Ask AI or Find papers, you confirm your input is public and non-sensitive.</p><div class="rb-ai-actions"><button type="submit" class="btn btn-primary" value="chat" ${c?.busy?'disabled':''}>Ask AI</button><button type="submit" class="btn btn-outline" value="papers" ${c?.busy?'disabled':''}>Find papers</button></div></form>`:s.loading||s.locked?'<p>Loading or saving chat history…</p>':s.revision===null?'<p>Reload history before continuing.</p>':'<p>Archived research is read-only.</p>'}</section></div>`;
}
// Scroll only the conversation, never the surrounding research workspace.
function scrollToLatest(key){
  if(state.view!=='project'||state.tab!=='ai'||currentKey()!==key)return;
  const log=document.querySelector('#rbAiPanel .rb-ai-messages');
  if(log)log.scrollTop=log.scrollHeight;
}
export function renderAiPanel(){
  const key=currentKey();
  // The shared workspace inserts this HTML synchronously after rendering.
  queueMicrotask(()=>scrollToLatest(key));
  return `<section class="card rb-ai" id="rbAiPanel">${contents()}</section>`;
}
function redraw(key){
  if(state.view==='project'&&state.tab==='ai'&&currentKey()===key){
    const panel=document.querySelector('#rbAiPanel');
    if(panel){panel.innerHTML=contents();scrollToLatest(key);}
  }
}
function history(c){const pairs=[];for(let i=0;i+1<c.messages.length;i++){const a=c.messages[i],b=c.messages[i+1];if(a.role==='user'&&a.mode==='chat'&&b.role==='assistant'){pairs.push([a,b]);i++;}}
  const bounded=[];let size=0;for(const pair of pairs.slice(-4).reverse()){const n=pair[0].text.length+pair[1].text.length;if(size+n>24000)break;size+=n;bounded.unshift(...pair.map(({role,text})=>({role,text})));}return bounded;
}
document.addEventListener('click',async event=>{
  const target=event.target.closest('#rbAiPanel [data-ai]');if(!target||state.view!=='project'||state.tab!=='ai')return;
  const s=session(),key=currentKey(),id=Number(target.dataset.chat),action=target.dataset.ai;
  if(s.locked||s.loading)return;
  if(action==='reload'){await reload(key,s);return;}
  if(action==='select'&&!active()){if(s.chats.some(c=>c.id===id))s.selected=id;redraw(key);return;}
  if(!active()||s.revision===null)return;
  const next=snapshot(s);
  if(action==='new'){if(!makeChat(next))return;}
  else if(action==='select'){if(!next.chats.some(c=>c.id===id))return;next.selected=id;}
  else if(action==='delete'){if(!confirm('Delete this chat?'))return;next.chats=next.chats.filter(c=>c.id!==id);if(next.selected===id)next.selected=next.chats.at(-1)?.id??null;}
  else return;
  s.locked=true;s.storageError='';redraw(key);
  try{await commit(s,next);}catch(error){s.storageError=error.message;}
  finally{s.locked=false;redraw(key);}
});
document.addEventListener('submit',async event=>{
  if(event.target.id!=='rbAiForm')return;event.preventDefault();if(!active()||state.tab!=='ai'||state.view!=='project')return;
  const form=event.target,mode=event.submitter?.value==='papers'?'papers':'chat',prompt=form.elements.prompt.value.trim();
  if(!prompt)return;
  if(mode==='papers'&&prompt.length>300){form.elements.prompt.setCustomValidity('Use at most 300 characters for paper search.');form.elements.prompt.reportValidity();form.elements.prompt.setCustomValidity('');return;}
  const s=session(),key=currentKey(),project=s.project;
  if(s.locked||s.loading||s.revision===null)return;
  const next=snapshot(s),c=selected(next)||makeChat(next);if(!c||c.busy)return;
  // Reject a full chat before sending any external request.
  if(c.messages.length>=199){s.storageError='This chat is full. Start a new chat.';redraw(key);return;}
  const prior=mode==='chat'?history(c):[];if(c.messages.length===0)c.title=prompt.slice(0,42);
  c.messages.push({role:'user',text:prompt,mode});c.busy=true;c.error='';
  s.locked=true;s.storageError='';redraw(key);
  try{
    await commit(s,next);redraw(key);
    if(!live(s))return;
    const final=snapshot(s),saved=selected(final);
    try{const data=await api(`/ai/${project}/${mode}`,{method:'POST',body:{prompt,history:prior,publicOnly:true}});saved.messages.push(mode==='chat'?{role:'assistant',text:data.answer}:{role:'papers',papers:data.papers});}
    catch(error){saved.error=error.message.slice(0,500);}
    saved.busy=false;
    if(live(s))await commit(s,final);
  }catch(error){s.storageError=error.message;for(const chat of s.chats)if(chat.busy){chat.busy=false;chat.error='Response was not saved. Reload history before retrying.';} }
  finally{s.locked=false;redraw(key);}
});
