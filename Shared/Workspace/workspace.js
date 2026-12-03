// ResearchBridge — workspace.
// Feature view, interactions, or shared workspace helpers.
import { invitationRevision, renderInvites } from '/feature/Invitations/invitationsPanel.js';
import { api } from '/js/api.js';
import { dialog, libraryUrl, main, messagesUrl, planningUrl, projectUrl, state, tasksUrl } from '/shared/workspaceState.js';
import { renderNotificationHistory, updateNotificationBadge } from '/feature/Notifications/notificationsPanel.js';
import { btn, empty, notify } from '/shared/ui.js';
import { resetDiscussion } from '/feature/Discussion/discussionPanel.js';
import { renderHome } from '/feature/Dashboard/overviewPanel.js';
import { renderProjects, renderWorkspace } from '/feature/Research_Projects/researchPanel.js';
import { renderMyTasks } from '/feature/Task_Management/tasksPanel.js';
import { renderProfile, updateUserChrome } from '/feature/Profile/profilePanel.js';

async function loadGlobal() {
  const revision=++invitationRevision.value;
  const [projects,invites,tasks,dashboard,planning] = await Promise.all([api('/projects'),api('/invitations'),api('/tasks/mine'),api('/dashboard'),api('/planning')]);
  state.projects=projects.projects; if(revision===invitationRevision.value)state.invitations=invites.invitations; state.mine=tasks.tasks;state.dashboard=dashboard;state.planningEvents=planning.events||[];
  if (state.homeFilter !== 'all' && !state.projects.some(p=>String(p.project_id)===state.homeFilter)) state.homeFilter='all';
  const count=document.querySelector('#inviteCount');
  count.textContent=state.invitations.length; count.hidden=state.invitations.length===0;
  updateNotificationBadge();
}

async function openProject(projectId, tab='overview') {
  if (state.projectId!==String(projectId)) {state.libraryCategory=null;state.libraryQuery='';state.taskCategory='all';state.meetingFilter='upcoming';}
  state.view='project';state.projectId=String(projectId);state.tab=tab;
  main.innerHTML='<div class="loading">Opening research…</div>';
  try {
    if (!await loadProject()) return false;
    render();
    if (state.planningError) notify('Research opened. Meetings are temporarily unavailable.', true);
    return true;
  } catch (error) {
    // A failed request must never leave the user on an endless loading screen.
    if(state.view!=='project'||state.projectId!==String(projectId))return false;
    state.view='projects';state.project=null;
    render();
    notify(`Unable to open research: ${error.message}`, true);
    return false;
  }
}

async function loadProject() {
  // Meeting loading must not block
  // existing project features such as Tasks, Library, Discussion, and Team.
  const requestProject=state.projectId;
  const [p,m,t,msg,library,planningResult] = await Promise.all([
    api(projectUrl('')),api(projectUrl('/members')),api(tasksUrl('')),api(messagesUrl('')),api(libraryUrl('')),
    api(planningUrl('/meetings')).then(data=>({data,error:null}),error=>({data:null,error:error.message}))
  ]);
  if(state.view!=='project'||state.projectId!==requestProject)return false;
  state.project=p.project;state.members=m.members;state.tasks=t.tasks;state.messages=msg.messages;state.files=library.files;state.libraryTotals=library.totals||null;
  state.planningError=planningResult.error;
  state.planning=planningResult.data||{meetings:[]};
  state.teamAccess=null;state.joinRequests=[];state.teamError=null;if(['owner','supervisor'].includes(state.project.project_role)){try{const t=await api('/team/'+requestProject);if(state.view!=='project'||state.projectId!==requestProject)return false;state.teamAccess=t.access;state.joinRequests=t.requests;}catch(err){if(state.view!=='project'||state.projectId!==requestProject)return false;state.teamError=err.message;}}
  return true;
}

async function refresh() {
  await loadGlobal();
  if(state.view==='project') await loadProject();
  if(state.view==='invites')state.myRequests=(await api('/team/mine')).requests;
  if(state.view==='profile')state.profileItems=(await api('/profile/items')).items;
  render();
}

function navState() {
  document.querySelectorAll('.nav-list [data-action]').forEach(node=>{
    const name=node.dataset.action.replace('nav-','');
    node.classList.toggle('active',state.view===name || (state.view==='project' && name==='projects'));
  });
  document.querySelector('#breadcrumbs').textContent = state.view==='project'
    ? `My Research / ${state.project?.title || 'Research'}`
    : `${({home:'Overview',projects:'My Research',tasks:'My Tasks',invites:'Invitations',profile:'My Profile',notifications:'Notifications'})[state.view] || 'Overview'}`;
  document.querySelector('#sidebar').classList.remove('open');
  document.querySelector('#mobileOverlay').hidden=true;

}

function render() {
  resetDiscussion();
  navState();
  switch(state.view){
    case 'home': main.innerHTML=renderHome();break;
    case 'notifications': main.innerHTML=renderNotificationHistory();break;
    case 'projects': main.innerHTML=renderProjects();break;
    case 'tasks': main.innerHTML=renderMyTasks();break;
    case 'invites': main.innerHTML=renderInvites();break;
    case 'profile': main.innerHTML=renderProfile();break;
    case 'project': main.innerHTML=renderWorkspace();break;
  }
  if(state.view==='project' && state.tab==='discussion') { const log=document.querySelector('#messageList');if(log)log.scrollTop=log.scrollHeight; }
}

const searchInput=document.querySelector('#globalSearch');

async function bootstrap(){
  try {
    const {user}=await api('/auth/me');state.user=user;
    updateUserChrome();
    await refresh();
  }catch(error){main.innerHTML=empty('Connection problem',error.message,btn('Retry','nav-home','','btn-primary'));}
}

async function handleCoreAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='close-dialog'){dialog.close();return;}
  if(action==='toggle-menu'){const opened=document.querySelector('#sidebar').classList.toggle('open');document.querySelector('#mobileOverlay').hidden=!opened;return;}
  if(action.startsWith('nav-')){await loadGlobal();state.view=action.slice(4);render();return;}
}

export { loadGlobal, openProject, loadProject, refresh, navState, render, searchInput, bootstrap, handleCoreAction };
