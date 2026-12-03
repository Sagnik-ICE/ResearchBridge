// ResearchBridge — discussionPanel.
// Feature view, interactions, or shared workspace helpers.
import { api, apiUrl, e } from '/js/api.js';
import { active, messagesUrl, state } from '/shared/workspaceState.js';
import { confirmAction, icon, initials, notify, openForm } from '/shared/ui.js';

const mentionPattern = () => /@\[([^\]\r\n]{1,180})\]\(([1-9]\d{0,19})\)/g;

const mentionName = value=>String(value||'Researcher').replace(/[\[\]\r\n]/g,' ').trim().slice(0,180)||'Researcher';

function editMentionDraft(value){
  const raw=String(value||''),matches=[...raw.matchAll(mentionPattern())],selections=new Map();
  const text=raw.replace(mentionPattern(),(_,name,id)=>{const duplicate=matches.some(m=>m[1]===name&&m[2]!==id);const label='@'+name+(duplicate?` (#${id})`:'');selections.set(label,{full_name:name,user_id:id});return label;});
  return {text,selections};
}

const mentionSelections = new Map();

let chatEpoch=0, mentionIndex=0;

function memberAvatar(m,cls='rb-chat-avatar'){
  const name=m.full_name||m.sender_name||'Researcher';
  const image=m.has_avatar?`<img src="${apiUrl(`/profile/team/${encodeURIComponent(state.projectId)}/${encodeURIComponent(m.user_id)}/avatar?v=${encodeURIComponent(m.avatar_revision||'1')}`)}" alt="" loading="lazy">`:'';
  return `<span class="${cls}" title="${e(name)}"><span>${e(initials(name))}</span>${image}</span>`;
}

function mentionText(value){
  const raw=String(value||'');let out='',last=0;
  for(const match of raw.matchAll(mentionPattern())){
    out+=e(raw.slice(last,match.index));
    const member=state.members.find(m=>String(m.user_id)===match[2]);
    const label='@'+(member?member.full_name:match[1]);
    out+=member?`<button type="button" class="rb45-mention ${String(state.user.user_id)===match[2]?'is-me':''}" data-action="member-profile" data-id="${e(match[2])}">${e(label)}</button>`:`<span class="rb45-mention">${e(label)}</span>`;
    last=match.index+match[0].length;
  }
  return out+e(raw.slice(last));
}

function selectedMentionPattern(selections){
  const labels=[...selections.keys()].sort((a,b)=>b.length-a.length);
  if(!labels.length)return null;
  const escaped=labels.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  return new RegExp('(^|[^\\w@])('+escaped.join('|')+')(?=$|[\\s.,!?;:)\\]])','gu');
}

function encodeMentions(value,selections){
  const re=selectedMentionPattern(selections);
  if(!re)return value;
  return value.replace(re,(_,before,label)=>{const m=selections.get(label);return before+`@[${mentionName(m.full_name)}](${m.user_id})`;});
}

function syncChatComposer(input){
  if(!input)return;
  const mirror=document.querySelector('#chatHighlight');if(!mirror)return;
  const text=input.value,re=selectedMentionPattern(mentionSelections);
  let html='',last=0,hasMention=false;
  if(re)for(const match of text.matchAll(re)){
    const start=match.index+match[1].length;
    html+=e(text.slice(last,start))+`<mark class="rb46-draft-mention">${e(match[2])}</mark>`;
    last=start+match[2].length;hasMention=true;
  }
  html+=e(text.slice(last));
  // A final line break needs a sentinel to give the mirror the same line height.
  mirror.innerHTML=html+(text.endsWith('\n')?'\u200b':'');
  const scrollTop=input.scrollTop;
  input.style.height='44px';
  input.style.height=Math.min(120,Math.max(44,input.scrollHeight))+'px';
  input.scrollTop=scrollTop;
  mirror.style.width=input.clientWidth+'px';mirror.style.height=input.clientHeight+'px';
  input.classList.toggle('rb46-highlighted',hasMention);mirror.hidden=!hasMention;
  mirror.scrollTop=input.scrollTop;mirror.scrollLeft=input.scrollLeft;
}

