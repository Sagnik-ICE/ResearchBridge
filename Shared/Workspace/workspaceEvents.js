// ResearchBridge — workspaceEvents.
// Feature view, interactions, or shared workspace helpers.
import { closeNotifications, handleNotificationsAction, noticePopover } from '/feature/Notifications/notificationsPanel.js';
import { notify } from '/shared/ui.js';
import { handleDiscussionAction, showMentionOptions, syncChatComposer } from '/feature/Discussion/discussionPanel.js';
import { state } from '/shared/workspaceState.js';
import { handleLibraryAction, renderLibrary } from '/feature/Research_Library/libraryPanel.js';
import { handleCoreAction, render, searchInput } from '/shared/workspace.js';
import { e } from '/js/api.js';
import { handleInviteAction } from '/feature/Invitations/invitationsPanel.js';
import { handleTeamAction } from '/feature/Team_Management/teamPanel.js';
import { handleProfileAction } from '/feature/Profile/profilePanel.js';
import { handleAuthAction } from '/feature/Authentication/sessionActions.js';
import { handleProjectsAction } from '/feature/Research_Projects/researchPanel.js';
import { handleMeetingsAction } from '/feature/Meetings/meetingsPanel.js';
import { handleTasksAction } from '/feature/Task_Management/tasksPanel.js';

function registerActionClicks(){
  document.addEventListener('click',event=>{
  if(!event.target.closest('#notificationAnchor'))closeNotifications();
  const target=event.target.closest('[data-action]'); if(!target)return;
  target.closest('details')?.removeAttribute('open');
  event.preventDefault(); handleAction(target).catch(error=>notify(error.message,true));
});
}

function registerWorkspaceInput(){
  document.addEventListener('input', event=>{
  if(event.target.id==='chatInput'){syncChatComposer(event.target);if(!event.isComposing)showMentionOptions(event.target);return;}
  if(event.target.closest('#profileInfoForm')){const status=document.querySelector('#profileSaveStatus');if(status)status.textContent='';}
  if(event.target.id==='librarySearch'){
    state.libraryQuery=event.target.value;
    const staged=document.createElement('div');
    staged.innerHTML=renderLibrary();
    const current=document.querySelector('#librarySections');
    const updated=staged.querySelector('#librarySections');
    if(current&&updated)current.innerHTML=updated.innerHTML;
    return;
  }
  if(event.target.id!=='profileEmail' || !state.profile)return;
  const panel=document.querySelector('#profileEmailCheck');
  if(panel){const changed=event.target.value.trim().toLowerCase()!==state.profile.email.toLowerCase();panel.hidden=!changed;panel.querySelector('input').required=changed;}
});
}

function registerWorkspaceFilters(){
  document.addEventListener('change', event => {
  if(event.target.id==='myTaskFilter'){state.taskFilter=event.target.value;render();return;}
  if(event.target.id==='taskCategoryFilter'){state.taskCategory=event.target.value;render();return;}
  if (event.target.id==='homeProjectFilter') {
    state.homeFilter=event.target.value;
    render();
  }
});
}

function registerEscapeKey(){
  document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!noticePopover.hidden){closeNotifications(true);}
  if(event.key==='Escape') document.querySelector('#searchResults').hidden=true;
});
}

function registerSearchInput(){
  searchInput.addEventListener('input',()=>{
  closeNotifications();
  const query=searchInput.value.trim().toLowerCase();
  const results=document.querySelector('#searchResults');
  if(!query) { results.hidden=true;results.innerHTML='';return; }
  const projects=state.projects.filter(p=>p.title.toLowerCase().includes(query)).slice(0,5)
    .map(p=>`<button data-action="open-project" data-id="${p.project_id}"><strong>${e(p.title)}</strong><small>Research</small></button>`);
  const tasks=state.mine.filter(t=>t.title.toLowerCase().includes(query)||t.project_title.toLowerCase().includes(query)).slice(0,5)
    .map(t=>`<button data-action="task-from-global" data-id="${t.task_id}" data-project-id="${t.project_id}"><strong>${e(t.title)}</strong><small>${e(t.project_title)} · Task</small></button>`);
  results.innerHTML=[...projects,...tasks].join('') || '<div class="search-empty">No matching research or tasks.</div>';
  results.hidden=false;
});
}

function registerSearchFocus(){
  searchInput.addEventListener('focus',()=>{if(searchInput.value.trim())searchInput.dispatchEvent(new Event('input'));});
}

function registerSearchOutsideClick(){
  document.addEventListener('click',event=>{
  if(!event.target.closest('.global-search')) document.querySelector('#searchResults').hidden=true;
  if(event.target.closest('.search-results [data-action]')) { searchInput.value='';document.querySelector('#searchResults').hidden=true; }
});
}

function registerMenuOutsideClick(){
  document.addEventListener('click',event=>{for(const menu of document.querySelectorAll('details[open]'))if(!menu.contains(event.target))menu.removeAttribute('open');});
}

function registerMenuEscape(){
  document.addEventListener('keydown',event=>{if(event.key==='Escape')document.querySelectorAll('details[open]').forEach(m=>m.removeAttribute('open'));});
}

// Route each button action to the feature that owns its implementation.
async function handleAction(target){
  switch(target.dataset.action){
    case 'choose-mention':
    case 'edit-message':
    case 'delete-message':
      return handleDiscussionAction(target);
    case 'nav-invites':
    case 'invite-member':
    case 'invite-accept':
    case 'invite-decline':
      return handleInviteAction(target);
    case 'join-team':
    case 'team-access':
    case 'disable-team-access':
    case 'join-approve':
    case 'join-decline':
    case 'transfer-owner':
    case 'leave-team':
    case 'change-role':
    case 'remove-member':
      return handleTeamAction(target);
    case 'member-profile':
    case 'delete-profile':
    case 'edit-profile':
    case 'profile-back':
    case 'portfolio-add':
    case 'portfolio-edit':
    case 'portfolio-delete':
    case 'nav-profile':
    case 'choose-avatar':
    case 'remove-avatar':
      return handleProfileAction(target);
    case 'logout':
      return handleAuthAction(target);
    case 'show-notifications':
    case 'close-notifications':
    case 'retry-notifications':
    case 'notification-history':
    case 'more-notifications':
    case 'mark-all-notifications':
    case 'open-notification':
      return handleNotificationsAction(target);
    case 'new-project':
    case 'open-project':
    case 'project-tab':
    case 'edit-project':
    case 'project-status':
    case 'delete-project':
      return handleProjectsAction(target);
    case 'retry-planning':
    case 'meeting-filter':
    case 'open-event':
    case 'new-meeting':
    case 'edit-meeting':
    case 'delete-meeting':
      return handleMeetingsAction(target);
    case 'task-from-global':
    case 'new-task':
    case 'task-view':
    case 'task-edit':
    case 'task-delete':
    case 'review-task':
      return handleTasksAction(target);
    case 'library-filter':
    case 'library-root':
    case 'upload-library':
    case 'download-file':
    case 'delete-file':
      return handleLibraryAction(target);
    default: return handleCoreAction(target);
  }
}

export { registerActionClicks, registerWorkspaceInput, registerWorkspaceFilters, registerEscapeKey, registerSearchInput, registerSearchFocus, registerSearchOutsideClick, registerMenuOutsideClick, registerMenuEscape, handleAction };
