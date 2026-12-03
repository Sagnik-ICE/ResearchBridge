// ResearchBridge — ui.
// Feature view, interactions, or shared workspace helpers.
import { e, formatDate } from '/js/api.js';
import { dialog, toast } from '/shared/workspaceState.js';
import { refresh } from '/shared/workspace.js';

const initials = name => String(name||'RB').split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();

const icon = (name) => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;

const calendarDate = value => /^\d{4}-\d{2}-\d{2}/.test(String(value||'')) ? String(value).slice(0,10) : '';

function bangladeshNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const x=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return `${x.year}-${x.month}-${x.day}T${x.hour}:${x.minute}`;
}

const civilDay = value => new Date(calendarDate(value)+'T12:00:00Z');

const eventKey = item => item.kind==='task'?calendarDate(item.event_date)+'T23:59':String(item.event_date);

const relativeTime = value => {
  const diff=Date.now()-new Date(value).getTime();
  if (!Number.isFinite(diff)) return formatDate(value);
  if (diff<0) return formatDate(value);
  if (diff<3600000) return `${Math.max(1,Math.floor(diff/60000))}m ago`;
  if (diff<86400000) return `${Math.floor(diff/3600000)}h ago`;
  if (diff<604800000) return `${Math.floor(diff/86400000)}d ago`;
  return formatDate(value);
};

let noticeTimer;

function notify(message, error=false) {
  toast.textContent = message; toast.style.background = error ? '#953f3b' : '#173b44';
  toast.classList.add('shown'); clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>toast.classList.remove('shown'),4200);
}

const roleBadge = role => `<span class="tag ${role==='member'?'grey':''}">${e(role)}</span>`;

const statusBadge = status => `<span class="tag ${status==='archived'?'amber':status==='completed'||status==='approved'?'':'grey'}">${e(String(status||'').replaceAll('_',' '))}</span>`;

const pageHeader = (title, action='') => `<div class="page-heading"><div><h1>${e(title)}</h1></div>${action}</div>`;

const empty = (title, description, button='') => `<div class="empty"><h3>${e(title)}</h3><p>${e(description)}</p>${button}</div>`;

const btn = (title, action, extra='', cls='btn-outline') => `<button type="button" class="btn ${cls}" data-action="${action}" ${extra}>${e(title)}</button>`;

const backButton = (title, action) => `<button type="button" class="rb-back-button" data-action="${action}">${icon('back')}<span>${e(title)}</span></button>`;

function openForm(title, fieldsHtml, onSubmit, submitText='Save'){
  dialog.innerHTML=`<div class="dialog-header"><h2>${e(title)}</h2><button type="button" class="close" data-action="close-dialog" aria-label="Close">×</button></div>
    <form id="modalForm"><div class="dialog-content">${fieldsHtml}</div><div class="dialog-actions"><button class="btn btn-outline" data-action="close-dialog" type="button">Cancel</button><button class="btn btn-primary" id="modalSubmit" type="submit">${e(submitText)}</button></div></form>`;
  if(!dialog.open)dialog.showModal();
  const form=dialog.querySelector('form');
  form.querySelector('.dialog-content').insertAdjacentHTML('beforeend','<p class="rb35-form-error" role="alert" hidden></p>');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const save=dialog.querySelector('#modalSubmit'); save.disabled=true;const oldText=save.textContent;save.textContent='Saving…';const errorBox=form.querySelector('.rb35-form-error');errorBox.hidden=true;
    try { await onSubmit(new FormData(form)); dialog.close(); await refresh(); notify('Saved successfully.'); }
    catch(error){errorBox.textContent=error.message;errorBox.hidden=false;}finally{save.disabled=false;save.textContent=oldText;}
  });
}

function confirmAction(title, message, onConfirm, warning=false, typed='') {
  const input=typed?`<div class="form-group"><label>Type <strong>${e(typed)}</strong> to confirm</label><input name="confirmation" required autocomplete="off" /></div>`:'';
  openForm(title,`<p class="${warning?'notice danger-note':'muted'}">${e(message)}</p>${input}`,
    async form=>{if(typed&&form.get('confirmation')!==typed)throw new Error('Text does not match.');await onConfirm();},
    warning?'Confirm delete':'Continue');
}

export { initials, icon, calendarDate, bangladeshNow, civilDay, eventKey, relativeTime, noticeTimer, notify, roleBadge, statusBadge, pageHeader, empty, btn, backButton, openForm, confirmAction };