function chatDay(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium'}).format(d);}

function renderMessages(){
  const current=String(state.user.user_id);let prevDay='';
  return state.messages.map(m=>{
    const own=String(m.sender_id)===current,deleted=Boolean(m.deleted_at),day=chatDay(m.created_at);
    const member=state.members.find(x=>String(x.user_id)===String(m.sender_id));
    const sender=member||{full_name:m.sender_name,user_id:m.sender_id};
    const separator=day&&day!==prevDay?`<div class="rb45-chat-date"><span>${e(day)}</span></div>`:'';prevDay=day;
    return `${separator}<div class="rb-chat-row ${own?'own':''}">
      ${own?'':member?`<button type="button" class="rb45-avatar-button" data-action="member-profile" data-id="${e(member.user_id)}" aria-label="View ${e(sender.full_name)} profile">${memberAvatar(sender)}</button>`:memberAvatar(sender)}
      <div class="rb-chat-bubble"><div class="rb45-bubble-head">${own?'':`<strong class="rb-chat-sender">${e(sender.full_name)}</strong>`}<div class="rb-chat-meta"><time datetime="${e(m.created_at)}">${messageTime(m.created_at)}</time>${m.edited_at&&!deleted?'<span>edited</span>':''}
      ${own&&!deleted&&active()?`<details class="rb-context-menu rb-chat-menu"><summary aria-label="Message options" title="Message options">${icon('dots')}</summary><div class="rb-context-popup"><button data-action="edit-message" data-id="${e(m.message_id)}">${icon('edit')} Edit</button><button class="danger" data-action="delete-message" data-id="${e(m.message_id)}">${icon('trash')} Delete</button></div></details>`:''}</div></div>
      <p class="${deleted?'rb-chat-deleted':''}">${deleted?e(m.message_text):mentionText(m.message_text)}</p></div></div>`;
  }).join('');
}

const chatEmpty=()=>`<div class="rb-chat-start">${icon('chat')}<strong>Start the conversation</strong><span>Messages in this research are visible only to its team.</span></div>`;

function renderDiscussion(){
  return `<div class="rb-chat-layout rb45-discussion rb46-discussion">
    <section class="card rb-chat-window" aria-label="Research discussion">
      <div class="rb-chat-header"><div class="rb-chat-header-icon">${icon('chat')}</div><div><strong>Team Discussion</strong><span id="chatSummary">${state.members.length} members · Latest ${state.messages.length} messages</span></div><span class="rb-chat-private">${icon('shield')} Private team</span></div>
      <div class="message-list rb-chat-messages" id="messageList" role="log" aria-label="Team messages" aria-live="polite">${renderMessages()||chatEmpty()}</div>
      ${active()?`<form id="messageForm" class="message-compose rb-chat-compose"><div class="rb45-compose-field"><div id="chatHighlight" aria-hidden="true" hidden></div><textarea id="chatInput" name="message_text" rows="1" maxlength="4000" placeholder="Write a message…" required aria-label="Your message. Type @ to mention a teammate." aria-controls="mentionOptions" autocomplete="off"></textarea><div id="mentionOptions" class="rb45-mention-menu" role="listbox" aria-label="Mention a team member" hidden></div></div><button class="btn btn-primary rb-chat-send" type="submit" aria-label="Send message">${icon('send')} <span>Send</span></button></form>`:`<div class="rb-chat-archived">This research is archived. Discussion is read-only.</div>`}
    </section>
  </div>`;
}

function mentionContext(input){const prefix=input.value.slice(0,input.selectionStart);const m=prefix.match(/(?:^|\s)@([^@\n]{0,100})$/);return m?{start:prefix.length-m[1].length-1,query:m[1]}:null;}

function mentionLabel(member){const name=mentionName(member.full_name);return '@'+name+(state.members.filter(m=>mentionName(m.full_name)===name).length>1?` (#${member.user_id})`:'');}

function showMentionOptions(input,reset=true){
  const panel=document.querySelector('#mentionOptions');if(!panel)return;
  const ctx=mentionContext(input);if(!ctx||[...mentionSelections.keys()].some(label=>('@'+ctx.query)===label||('@'+ctx.query).startsWith(label+' '))){panel.hidden=true;return;}
  const options=state.members.filter(m=>String(m.user_id)!==String(state.user.user_id)&&m.full_name.toLowerCase().includes(ctx.query.toLowerCase()));
  if(reset)mentionIndex=0;mentionIndex=Math.max(0,Math.min(mentionIndex,options.length-1));
  panel.innerHTML=`<div class="rb45-mention-heading">Mention a teammate</div>${options.length?options.map((m,i)=>`<button type="button" role="option" aria-selected="${i===mentionIndex}" class="${i===mentionIndex?'selected':''}" data-action="choose-mention" data-id="${e(m.user_id)}">${memberAvatar(m,'rb-mini-avatar')}<span><strong>${e(mentionLabel(m).slice(1))}</strong><small>${e(m.project_role)}</small></span></button>`).join(''):'<div class="rb45-mention-empty">No matching teammates</div>'}`;
  panel.hidden=false;const selected=panel.querySelector('.selected');if(selected){if(selected.offsetTop<panel.scrollTop+32)panel.scrollTop=Math.max(0,selected.offsetTop-32);else if(selected.offsetTop+selected.offsetHeight>panel.scrollTop+panel.clientHeight)panel.scrollTop=selected.offsetTop+selected.offsetHeight-panel.clientHeight;}
}

function chooseMention(id){const input=document.querySelector('#chatInput'),m=state.members.find(x=>String(x.user_id)===String(id));if(!input||input.readOnly||!m||String(m.user_id)===String(state.user.user_id))return;const ctx=mentionContext(input);if(!ctx)return;const label=mentionLabel(m);mentionSelections.set(label,m);input.setRangeText(label+' ',ctx.start,input.selectionStart,'end');input.focus();syncChatComposer(input);document.querySelector('#mentionOptions').hidden=true;}

function paintChat({forceBottom=false}={}){const list=document.querySelector('#messageList');if(!list)return;const pinned=list.scrollHeight-list.scrollTop-list.clientHeight<90,top=list.scrollTop;list.innerHTML=renderMessages()||chatEmpty();list.scrollTop=forceBottom||pinned?list.scrollHeight:top;document.querySelector('#chatSummary').textContent=`${state.members.length} members · Latest ${state.messages.length} messages`;}

const messageTime=value=>{
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'':date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZone:'Asia/Dhaka'});
};

