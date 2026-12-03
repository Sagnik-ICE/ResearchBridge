// ResearchBridge — meetingsPanel.
// Feature view, interactions, or shared workspace helpers.
import { active, canManage, planningUrl, state } from '/shared/workspaceState.js';
import { api, e } from '/js/api.js';
import { bangladeshNow, confirmAction, empty, icon, notify, openForm, statusBadge } from '/shared/ui.js';
import { loadProject, openProject, render } from '/shared/workspace.js';
import { taskDetails } from '/feature/Task_Management/tasksPanel.js';

function meetingDate(value){
  if(!value)return '—';
  const parsed=new Date(String(value).slice(0,16)+'+06:00');
  return Number.isNaN(parsed.getTime())?'—':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(parsed);
}

function renderMeetingPage(){
  if(state.planningError)return `<section class="card" style="padding:28px"><h2>Meetings unavailable</h2><p>${e(state.planningError)}</p><button class="btn btn-primary" data-action="retry-planning">Retry</button></section>`;
  const now=bangladeshNow();
  const upcoming=m=>m.meeting_status==='scheduled'&&m.scheduled_at>=now;
  const meetings=state.planning.meetings||[];
  const shown=meetings.filter(m=>state.meetingFilter==='all'||(state.meetingFilter==='upcoming'?upcoming(m):!upcoming(m))).sort((a,b)=>state.meetingFilter==='past'?b.scheduled_at.localeCompare(a.scheduled_at):a.scheduled_at.localeCompare(b.scheduled_at));
  return `<div class="rb-planning-head"><div><h3>Meetings</h3><span>${meetings.filter(upcoming).length} upcoming · Bangladesh time (UTC+6)</span></div>${canManage()&&active()?`<button class="btn btn-primary" data-action="new-meeting">${icon('plus')} Schedule meeting</button>`:''}</div>
    <div class="rb-planning-nav" aria-label="Meeting filters">${[['upcoming','Upcoming'],['past','Past & closed'],['all','All']].map(([k,label])=>`<button class="rb-planning-switch ${state.meetingFilter===k?'selected':''}" data-action="meeting-filter" data-filter="${k}" aria-pressed="${state.meetingFilter===k}">${label}</button>`).join('')}</div>
    ${shown.length?`<div class="rb-meeting-grid">${shown.map(m=>`<article class="card rb-meeting-card"><div class="rb-meeting-symbol">${icon('calendar')}</div><div class="rb-meeting-main"><div class="rb-meeting-heading"><strong>${e(m.title)}</strong>${statusBadge(m.meeting_status)}</div>
      <span class="rb-meeting-time">${icon('clock')} ${e(meetingDate(m.scheduled_at))}</span>
      ${m.meeting_link?`<a class="rb-meeting-link" href="${e(m.meeting_link)}" target="_blank" rel="noopener noreferrer">${icon('external')} Join meeting</a>`:''}
      ${m.meeting_location?`<div class="rb-meeting-time">${e(m.meeting_location)}</div>`:''}
      ${m.agenda?`<div class="rb-meeting-notes"><p>${e(m.agenda)}</p></div>`:''}</div>
      ${canManage()&&active()?`<details class="rb-context-menu"><summary aria-label="Meeting actions" title="Meeting actions">${icon('dots')}</summary><div class="rb-context-popup"><button data-action="edit-meeting" data-id="${m.meeting_id}">${icon('edit')} Edit meeting</button><button class="danger" data-action="delete-meeting" data-id="${m.meeting_id}">${icon('trash')} Delete</button></div></details>`:''}</article>`).join('')}</div>`:empty('No meetings',state.meetingFilter==='upcoming'?'No upcoming meetings scheduled.':'No meetings in this view.')}`;
}

function meetingForm(m=null){
  openForm(m?'Edit meeting':'Schedule meeting',`
    <div class="form-group"><label>Meeting title</label><input name="title" value="${e(m?.title||'')}" minlength="3" maxlength="180" required></div>
    <div class="form-group"><label>Date and time (Bangladesh, UTC+6)</label><input type="datetime-local" name="scheduled_at" value="${e(m?.scheduled_at||'')}" required></div>
    <div class="form-group"><label>Meeting link (optional)</label><input type="url" name="meeting_link" value="${e(m?.meeting_link||'')}" maxlength="500" placeholder="https://..."></div>
    <div class="form-group"><label>Location (optional)</label><input name="meeting_location" value="${e(m?.meeting_location||'')}" maxlength="250"></div>
    <div class="form-group"><label>Agenda (optional)</label><textarea name="agenda" rows="3" maxlength="5000">${e(m?.agenda||'')}</textarea></div>
    ${m?`<div class="form-group"><label>Status</label><select name="meeting_status">${['scheduled','completed','cancelled'].map(v=>`<option value="${v}" ${m.meeting_status===v?'selected':''}>${v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select></div>`:''}`,
    data=>api(planningUrl(m?`/meetings/${m.meeting_id}`:'/meetings'),{method:m?'PATCH':'POST',body:Object.fromEntries(data)}),m?'Save changes':'Schedule meeting');
}

async function handleMeetingsAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='retry-planning'){await loadProject();render();if(state.planningError)notify(state.planningError,true);else notify('Meetings loaded.');return;}
  if(action==='meeting-filter'){state.meetingFilter=target.dataset.filter;render();return;}
  if(action==='open-event'){
    if(target.dataset.kind==='task'){
      if(await openProject(target.dataset.projectId,'tasks'))await taskDetails(idValue);
    } else if(await openProject(target.dataset.projectId,'meetings')){state.meetingFilter='all';render();}
    return;
  }
  if(action==='new-meeting'){meetingForm();return;}
  if(action==='edit-meeting'){const m=state.planning.meetings.find(x=>String(x.meeting_id)===String(idValue));if(m)meetingForm(m);return;}
  if(action==='delete-meeting'){
    confirmAction('Delete meeting','Delete this meeting? Meetings with historical notes can be cancelled instead.',()=>api(planningUrl(`/meetings/${idValue}`),{method:'DELETE',body:{}}),true);return;
  }
}

export { meetingDate, renderMeetingPage, meetingForm, handleMeetingsAction };