function registerMessageSubmit(){
  document.addEventListener('submit',async event=>{
  if(event.target.id!=='messageForm')return;
  event.preventDefault();
  const form=event.target,button=form.querySelector('[type="submit"]'),input=form.querySelector('textarea');
  if(button.disabled)return;const content=encodeMentions(input.value.trim(),mentionSelections);if(!content)return;
  if(content.length>4000){notify('Message including mentions is too long.',true);return;}
  const projectId=state.projectId;chatEpoch++;button.disabled=true;input.readOnly=true;document.querySelector('#mentionOptions').hidden=true;
  try {
    await api(`/messages/${projectId}`,{method:'POST',body:{message_text:content}});
    if(!form.isConnected||state.projectId!==projectId)return;
    input.value='';mentionSelections.clear();syncChatComposer(input);document.querySelector('#mentionOptions').hidden=true;
    try{const reply=await api(`/messages/${projectId}`);if(form.isConnected&&state.projectId===projectId){state.messages=reply.messages;paintChat({forceBottom:true});}}catch{notify('Message sent. Conversation will refresh shortly.');}
  }catch(error){notify(error.message,true);}finally{button.disabled=false;input.readOnly=false;if(form.isConnected)input.focus();}
});
}

let chatPollBusy=false;

function registerDiscussionPolling(){
  setInterval(async()=>{
  if(chatPollBusy || state.view!=='project' || state.tab!=='discussion' || document.hidden || !state.projectId)return;
  chatPollBusy=true;const idAtStart=state.projectId,epoch=chatEpoch;
  try {
    const [response,people]=await Promise.all([api(`/messages/${idAtStart}`),api(`/projects/${idAtStart}/members`)]);
    if(state.view!=='project'||state.tab!=='discussion'||state.projectId!==idAtStart||epoch!==chatEpoch)return;
    const next=response.messages||[],members=people.members||[];
    const changed=JSON.stringify(members)!==JSON.stringify(state.members),messageChanged=JSON.stringify(next)!==JSON.stringify(state.messages);
    if(!changed&&!messageChanged)return;
    if(document.querySelector('.rb-chat-menu[open]'))return;
    state.members=members;state.messages=next;paintChat();
    // A removed teammate is no longer a valid mention target.
    for(const [label,member] of mentionSelections)if(!members.some(m=>String(m.user_id)===String(member.user_id)))mentionSelections.delete(label);
    syncChatComposer(document.querySelector('#chatInput'));
    const input=document.querySelector('#chatInput');if(input&&!document.querySelector('#mentionOptions')?.hidden)showMentionOptions(input);
  }catch{/* Keep drafts and last known messages intact during temporary network failure. */}
  finally{chatPollBusy=false;}
},12000);
}

function registerDiscussionKeyboard(){
  document.addEventListener('keydown',event=>{
  if(event.target.id!=='chatInput'||event.isComposing)return;
  const panel=document.querySelector('#mentionOptions');if(!panel.hidden){
    if(event.key==='Escape'){panel.hidden=true;event.preventDefault();return;}
    if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();mentionIndex+=event.key==='ArrowDown'?1:-1;showMentionOptions(event.target,false);return;}
    if(event.key==='Enter'&&!event.shiftKey){const choice=panel.querySelector('.selected');if(choice){event.preventDefault();chooseMention(choice.dataset.id);return;}}
  }
  if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();event.target.form.requestSubmit();}
});
}

function registerMentionOutsideClick(){
  document.addEventListener('click',event=>{if(!event.target.closest('.rb45-compose-field')){const p=document.querySelector('#mentionOptions');if(p)p.hidden=true;}});
}

function registerAvatarErrors(){
  document.addEventListener('error',event=>{if(event.target.matches?.('.rb45-discussion .rb-chat-avatar img,.rb45-discussion .rb-mini-avatar img'))event.target.hidden=true;},true);
}

function registerMentionScroll(){
  document.addEventListener('scroll',event=>{if(event.target.id==='chatInput'){const mirror=document.querySelector('#chatHighlight');if(mirror){mirror.scrollTop=event.target.scrollTop;mirror.scrollLeft=event.target.scrollLeft;}}},true);
}

function registerComposerResize(){
  window.addEventListener('resize',()=>syncChatComposer(document.querySelector('#chatInput')));
}

function registerComposerComposition(){
  document.addEventListener('compositionend',event=>{if(event.target.id==='chatInput'){syncChatComposer(event.target);showMentionOptions(event.target);}});
}

// Invalidate old discussion requests and clear selected mentions when navigating.
function resetDiscussion(){mentionSelections.clear();chatEpoch++;}

async function handleDiscussionAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='choose-mention'){chooseMention(idValue);return;}
  if(action==='edit-message'){
    const message=state.messages.find(m=>String(m.message_id)===String(idValue));
    const draft=editMentionDraft(message?.message_text);
    openForm('Edit message',`<div class="form-group"><label>Message</label><textarea name="message_text" rows="4" required>${e(draft.text)}</textarea></div>`,
      async data=>api(messagesUrl('/'+idValue),{method:'PATCH',body:{message_text:encodeMentions(data.get('message_text'),draft.selections)}}));return;
  }
  if(action==='delete-message'){
    confirmAction('Delete message','The message will be replaced with a deleted-message marker.',
      ()=>api(messagesUrl('/'+idValue),{method:'DELETE',body:{}}),true);return;
  }
}

export { mentionPattern, mentionName, editMentionDraft, mentionSelections, chatEpoch, mentionIndex, memberAvatar, mentionText, selectedMentionPattern, encodeMentions, syncChatComposer, chatDay, renderMessages, chatEmpty, renderDiscussion, mentionContext, mentionLabel, showMentionOptions, chooseMention, paintChat, messageTime, registerMessageSubmit, chatPollBusy, registerDiscussionPolling, registerDiscussionKeyboard, registerMentionOutsideClick, registerAvatarErrors, registerMentionScroll, registerComposerResize, registerComposerComposition, resetDiscussion, handleDiscussionAction };
