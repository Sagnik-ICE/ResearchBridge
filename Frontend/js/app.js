import { resizeAvatar } from './avatar.js';
import { api, e, formatDate } from './api.js';

const state = {
  teamAccess:null, joinRequests:[], myRequests:[], profileItems:[], editingProfile:false, taskFilter:'all', user: null, projects: [], invitations: [], mine: [], dashboard: { research: [], notifications: [], unread_count: 0, unread_by_project: [], activity: [] }, homeFilter: 'all',
  view: 'home', profile: null, avatarVersion: 1, projectId: null, project: null, members: [], tasks: [], messages: [], files: [], libraryTotals: null, libraryCategory: null, libraryQuery: '', planning: { meetings: [] }, planningError: null, planningEvents: [], taskCategory: 'all', meetingFilter: 'upcoming', tab: 'overview'
};
const main = document.querySelector('#mainContent');
const dialog = document.querySelector('#appDialog');
const toast = document.querySelector('#toast');
const canManage = () => ['owner','supervisor','lead'].includes(state.project?.project_role);
const isOwner = () => state.project?.project_role === 'owner';
const active = () => state.project?.project_status === 'active';
const projectUrl = suffix => `/projects/${state.projectId}${suffix}`;
const tasksUrl = suffix => `/tasks/${state.projectId}${suffix}`;
const messagesUrl = suffix => `/messages/${state.projectId}${suffix}`;
const libraryUrl = suffix => `/library/${state.projectId}${suffix}`;
const planningUrl = suffix => `/planning/${state.projectId}${suffix}`;
const initials = name => String(name||'RB').split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
const icon = (name) => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const byProject = id => state.dashboard.research.find(x => String(x.project_id) === String(id)) || {total_tasks:0, completed_tasks:0, open_tasks:0};
const percentDone = id => { const p=byProject(id); return Number(p.total_tasks)>0 ? Math.min(100,Math.round(Number(p.completed_tasks)/Number(p.total_tasks)*100)) : 0; };
const filtered = row => state.homeFilter==='all'||String(row.project_id)===state.homeFilter;
// Calendar dates and Bangladesh meeting wall times are deliberately not UTC instants.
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
const activityLabel = a => {
  const entity=({task:'a task',submission:'a submission',project:'the research',member:'a team member',invitation:'an invitation',message:'a message',milestone:'a milestone',progress:'a progress report',meeting:'a meeting'})[a.entity_type] || 'a record';
  const special=({invite:'sent a research invitation',submit:'submitted work for review',approved:'approved a submission',revision:'requested changes',transfer_owner:'transferred ownership',role_change:'changed a team role',remove:'removed a member',archived:'archived the research',active:'restored the research'})[a.action];
  const verb=({create:'created',update:'updated',delete:'deleted',accept:'accepted',decline:'declined'})[a.action] || 'updated';
  return `${a.actor_name || 'Researcher'} ${special || `${verb} ${entity}`}`;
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

// Notification popover is outside the main view, so reading notices never resets forms.
const noticePopover=document.querySelector('#notificationPopover');
const noticeTrigger=document.querySelector('.notification-trigger');
const noticePanel={rows:[],loading:false,error:'',busy:false,hasMore:false,offset:0};
function updateNotificationBadge(){
  const topCount=document.querySelector('#topNotificationCount');
  const unread=Number(state.dashboard.unread_count||0);
  topCount.textContent=unread>9?'9+':unread;topCount.hidden=unread===0;
  noticeTrigger.setAttribute('aria-label',unread?`Notifications, ${unread} unread`:'View notifications');
  const metric=main.querySelector('.rb36-summary .home-metric:last-child strong');
  if(state.view==='home'&&metric)metric.textContent=state.homeFilter==='all'?unread:Number(state.dashboard.unread_by_project.find(x=>String(x.project_id)===state.homeFilter)?.total||0);
}
function closeNotifications(focus=false){
  if(noticePopover.hidden)return;
  noticePopover.hidden=true;noticeTrigger.setAttribute('aria-expanded','false');noticeTrigger.classList.remove('is-open');if(focus)noticeTrigger.focus();
}
function notificationRows(rows){
  return rows.map(n=>`<button type="button" class="rb-notification-row ${n.is_read?'is-read':'is-unread'}" data-action="open-notification" data-id="${e(n.notification_id)}" data-project-id="${e(n.project_id||'')}"><span class="rb-notification-icon">${icon(/meeting/i.test(n.notification_text)?'calendar':/task|submission/i.test(n.notification_text)?'task':/team|invitation/i.test(n.notification_text)?'users':'bell')}</span><span class="rb-notification-copy"><strong>${e(n.notification_text)}</strong><small>${e(n.project_title||'ResearchBridge')} · ${e(relativeTime(n.created_at))}</small></span>${n.is_read?'':'<span class="rb-notification-dot" aria-label="Unread"></span>'}</button>`).join('');
}
function notificationContent(rows){
  if(noticePanel.loading&&!rows.length)return '<div class="rb-notification-empty">Loading notifications…</div>';
  if(noticePanel.error)return `<div class="rb-notification-empty"><p>${e(noticePanel.error)}</p>${btn('Retry','retry-notifications')}</div>`;
  return rows.length?notificationRows(rows):'<div class="rb-notification-empty">You have no notifications</div>';
}
function renderNotificationPopover(){
  if(noticePopover.hidden)return;
  const action=noticePopover.querySelector('[data-action="mark-all-notifications"]');
  action.disabled=noticePanel.busy||noticePanel.loading||!Number(state.dashboard.unread_count||0);
  action.textContent=noticePanel.busy?'Marking…':'Mark all read';
  document.querySelector('#notificationPopoverBody').innerHTML=noticePanel.loading?'<div class="rb-notification-empty">Loading notifications…</div>':notificationContent(noticePanel.rows.slice(0,8));
}
function renderNotificationHistory(){
  return `${pageHeader('Notifications',`<div class="rb-notification-history-actions">${backButton('Back to Overview','nav-home')}<button type="button" class="btn btn-outline" data-action="mark-all-notifications" ${noticePanel.loading||noticePanel.busy||!Number(state.dashboard.unread_count)?'disabled':''}>${noticePanel.busy?'Marking…':'Mark all read'}</button></div>`)}<section class="card rb-notification-history"><div class="rb-notification-history-body">${notificationContent(noticePanel.rows)}</div>${noticePanel.hasMore?`<div class="rb-notification-footer"><button data-action="more-notifications" ${noticePanel.loading?'disabled':''}>${noticePanel.loading?'Loading…':'Load more'}</button></div>`:''}</section>`;
}
async function fetchNotificationList(append){
  const result=await api('/dashboard/notifications?offset='+ (append?noticePanel.offset:0));
  noticePanel.rows=append?[...noticePanel.rows,...result.notifications]:result.notifications;
  noticePanel.offset=result.next_offset;noticePanel.hasMore=result.has_more;
  state.dashboard.unread_count=result.unread_count;state.dashboard.unread_by_project=result.unread_by_project||[];
  updateNotificationBadge();
}
async function reloadNotifications(){
  noticePanel.loading=true;noticePanel.error='';renderNotificationPopover();if(state.view==='notifications')render();
  try{await fetchNotificationList(false);}catch(error){noticePanel.error=error.message;}finally{noticePanel.loading=false;renderNotificationPopover();if(state.view==='notifications')render();}
}

async function loadGlobal() {
  const [projects,invites,tasks,dashboard,planning] = await Promise.all([api('/projects'),api('/invitations'),api('/tasks/mine'),api('/dashboard'),api('/planning')]);
  state.projects=projects.projects; state.invitations=invites.invitations; state.mine=tasks.tasks;state.dashboard=dashboard;state.planningEvents=planning.events||[];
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
  mentionSelections.clear();chatEpoch++;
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
function projectCard(project) {
  const progress=percentDone(project.project_id), metrics=byProject(project.project_id);
  return `<article class="rb-research-card rb-research-row">
    <div class="rb-research-identity"><span class="rb-project-emblem">${icon('folder')}</span><div class="rb-research-copy"><h3>${e(project.title)}</h3><div class="rb-project-category">${e(project.research_area||'Research')}</div></div></div>
    <div class="rb-research-role"><span class="rb-list-mobile-label">Role</span>${roleBadge(project.project_role)}</div>
    <div class="rb-research-state"><span class="rb-list-mobile-label">Status</span>${statusBadge(project.project_status)}</div>
    <div class="rb-research-counts"><span title="Research members">${icon('users')} ${Number(project.member_count||0)} <span>members</span></span><span title="Open tasks">${icon('task')} ${Number(metrics.open_tasks||0)} <span>open tasks</span></span></div>
    <div class="rb-research-progress"><div><span>${Number(metrics.completed_tasks||0)} / ${Number(metrics.total_tasks||0)} tasks</span><strong>${progress}%</strong></div><div class="rb-list-progress" role="progressbar" aria-label="Tasks completed" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div></div>
    <button type="button" class="btn btn-outline rb-project-open" data-action="open-project" data-id="${project.project_id}" aria-label="Open ${e(project.title)}">Open ${icon('arrow')}</button>
  </article>`;
}

function renderHome(){
  const projectSet=state.projects.filter(filtered);
  const activeProjects=projectSet.filter(p=>p.project_status==='active');
  const myTasks=state.mine.filter(filtered);
  const openTasks=myTasks.filter(t=>t.assignee_status!=='approved'&&!['completed','cancelled'].includes(t.task_status));
  const projectTotals=activeProjects.reduce((sum,p)=>{const m=byProject(p.project_id);sum.total+=Number(m.total_tasks||0);sum.completed+=Number(m.completed_tasks||0);return sum;},{total:0,completed:0});
  const unread=state.homeFilter==='all' ? Number(state.dashboard.unread_count||0) : Number(state.dashboard.unread_by_project.find(x=>String(x.project_id)===state.homeFilter)?.total||0);
  const activity=state.dashboard.activity.filter(filtered).slice(0,4);
  
  const activeSorted=activeProjects.slice(0,5);
  const dueItems=[
    ...openTasks.filter(t=>t.due_date).map(t=>({project_id:t.project_id,title:t.title,event_date:t.due_date,kind:'task',record_id:t.task_id,project_title:t.project_title})),
    ...state.planningEvents.filter(x=>x.kind==='meeting'&&filtered(x))
  ].sort((a,b)=>eventKey(a).localeCompare(eventKey(b))).slice(0,5);
  const taskRows=openTasks.slice().sort((a,b)=>(calendarDate(a.due_date)||'9999-12-31').localeCompare(calendarDate(b.due_date)||'9999-12-31')).slice(0,5);
  const today=new Intl.DateTimeFormat(undefined,{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Dhaka'}).format(new Date());
  const statItems=[['Active research',activeProjects.length,'research','teal'],['Team tasks',projectTotals.total,'task','blue'],['Team completed',projectTotals.completed,'check','violet'],['Unread notices',unread,'bell','green']];
  return `<div class="dashboard-titlebar"><h1>Research Overview</h1><div class="dashboard-controls"><label for="homeProjectFilter" class="visually-hidden">Filter research</label><select id="homeProjectFilter" aria-label="Filter dashboard by research"><option value="all">All research</option>${state.projects.map(p=>`<option value="${p.project_id}" ${state.homeFilter===String(p.project_id)?'selected':''}>${e(p.title)}</option>`).join('')}</select><time>${today}</time></div></div>
    <div class="home-metrics rb36-summary" aria-label="Research statistics">${statItems.map(([label,value,glyph,color])=>`<div class="card home-metric"><div class="home-metric-icon ${color}">${icon(glyph)}</div><div class="rb36-metric-copy"><span>${label}</span><strong>${value}</strong></div></div>`).join('')}</div><div class="research-home-grid rb36-dashboard-grid">
      <section class="card home-panel"><div class="home-panel-head"><h2>Recent Activity</h2></div><div class="home-panel-list">${activity.length?activity.map(a=>`<div class="home-activity-row"><span class="home-row-icon activity-icon">${icon('activity')}</span><div class="home-row-copy"><strong>${e(activityLabel(a))}</strong><small>${e(a.project_title)} · ${relativeTime(a.created_at)}</small></div></div>`).join(''):'<div class="home-empty">No recent activity</div>'}</div></section>
      <section class="card home-panel"><div class="home-panel-head"><h2>Active Research</h2><button type="button" data-action="nav-projects" class="home-view-link">View all ${icon('chevron')}</button></div><div class="home-panel-list">${activeSorted.length?activeSorted.map(p=>{const metrics=byProject(p.project_id),progress=percentDone(p.project_id);return `<button type="button" class="home-project-row" data-action="open-project" data-id="${p.project_id}"><span class="home-project-icon">${e(initials(p.title))}</span><div class="home-project-data"><div class="home-project-name"><strong>${e(p.title)}</strong><span>${progress}%</span></div><div class="home-progress-track" role="progressbar" aria-label="Task completion" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div><small>${Number(metrics.completed_tasks)} / ${Number(metrics.total_tasks)} tasks completed · ${e(p.member_count)} members</small></div></button>`;}).join(''):'<div class="home-empty">No active research</div>'}</div></section>
      <section class="card home-panel"><div class="home-panel-head"><h2>Deadlines &amp; meetings</h2><button type="button" data-action="nav-tasks" class="home-view-link">View tasks ${icon('chevron')}</button></div><div class="home-panel-list">${dueItems.length?dueItems.map(t=>{const due=civilDay(t.event_date),late=t.kind==='task'?calendarDate(t.event_date)<calendarDate(bangladeshNow()):String(t.event_date)<bangladeshNow();return `<button type="button" class="home-deadline-row" data-action="open-event" data-id="${t.record_id}" data-kind="${e(t.kind)}" data-project-id="${t.project_id}"><span class="home-date-tile ${late?'overdue':''}"><em>${new Intl.DateTimeFormat(undefined,{month:'short',timeZone:'UTC'}).format(due)}</em><strong>${new Intl.DateTimeFormat(undefined,{day:'2-digit',timeZone:'UTC'}).format(due)}</strong></span><span class="home-row-copy"><strong>${e(t.title)}</strong><small>${e(t.project_title)} · ${e(t.kind)}${late?' · Overdue':''}</small></span></button>`;}).join(''):'<div class="home-empty">No upcoming deadlines</div>'}</div></section>
      <section class="card home-panel"><div class="home-panel-head"><h2>My Remaining Tasks</h2><button type="button" data-action="nav-tasks" class="home-view-link">View all ${icon('chevron')}</button></div><div class="home-panel-list">${taskRows.length?taskRows.map(t=>`<button type="button" class="home-task-row" data-action="task-from-global" data-id="${t.task_id}" data-project-id="${t.project_id}"><span class="home-row-icon task-icon">${icon('task')}</span><span class="home-row-copy"><strong>${e(t.title)}</strong><small>${e(t.project_title)} · ${formatDate(t.due_date)}</small></span>${statusBadge(t.assignee_status)}</button>`).join(''):'<div class="home-empty">No remaining tasks</div>'}</div></section>
    </div>`;
}
function renderProjects(){
  return `${pageHeader('My Research',btn('New Research','new-project','','btn-primary'))}
    ${state.projects.length?`<section class="card rb-research-list" aria-label="Research projects"><div class="rb-research-list-head"><span>Research</span><span>Role</span><span>Status</span><span>Team &amp; tasks</span><span>Task completion</span><span></span></div>${state.projects.map(projectCard).join('')}</section>`:
      empty('No research yet','Join a research team or create your first project.')}`;
}

function renderMyTasks(){
 const pending=state.mine.filter(t=>t.assignee_status!=='approved'&&!['completed','cancelled'].includes(t.task_status));
 const rows=state.mine.filter(t=>state.taskFilter==='all'||(state.taskFilter==='open'?pending.includes(t):t.assignee_status==='approved'));
 return `${pageHeader('My Tasks')}<div class="rb35-metrics">${[['Assigned',state.mine.length,'task'],['Remaining',pending.length,'clock'],['Approved',state.mine.filter(t=>t.assignee_status==='approved').length,'check']].map(([n,v,i])=>`<div class="card rb35-metric">${icon(i)}<div><small>${n}</small><strong>${v}</strong></div></div>`).join('')}</div>
 <section class="card rb35-list"><div class="rb35-list-head"><h2>Assignments</h2><select id="myTaskFilter" aria-label="Filter assignments">${[['all','All tasks'],['open','Remaining'],['approved','Approved']].map(([v,n])=>`<option value="${v}" ${state.taskFilter===v?'selected':''}>${n}</option>`).join('')}</select></div>${rows.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Task</th><th>Research</th><th>Deadline</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr><td><strong>${e(t.title)}</strong></td><td>${e(t.project_title)}</td><td>${formatDate(t.due_date)}</td><td>${statusBadge(t.task_status==='cancelled'?'cancelled':t.assignee_status)}</td><td>${btn('Open','task-from-global',`data-id="${t.task_id}" data-project-id="${t.project_id}"`,'btn-outline btn-small')}</td></tr>`).join('')}</tbody></table></div>`:empty('No matching tasks','')}</section>`;
}
function renderInvites(){
 return `${pageHeader('Invitations',btn('Join a team','join-team','','btn-primary'))}<div class="rb35-two"><section class="card rb35-list"><div class="rb35-list-head"><h2>Invitations</h2><span class="tag">${state.invitations.length} pending</span></div>${state.invitations.map(i=>`<div class="rb35-entry"><div class="rb-category-icon mint">${icon('users')}</div><div class="rb35-grow"><strong>${e(i.project_title)}</strong><small>${e(i.invited_by)} · ${e(i.invited_role)}</small></div><div class="rb35-actions">${btn('Accept','invite-accept',`data-id="${i.invitation_id}"`,'btn-primary btn-small')}${btn('Decline','invite-decline',`data-id="${i.invitation_id}"`,'btn-outline btn-small')}</div></div>`).join('')||empty('No pending invitations','')}</section><section class="card rb35-list"><div class="rb35-list-head"><h2>Join requests</h2></div>${state.myRequests.map(r=>`<div class="rb35-entry"><div class="rb35-grow"><strong>${e(r.title)}</strong><small>${formatDate(r.requested_at)}</small></div>${statusBadge(r.request_status)}</div>`).join('')||empty('No join requests','')}</section></div>`;
}
const portfolioLabels={publication:'Publications',project:'Projects',achievement:'Achievements',other:'Other'};
function portfolio(items,editable=false){return Object.entries(portfolioLabels).filter(([key])=>items.some(i=>i.item_type===key)).map(([key,label])=>`<section class="card rb35-list"><div class="rb35-list-head"><h2>${label}</h2>${editable?btn('+ Add','portfolio-add',`data-type="${key}"`,'btn-outline btn-small'):''}</div>${items.filter(i=>i.item_type===key).map(i=>`<div class="rb35-entry rb35-portfolio-entry"><div class="rb35-grow"><strong>${e(i.title)}</strong>${i.description?`<p>${e(i.description)}</p>`:''}${i.visit_url&&/^https?:\/\//i.test(i.visit_url)?`<a class="rb35-visit" href="${e(i.visit_url)}" target="_blank" rel="noopener noreferrer">Visit link ${icon('external')}</a>`:''}</div>${editable?`<div class="rb35-actions">${btn('Edit','portfolio-edit',`data-id="${i.item_id}"`,'btn-outline btn-small')}${btn('Delete','portfolio-delete',`data-id="${i.item_id}"`,'btn-outline btn-small')}</div>`:''}</div>`).join('')||(editable?'<div class="rb35-empty">No entries</div>':'')}</section>`).join('');}
function profileDisplay(p,items,own=false){const photo=own?'/api/profile/avatar?v='+state.avatarVersion:`/api/profile/team/${state.projectId}/${p.user_id}/avatar`;return `<div class="card rb35-profile-banner"><span class="rb35-large-avatar">${p.has_avatar?`<img src="${photo}" alt="Profile photo">`:e(initials(p.full_name))}</span><div class="rb35-grow"><h1>${e(p.full_name)}</h1><p>${[p.academic_title,p.department,p.institution].filter(Boolean).map(e).join(' · ')}</p>${own?`<small>${e(p.email)}</small>`:''}</div>${own?`<div class="rb35-actions">${btn('Edit profile','edit-profile','','btn-outline')}${btn('+ Add to profile','portfolio-add','','btn-primary')}</div>`:''}</div><div class="rb35-profile-sections"><section class="card rb35-list"><div class="rb35-list-head"><h2>About</h2></div><div class="rb35-bio">${p.bio?e(p.bio):'No biography added.'}${p.research_interests?`<h3>Research interests</h3><p>${e(p.research_interests)}</p>`:''}</div></section>${portfolio(items,own)}</div>`;}
function portfolioForm(item=null,type='publication'){openForm(item?'Edit portfolio entry':'Add portfolio entry',`<div class="form-group"><label>Type</label><select name="item_type">${Object.entries(portfolioLabels).map(([k,v])=>`<option value="${k}" ${(item?.item_type||type)===k?'selected':''}>${v}</option>`).join('')}</select></div><div class="form-group"><label>Title</label><input name="title" maxlength="250" required value="${e(item?.title||'')}"></div><div class="form-group"><label>Description (optional)</label><textarea name="description" maxlength="3000" rows="3">${e(item?.description||'')}</textarea></div><div class="form-group"><label>Visit link (required for publications)</label><input name="visit_url" type="url" maxlength="1000" value="${e(item?.visit_url||'')}"></div>`,data=>api('/profile/items'+(item?'/'+item.item_id:''),{method:item?'PATCH':'POST',body:Object.fromEntries(data)}),item?'Save changes':'Add entry');}
function renderProfile(){
  const p=state.profile;
  if(!p) return `<div class="loading">Loading profile…</div>`;
  if(!state.editingProfile)return `${pageHeader('My Profile')}${profileDisplay(p,state.profileItems,true)}`;
  const field=(key,label,max,extra='')=>`<div class="form-group"><label for="profile-${key}">${label}</label><input id="profile-${key}" name="${key}" value="${e(p[key]||'')}" maxlength="${max}" ${extra}></div>`;
  return `${pageHeader('Edit Profile',backButton('Back to Profile','profile-back'))}
    <section class="card rb36-photo-card"><div class="rb36-photo-identity"><span class="profile-photo-preview" id="profilePhotoPreview">${p.has_avatar?`<img src="/api/profile/avatar?v=${state.avatarVersion}" alt="Your profile photo">`:e(initials(p.full_name))}</span><div class="rb36-identity-text"><h2 id="profileEditorName">${e(p.full_name)}</h2><p id="profileEditorEmail">${e(p.email)}</p></div></div><div class="profile-photo-buttons" id="profilePhotoButtons">${photoActions(p)}</div><input id="profilePhotoInput" type="file" accept="image/jpeg,image/png,image/webp" class="visually-hidden"></section>
    <form id="profileInfoForm" class="rb36-info-form">
    <div class="rb36-profile-grid">
      <section class="card profile-card rb36-edit-card"><div class="profile-card-heading"><h2>${icon('users')} Personal information</h2></div><div class="profile-form">
        <div class="form-group"><label for="profileName">Full name</label><input id="profileName" name="full_name" value="${e(p.full_name)}" minlength="2" maxlength="120" required autocomplete="name"></div>
        <div class="form-group"><label for="profileEmail">Email address</label><input id="profileEmail" name="email" type="email" value="${e(p.email)}" maxlength="190" required autocomplete="email"></div>
        ${field('phone','Phone (optional)',40,'type="tel" autocomplete="tel"')}
        <div class="profile-email-check" id="profileEmailCheck" hidden><label for="profileCurrentPassword">Current password</label><input id="profileCurrentPassword" name="current_password" type="password" autocomplete="current-password" placeholder="Required to change email"></div>
      </div></section>
      <section class="card profile-card rb36-edit-card"><div class="profile-card-heading"><h2>${icon('research')} Academic information</h2></div><div class="profile-form">
        ${field('institution','Institution / organization',180)}${field('department','Department / research field',180)}${field('academic_title','Position / title',120)}
      </div></section>
    </div>
    <section class="card profile-card rb36-about"><div class="profile-card-heading"><h2>${icon('edit')} Research profile</h2></div><div class="profile-form rb36-about-fields"><div class="form-group"><label for="profileInterests">Research interests</label><textarea id="profileInterests" name="research_interests" rows="3" maxlength="400" placeholder="Your research areas">${e(p.research_interests||'')}</textarea></div><div class="form-group"><label for="profileBio">About</label><textarea id="profileBio" name="bio" rows="3" maxlength="1500" placeholder="Brief research bio">${e(p.bio||'')}</textarea></div></div><div class="rb36-form-footer"><span id="profileSaveStatus" role="status" aria-live="polite"></span><button class="btn btn-primary" type="submit">Save changes</button></div></section>
    </form>
    <section class="card profile-card rb36-security"><div class="profile-card-heading"><h2>${icon('check')} Password &amp; security</h2></div><form id="profilePasswordForm" class="profile-form profile-security-form"><div class="rb36-password-fields"><div class="form-group"><label for="oldPassword">Current password</label><input id="oldPassword" name="current_password" type="password" autocomplete="current-password" required></div><div class="form-group"><label for="nextPassword">New password</label><input id="nextPassword" name="new_password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></div><div class="form-group"><label for="confirmPassword">Confirm new password</label><input id="confirmPassword" name="confirm_password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></div></div><div class="rb36-form-footer rb36-security-footer"><span class="muted">Minimum 10 characters</span><button class="btn btn-outline" type="submit">Update password</button></div></form></section>`;
}
function photoActions(p){return `<button type="button" data-action="choose-avatar" class="btn btn-outline">${icon('camera')} ${p.has_avatar?'Change photo':'Upload photo'}</button>${p.has_avatar?'<button type="button" data-action="remove-avatar" class="btn btn-ghost">Remove</button>':''}`;}
function updateProfileEditor(){
  const p=state.profile;if(!p||state.view!=='profile'||!state.editingProfile)return;
  const photo=document.querySelector('#profilePhotoPreview'),buttons=document.querySelector('#profilePhotoButtons');
  if(photo)photo.innerHTML=p.has_avatar?`<img src="/api/profile/avatar?v=${state.avatarVersion}" alt="Your profile photo">`:e(initials(p.full_name));
  if(buttons)buttons.innerHTML=photoActions(p);
  const name=document.querySelector('#profileEditorName'),email=document.querySelector('#profileEditorEmail');
  if(name)name.textContent=p.full_name;if(email)email.textContent=p.email;
}

function updateUserChrome(){
  const user=state.user;if(!user)return;
  const setText=(id,value)=>{const node=document.getElementById(id);if(node)node.textContent=value;};
  setText('userName',user.full_name);setText('userEmail',user.email);
  for(const id of ['userInitials','topUserInitials']){
    const node=document.getElementById(id);if(!node)continue;
    if(user.has_avatar){node.innerHTML=`<img src="/api/profile/avatar?v=${state.avatarVersion}" alt="">`;}
    else node.textContent=initials(user.full_name);
  }
}
async function openProfile(){
  state.editingProfile=false;
  main.innerHTML='<div class="loading">Loading profile…</div>';
  const [{profile},{items}]=await Promise.all([api('/profile'),api('/profile/items')]);state.view='profile';state.profile=profile;state.profileItems=items;
  state.user={...state.user,full_name:profile.full_name,email:profile.email,has_avatar:profile.has_avatar};
  updateUserChrome();render();
}
function renderWorkspace(){
  const p=state.project;
  const tabs=[['overview','Overview'],['tasks','Tasks'],['library','Library'],['discussion','Discussion'],['meetings','Meetings'],['team','Team']];
  const settings=isOwner()||p.project_role==='lead';
  let more='';
  if(settings)more=`<details class="actions-menu rb35-manage"><summary class="btn btn-outline">${icon('edit')} Manage research ${icon('chevron')}</summary><div class="menu-pop">
    ${isOwner()||p.project_role==='lead'?`<button data-action="edit-project">${icon('edit')} Edit details</button>`:''}
    ${isOwner()?`<button data-action="project-status">${icon('archive')} ${active()?'Archive':'Restore'}</button><button data-action="transfer-owner">${icon('users')} Transfer ownership</button><button class="danger" data-action="delete-project">${icon('trash')} Delete research</button>`:''}
    </div></details>`;
  return `<div class="project-hero"><div class="project-hero-top"><div>${backButton('Back to My Research','nav-projects')}<h1>${e(p.title)}</h1><p>${e(p.research_area||'Research')} · ${e(state.members.length)} members · ${roleBadge(p.project_role)} ${statusBadge(p.project_status)}</p></div>${more}</div></div>
    <div class="tabs" role="tablist">${tabs.map(([key,title])=>`<button class="tab ${state.tab===key?'selected':''}" data-action="project-tab" data-tab="${key}">${title}</button>`).join('')}</div>
    ${state.tab==='overview'?renderProjectOverview():state.tab==='tasks'?renderProjectTasks():state.tab==='library'?renderLibrary():state.tab==='team'?renderProjectTeam():state.tab==='meetings'?renderMeetingPage():renderDiscussion()}`;
}
function renderProjectOverview(){
  const countedTasks=state.tasks.filter(t=>t.task_status!=='cancelled');
  const completed=countedTasks.filter(t=>t.task_status==='completed').length;
  const toReview=countedTasks.reduce((acc,t)=>acc+t.assignees.filter(a=>a.assignee_status==='submitted').length,0);
  const recent=state.tasks.slice(0,6);
  const upcoming=state.planning.meetings.filter(m=>m.meeting_status==='scheduled'&&m.scheduled_at>=bangladeshNow()).length;
  const metric=(label,value,glyph,tone)=>`<div class="card quick-summary rb-overview-stat"><div><span>${label}</span><strong>${value}</strong></div><span class="rb-category-icon ${tone}">${icon(glyph)}</span></div>`;
  return `<div class="row-summary rb-overview-summary">
    ${metric('Research members',state.members.length,'users','mint')}
    ${metric('Tasks completed',`${completed} / ${countedTasks.length}`,'check','blue')}
    ${metric('Awaiting review',toReview,'clock','amber')}
  </div><div class="workspace-panels rb-balanced-overview">
    <section class="card rb-overview-panel"><div class="rb-overview-heading"><h2>Research Tasks</h2><span>${state.tasks.length} total</span></div>
    ${recent.length?`<div class="table-wrap rb-overview-table"><table class="table"><thead><tr><th>Task</th><th>Assigned to</th><th>Deadline</th><th>Status</th></tr></thead><tbody>${recent.map(t=>taskRow(t,false)).join('')}</tbody></table></div>`:`<div class="rb-overview-empty">No research tasks</div>`}
    ${state.tasks.length>recent.length?`<div class="rb-overview-foot">Showing ${recent.length} of ${state.tasks.length} tasks</div>`:''}</section>
    <section class="card rb-overview-panel"><div class="rb-overview-heading"><h2>Research Team</h2><span>${state.members.length} members</span></div>
      <div class="rb-overview-members">${state.members.map(m=>`<div class="rb-overview-member"><span class="avatar">${e(initials(m.full_name))}</span><span class="rb-overview-member-copy"><strong>${e(m.full_name)}</strong><small>${e(m.project_role)}</small></span></div>`).join('')}</div>
      <div class="rb-overview-meetings">${icon('calendar')} <span>Upcoming meetings</span><strong>${state.planningError?'—':upcoming}</strong></div>
    </section></div>`;
}

function taskRow(t, interactive=true){
  return `<tr><td><strong>${e(t.title)}</strong><span class="subline">${e(t.priority)} priority${t.category?` · ${e(t.category)}`:''}</span></td>
    <td><div class="chip-list">${t.assignees.map(a=>`<span class="chip">${e(a.full_name)}</span>`).join('')}</div></td>
    <td>${formatDate(t.due_date)}</td><td>${statusBadge(t.task_status)}</td>
    ${interactive?`<td>${btn('Open','task-view',`data-id="${t.task_id}"`,'btn-outline btn-small')}</td>`:''}</tr>`;
}
function renderProjectTasks(){
  const categories=[...new Set(state.tasks.map(t=>t.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const rows=state.tasks.filter(t=>state.taskCategory==='all'||(state.taskCategory==='uncategorized'?!t.category:t.category===state.taskCategory.slice(4)));
  return `<div class="toolbar rb-section-toolbar"><h2>All Tasks <span class="rb-muted-count">${state.tasks.length}</span></h2><div class="rb-task-tools"><select id="taskCategoryFilter" aria-label="Filter tasks by category"><option value="all">All categories</option><option value="uncategorized" ${state.taskCategory==='uncategorized'?'selected':''}>Uncategorized</option>${categories.map(c=>`<option value="cat:${e(c)}" ${state.taskCategory==='cat:'+c?'selected':''}>${e(c)}</option>`).join('')}</select>${canManage()&&active()?btn('+ New Task','new-task','','btn-primary'):''}</div></div>
  ${rows.length?`<div class="card table-wrap"><table class="table"><thead><tr><th>Task</th><th>Assigned to</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(t=>taskRow(t)).join('')}</tbody></table></div>`:empty(state.tasks.length?'No matching tasks':'No tasks assigned',state.tasks.length?'Select another category.':'Assigned work will appear here.')}`;
}
function renderProjectTeam(){
 const members=state.members, manager=['owner','supervisor'].includes(state.project.project_role);
 return `<div class="toolbar rb-section-toolbar"><h2>Research Team <span class="rb-muted-count">${members.length}</span></h2>${manager&&active()?btn('Add member','invite-member','','btn-primary'):''}</div>
 ${manager&&state.teamError?`<p class="notice danger-note">${e(state.teamError)}</p>`:''}${manager?`<div class="rb35-two rb35-team-management"><section class="card rb35-list"><div class="rb35-list-head"><h2>${icon('shield')} Team access</h2>${active()?btn(state.teamAccess?'Edit access':'Create access','team-access','','btn-outline btn-small'):''}</div><div class="rb35-access"><div><small>Team ID</small><strong>${e(state.teamAccess?.team_code||'Not configured')}</strong></div>${state.teamAccess&&active()?btn('Disable','disable-team-access','','btn-outline btn-small'):''}</div></section><section class="card rb35-list"><div class="rb35-list-head"><h2>Join requests</h2><span class="tag">${state.joinRequests.length} pending</span></div>${state.joinRequests.map(r=>`<div class="rb35-entry"><div class="rb35-grow"><strong>${e(r.full_name)}</strong><small>${formatDate(r.requested_at)}</small></div>${active()?`<div class="rb35-actions">${btn('Approve','join-approve',`data-id="${r.user_id}"`,'btn-primary btn-small')}${btn('Decline','join-decline',`data-id="${r.user_id}"`,'btn-outline btn-small')}</div>`:''}</div>`).join('')||'<div class="rb35-empty">No pending requests</div>'}</section></div>`:''}
 <div class="card rb35-list"><div class="rb35-list-head"><h2>Members</h2></div>${members.map(m=>`<div class="rb35-entry"><span class="rb-avatar-lg">${m.has_avatar?`<img src="/api/profile/team/${state.projectId}/${m.user_id}/avatar" alt="">`:e(initials(m.full_name))}</span><div class="rb35-grow"><strong>${e(m.full_name)}</strong><small>${e(m.email)}</small></div>${roleBadge(m.project_role)}${btn('View profile','member-profile',`data-id="${m.user_id}"`,'btn-outline btn-small')}${isOwner()&&active()&&String(m.user_id)!==String(state.project.owner_id)?`<details class="rb-context-menu"><summary aria-label="Member actions">${icon('dots')}</summary><div class="rb-context-popup"><button data-action="change-role" data-id="${m.user_id}">${icon('edit')} Change role</button><button class="danger" data-action="remove-member" data-id="${m.user_id}">${icon('trash')} Remove member</button></div></details>`:''}</div>`).join('')}</div>`;
}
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
  const image=m.has_avatar?`<img src="/api/profile/team/${encodeURIComponent(state.projectId)}/${encodeURIComponent(m.user_id)}/avatar?v=${encodeURIComponent(m.avatar_revision||'1')}" alt="" loading="lazy">`:'';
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
// The native textarea remains the only editable field. A non-interactive mirror
// paints confirmed mentions using the very same boundaries as the message encoder.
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

const allowedFileExt = /\.(pdf|docx|xlsx|pptx|txt|csv|zip|png|jpe?g|webp)$/i;
const fileSize = bytes => bytes >= 1024*1024 ? `${(bytes/1024/1024).toFixed(1)} MB` : `${Math.ceil(Number(bytes||0)/1024)} KB`;
const canEditResource = ownerId => active() && (canManage() || String(ownerId) === String(state.user.user_id));
const resourceGroups=[
  {key:'literature',name:'Literature',glyph:'book',tone:'mint'},
  {key:'review',name:'Review',glyph:'sheet',tone:'cyan'},
  {key:'dataset',name:'Datasets',glyph:'database',tone:'blue'},
  {key:'models',name:'Model archives',glyph:'box',tone:'violet'},
  {key:'results',name:'Results',glyph:'activity',tone:'amber'},
  {key:'presentations',name:'Presentations',glyph:'presentation',tone:'rose'},
  {key:'manuscript',name:'Manuscripts',glyph:'file',tone:'cyan'},
  {key:'other',name:'Other resources',glyph:'folder',tone:'slate'}
];
const isModelArchive = f => f.file_category==='models';
const matchesResourceGroup=(f,k)=>f.file_category===k;
const fileGlyph = f => {
  const name=String(f.original_name||'').toLowerCase();
  if(/\.pdf$/.test(name))return {glyph:'file',tone:'rose',type:'PDF'};
  if(/\.(xlsx|csv)$/.test(name))return {glyph:'sheet',tone:'mint',type:/\.csv$/.test(name)?'CSV':'Spreadsheet'};
  if(/\.pptx$/.test(name))return {glyph:'presentation',tone:'amber',type:'Presentation'};
  if(/\.(docx|txt)$/.test(name))return {glyph:'file',tone:'blue',type:'Document'};
  if(/\.zip$/.test(name))return {glyph:isModelArchive(f)?'box':'archive',tone:'violet',type:isModelArchive(f)?'Model archive':'Archive'};
  if(/\.(png|jpg|jpeg|webp)$/.test(name))return {glyph:'image',tone:'cyan',type:'Image'};
  return {glyph:'file',tone:'slate',type:'File'};
};
const messageTime=value=>{
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'':date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZone:'Asia/Dhaka'});
};
function renderLibrary() {
  const folder=resourceGroups.find(c=>c.key===state.libraryCategory);
  const category=folder?.key;
  const query=state.libraryQuery.toLowerCase().trim();
  const docs=state.files.filter(f=>matchesResourceGroup(f,category)&&(!query||[f.original_name,f.uploaded_by_name].some(v=>String(v||'').toLowerCase().includes(query))));
  const totalBytes=Number(state.libraryTotals?.bytes ?? state.files.reduce((t,f)=>t+Number(f.file_size||0),0));
  const usedPercent=Math.min(100,totalBytes/(1024*1024*1024)*100);
  const storageLabel=totalBytes>=1024*1024*1024?`${(totalBytes/(1024*1024*1024)).toFixed(2)} GB`:fileSize(totalBytes);
  return `<div class="rb-library rb-folder-library">
    <div class="toolbar rb-section-toolbar rb-library-toolbar"><div class="rb-library-title">${folder?backButton('Back to Library','library-root'):'<h2>Research Library</h2>'}</div>
      <div class="library-top-actions">${active()?`<button class="btn btn-primary" data-action="upload-library">${icon('upload')} Upload file</button>`:''}</div></div>
    ${!folder?`<section class="card rb-library-storage" aria-label="Research storage">
      <div class="rb-storage-identity"><span class="rb-category-icon mint">${icon('database')}</span><div><strong>Storage</strong><small>${Number(state.libraryTotals?.files??state.files.length)} ${Number(state.libraryTotals?.files??state.files.length)===1?'file':'files'}</small></div></div>
      <div class="rb-storage-capacity"><div><strong>${storageLabel} <span>/ 1 GB</span></strong><span>${usedPercent>0&&usedPercent<0.1?'&lt;0.1':usedPercent.toFixed(1)}% used</span></div><div class="rb-storage-bar" role="progressbar" aria-label="Storage used" aria-valuenow="${Math.round(usedPercent)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${usedPercent}%"></span></div></div>
    </section>
    <div class="rb-library-section-top"><h3>Folders</h3></div>
    <div class="rb-category-grid rb-folder-grid">${resourceGroups.map(c=>{
      const files=state.files.filter(f=>matchesResourceGroup(f,c.key));
      const size=files.reduce((t,f)=>t+Number(f.file_size||0),0);
      return `<button type="button" class="rb-category-tile rb-folder-tile" data-action="library-filter" data-category="${c.key}" aria-label="Open ${e(c.name)} folder">
        <span class="rb-category-icon ${c.tone}">${icon(c.glyph)}</span><span class="rb-folder-copy"><span class="rb-category-name">${e(c.name)}</span><span class="rb-category-count">${files.length} ${files.length===1?'file':'files'} · ${fileSize(size)}</span></span>${icon('chevron')}</button>`;
    }).join('')}</div>`:`<section class="card rb-resource-list" aria-label="${e(folder.name)} files">
      <div class="rb-resource-toolbar"><div class="rb-resource-heading rb-folder-heading"><span class="rb-category-icon ${folder.tone}">${icon(folder.glyph)}</span><div><h3>${e(folder.name)}</h3><small>${docs.length} ${docs.length===1?'file':'files'}</small></div></div><div class="rb-library-search">${icon('search')}<input id="librarySearch" type="search" placeholder="Search this folder" value="${e(state.libraryQuery)}" aria-label="Search this folder" maxlength="120"></div></div>
      <div id="librarySections">
        <div class="rb-file-table"><div class="rb-file-row rb-file-header"><span>Name</span><span>Category</span><span>Size</span><span>Uploaded</span><span class="rb-align-end">Actions</span></div>
        ${docs.length?docs.map(f=>{const file=fileGlyph(f);return `<div class="rb-file-row rb-file-entry"><div class="rb-file-identity"><span class="rb-file-icon ${file.tone}">${icon(file.glyph)}</span><span class="rb-file-info"><strong title="${e(f.original_name)}">${e(f.original_name)}</strong><small>${e(f.uploaded_by_name||'Research member')} · ${file.type}</small></span></div><span>${statusBadge(f.file_category)}</span><span class="rb-file-size">${fileSize(f.file_size)}</span><span class="rb-file-date">${formatDate(f.uploaded_at)}</span><div class="rb-file-actions"><button type="button" class="rb-icon-action" data-action="download-file" data-id="${f.file_id}" title="Download ${e(f.original_name)}" aria-label="Download ${e(f.original_name)}">${icon('download')}</button>${canEditResource(f.uploaded_by)?`<details class="rb-context-menu"><summary title="File options" aria-label="File options for ${e(f.original_name)}">${icon('dots')}</summary><div class="rb-context-popup"><button data-action="download-file" data-id="${f.file_id}">${icon('download')} Download</button><button class="danger" data-action="delete-file" data-id="${f.file_id}">${icon('trash')} Delete</button></div></details>`:''}</div></div>`;}).join(''):`<div class="rb-resource-empty">${icon('folder')}<strong>No files found</strong><span>${query?'Try a different search.':'Upload a file to this folder.'}</span></div>`}</div>
      </div>
    </section>`}
  </div>`;
}

async function uploadResearchFile(file, category) {
  if (!(file instanceof File) || !file.size || file.size>20*1024*1024 || !allowedFileExt.test(file.name)) throw new Error('Choose a supported file of up to 20 MB.');
  const response=await fetch('/api'+libraryUrl('/files'),{
    method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name),'X-File-Category':category},
    body:file
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||`Upload failed (${response.status}).`);
  return data;
}
function uploadFileModal(){
  const selected=state.libraryCategory||'literature';
  openForm('Upload research file',`<div class="form-group"><label>File</label><input name="file" type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.zip,.jpg,.jpeg,.png,.webp" required /></div>
  <div class="form-group"><label>Category</label><select name="category">${resourceGroups.map(c=>`<option value="${c.key}" ${c.key===selected?'selected':''}>${e(c.name)}</option>`).join('')}</select></div>
  <p class="library-hint">Maximum 20 MB per file. Project storage limit: 1 GB.</p>`,
  async form=>{const category=form.get('category');await uploadResearchFile(form.get('file'),category);state.libraryCategory=category;state.libraryQuery='';},'Upload file');
}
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
function createProjectModal(project=null){
  openForm(project?'Edit research':'Create research',`
    <div class="form-group"><label>Research title</label><input name="title" value="${e(project?.title||'')}" maxlength="180" required minlength="3" autofocus /></div>
    <div class="form-group"><label>Research area</label><input name="research_area" value="${e(project?.research_area||'')}" maxlength="100" placeholder="e.g. Machine Learning" /></div>
    <div class="form-group"><label>Research summary</label><textarea name="summary" maxlength="5000" rows="3">${e(project?.summary||'')}</textarea></div>`,
    async data=>{
      const body=Object.fromEntries(data);
      if(project) await api(projectUrl(''),{method:'PATCH',body});
      else {const response=await api('/projects',{method:'POST',body});state.view='project';state.projectId=String(response.project_id);state.tab='overview';}
    },project?'Save changes':'Create research');
}
function inviteModal(){openForm('Add researcher',`<div class="form-group"><label>Registered email</label><input name="email" type="email" required placeholder="researcher@example.edu"></div><div class="form-group"><label>Project role</label><select name="role"><option value="member">Research Member</option>${isOwner()?'<option value="supervisor">Research Supervisor</option><option value="lead">Project Lead</option>':''}</select></div><div class="notice">The registered researcher will join immediately.</div>`,data=>api('/team/'+state.projectId+'/direct',{method:'POST',body:Object.fromEntries(data)}),'Add member');}
function teamCredentials(join=false){openForm(join?'Join a research team':'Team access',`<div class="form-group"><label>Team ID</label><input name="team_code" inputmode="numeric" pattern="[0-9]{4,16}" maxlength="16" required value="${join?'':e(state.teamAccess?.team_code||'')}"></div><div class="form-group"><label>${join?'Password':'New team password'}</label><input name="password" type="password" minlength="6" maxlength="128" required autocomplete="${join?'off':'new-password'}"></div><div class="notice">${join?'Your request must be approved before you join.':'Use at least 6 characters, including a letter, digit and special character. The existing password is never displayed.'}</div>`,data=>api(join?'/team/join':'/team/'+state.projectId+'/access',{method:join?'POST':'PUT',body:Object.fromEntries(data)}),join?'Request to join':'Save access');}
function taskForm(task=null){
  const assigned=new Set((task?.assignees||[]).map(a=>String(a.user_id)));
  const checks=state.members.map(m=>`<label class="checkbox-line"><input type="checkbox" name="assignees" value="${m.user_id}" ${assigned.has(String(m.user_id))?'checked':''}/>${e(m.full_name)}</label>`).join('');
  const dateValue=calendarDate(task?.due_date);
  const suggestions=[...new Set(['Planning','Literature & Background','Data & Materials','Methodology','Analysis','Validation','Writing & Documentation','Review & Revision','Administration','Other',...state.tasks.map(t=>t.category).filter(Boolean)])];
  openForm(task?'Edit task':'New task',`
    <div class="form-group"><label>Task title</label><input name="title" value="${e(task?.title||'')}" maxlength="180" required minlength="3"/></div>
    <div class="form-row"><div class="form-group"><label>Priority</label><select name="priority">${['low','normal','high'].map(v=>`<option value="${v}" ${(task?.priority||'normal')===v?'selected':''}>${v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select></div>
    <div class="form-group"><label>Deadline</label><input name="due_date" type="date" value="${e(dateValue)}"/></div></div>
    <div class="form-group"><label>Category (optional)</label><input name="category" list="taskCategorySuggestions" maxlength="80" value="${e(task?.category||'')}" placeholder="Choose or type a category"><datalist id="taskCategorySuggestions">${suggestions.map(c=>`<option value="${e(c)}"></option>`).join('')}</datalist></div>
    <div class="form-group"><label>Details</label><textarea name="details" rows="3">${e(task?.details||'')}</textarea></div>
    <div class="form-group"><label>Assign to</label><div class="checkbox-grid">${checks}</div></div>`,
    async data=>{
      const body={title:data.get('title'),priority:data.get('priority'),due_date:data.get('due_date'),category:data.get('category'),details:data.get('details'),assignees:data.getAll('assignees')};
      await api(task?tasksUrl('/'+task.task_id):tasksUrl(''),{method:task?'PATCH':'POST',body});
    },task?'Save changes':'Assign task');
}
async function taskDetails(taskId){
  const task=state.tasks.find(x=>String(x.task_id)===String(taskId));
  if(!task) return notify('Task not found.',true);
  const response=await api(tasksUrl(`/${taskId}/submissions`));
  const assigned=task.assignees.find(a=>String(a.user_id)===String(state.user.user_id));
  const canSubmit=active()&&assigned&&['todo','in_progress'].includes(assigned.assignee_status);
  const submissions=response.submissions.map(s=>`<div class="card panel" style="margin:10px 0"><div class="detail-meta"><strong>${e(s.submitted_by_name)}</strong> ${statusBadge(s.submission_status)} ${formatDate(s.created_at)}</div>
  <p style="white-space:pre-wrap;margin:10px 0">${e(s.submission_text)}</p>${s.feedback?`<div class="notice">Feedback: ${e(s.feedback)}</div>`:''}
  ${canManage()&&active()&&s.submission_status==='pending'&&(String(s.submitted_by)!==String(state.user.user_id)||!state.members.some(m=>String(m.user_id)!==String(state.user.user_id)&&['owner','lead','supervisor'].includes(m.project_role)))?`<div class="table-actions">${btn('Approve','review-task',`data-task-id="${taskId}" data-submission-id="${s.submission_id}" data-decision="approve"`,'btn-primary btn-small')}${btn('Request changes','review-task',`data-task-id="${taskId}" data-submission-id="${s.submission_id}" data-decision="revise"`,'btn-outline btn-small')}</div>`:''}</div>`).join('');
  dialog.innerHTML=`<div class="dialog-header"><h2>${e(task.title)}</h2><button class="close" data-action="close-dialog">×</button></div><div class="dialog-content">
    <div class="detail-meta">${statusBadge(task.task_status)} ${statusBadge(task.priority)} ${task.category?statusBadge(task.category):''} Due ${formatDate(task.due_date)}</div>
    <p style="white-space:pre-wrap;margin:14px 0">${e(task.details||'No description')}</p>
    <div class="chip-list">${task.assignees.map(a=>`<span class="chip">${e(a.full_name)} · ${e(a.assignee_status)}</span>`).join('')}</div>
    <div class="section-heading"><h2>Submissions</h2></div>${submissions || '<p class="muted">No submissions yet.</p>'}
    ${canSubmit?`<form id="submissionForm"><div class="form-group"><label>Submit your work</label><textarea name="submission_text" rows="3" minlength="3" required placeholder="Summary, document link or completed work…"></textarea></div><button class="btn btn-primary btn-block" type="submit">Submit for review</button></form>`:''}
    ${canManage()&&active()?`<div class="dialog-actions" style="padding:18px 0 0"><button class="btn btn-outline btn-small" data-action="task-edit" data-id="${taskId}">Edit task</button><button class="btn btn-danger btn-small" data-action="task-delete" data-id="${taskId}">Delete task</button></div>`:''}
    </div><div class="dialog-actions"><button class="btn btn-outline" data-action="close-dialog">Close</button></div>`;
  dialog.showModal();
  const form=dialog.querySelector('#submissionForm');
  if(form)form.addEventListener('submit',async ev=>{
    ev.preventDefault();
    const submit=form.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;
    try{await api(tasksUrl(`/${taskId}/submissions`),{method:'POST',body:{submission_text:new FormData(form).get('submission_text')}});dialog.close();await refresh();notify('Work submitted for review.');}
    catch(error){notify(error.message,true);}
    finally{submit.disabled=false;}
  });
}
function reviewForm(taskId,submissionId,decision){
  dialog.close();
  openForm(decision==='approve'?'Approve submission':'Request changes',
    `<div class="form-group"><label>Feedback</label><textarea name="feedback" rows="4" placeholder="Review notes…"></textarea></div>`,
    async form=>api(tasksUrl(`/${taskId}/submissions/${submissionId}/review`),{method:'POST',body:{decision,feedback:form.get('feedback')}}),
    decision==='approve'?'Approve':'Send feedback');
}
function roleForm(userId){
  const member=state.members.find(m=>String(m.user_id)===String(userId));
  if(!member)return;
  openForm('Change team role',`<p class="muted">${e(member.full_name)}</p><div class="form-group"><label>Role</label><select name="role">
    ${['member','lead','supervisor'].map(role=>`<option value="${role}" ${member.project_role===role?'selected':''}>${role==='member'?'Research Member':role==='lead'?'Project Lead':'Research Supervisor'}</option>`).join('')}</select></div>`,
    async form=>api(projectUrl(`/members/${userId}`),{method:'PATCH',body:{role:form.get('role')}}));
}
function transferForm(){
  const candidates=state.members.filter(m=>String(m.user_id)!==String(state.project.owner_id));
  if(!candidates.length)return notify('Invite another member before transferring ownership.',true);
  openForm('Transfer ownership',`<div class="notice danger-note">You will lose owner permissions.</div><div class="form-group"><label>New owner</label><select name="user_id">${candidates.map(m=>`<option value="${m.user_id}">${e(m.full_name)}</option>`).join('')}</select></div>`,
    async form=>api(projectUrl('/transfer-owner'),{method:'POST',body:{user_id:form.get('user_id')}}),'Transfer ownership');
}
async function handleAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='choose-mention'){chooseMention(idValue);return;}
  if(action==='nav-invites'){await loadGlobal();state.myRequests=(await api('/team/mine')).requests;state.view='invites';render();return;}
  if(action==='join-team'){teamCredentials(true);return;}
  if(action==='team-access'){teamCredentials();return;}
  if(action==='disable-team-access'){confirmAction('Disable team access','New requests using the Team ID will be blocked.',()=>api('/team/'+state.projectId+'/access',{method:'DELETE'}));return;}
  if(action==='join-approve'||action==='join-decline'){await api('/team/'+state.projectId+'/requests/'+idValue,{method:'POST',body:{decision:action==='join-approve'?'approved':'declined'}});await refresh();notify('Request updated.');return;}
  if(action==='member-profile'){const {profile,items}=await api('/profile/team/'+state.projectId+'/'+idValue);dialog.innerHTML=`<div class="dialog-header"><h2>Researcher profile</h2></div><div class="dialog-content rb35-member-profile">${profileDisplay(profile,items)}</div><div class="dialog-actions">${btn('Close','close-dialog')}</div>`;dialog.showModal();return;}
  if(action==='edit-profile'){state.editingProfile=true;render();return;}
  if(action==='profile-back'){state.editingProfile=false;render();return;}
  if(action==='portfolio-add'){portfolioForm(null,target.dataset.type);return;}
  if(action==='portfolio-edit'){portfolioForm(state.profileItems.find(i=>String(i.item_id)===String(idValue)));return;}
  if(action==='portfolio-delete'){confirmAction('Delete portfolio entry','Remove this entry from your profile?',()=>api('/profile/items/'+idValue,{method:'DELETE'}),true);return;}

  if(action==='close-dialog'){dialog.close();return;}
  if(action==='toggle-menu'){const opened=document.querySelector('#sidebar').classList.toggle('open');document.querySelector('#mobileOverlay').hidden=!opened;return;}
  if(action==='logout'){await api('/auth/logout',{method:'POST'});location.replace('/');return;}
  if(action==='show-notifications'){
    if(!noticePopover.hidden){closeNotifications(true);return;}
    noticePopover.hidden=false;noticeTrigger.setAttribute('aria-expanded','true');
    noticeTrigger.classList.add('is-open');
    noticePanel.error='';noticePanel.loading=true;renderNotificationPopover();
    try{await fetchNotificationList(false);}catch(error){noticePanel.error=error.message;}finally{noticePanel.loading=false;renderNotificationPopover();if(state.view==='notifications')render();}
    return;
  }
  if(action==='close-notifications'){closeNotifications(true);return;}
  if(action==='retry-notifications'){await reloadNotifications();return;}
  if(action==='notification-history'){
    closeNotifications();state.view='notifications';noticePanel.loading=true;noticePanel.error='';render();
    try{await fetchNotificationList(false);}catch(error){noticePanel.error=error.message;}finally{noticePanel.loading=false;if(state.view==='notifications')render();}return;
  }
  if(action==='more-notifications'){
    if(noticePanel.loading)return;
    noticePanel.loading=true;noticePanel.error='';render();
    try{await fetchNotificationList(true);}catch(error){noticePanel.error=error.message;}finally{noticePanel.loading=false;if(state.view==='notifications')render();}return;
  }
  if(action==='mark-all-notifications'){
    if(noticePanel.busy)return;
    noticePanel.busy=true;renderNotificationPopover();if(state.view==='notifications')render();
    try{await api('/dashboard/notifications/read-all',{method:'PATCH'});await fetchNotificationList(false);}
    catch(error){notify(error.message,true);}
    finally{noticePanel.busy=false;renderNotificationPopover();if(state.view==='notifications')render();}
    return;
  }
  if(action==='open-notification'){
    const projectId=target.dataset.projectId;
    const notice=noticePanel.rows.find(n=>String(n.notification_id)===String(idValue));
    const message=notice?.notification_text||'';
    const tab=message==='You were mentioned in a team discussion.'?'discussion':/join request/i.test(message)?'team':/meeting/i.test(message)?'meetings':/task|submission/i.test(message)?'tasks':'overview';
    await api(`/dashboard/notifications/${idValue}/read`,{method:'PATCH'});
    closeNotifications();await loadGlobal();
    if(/^Your team join request was /i.test(message)){state.myRequests=(await api('/team/mine')).requests;state.view='invites';render();return;}
    if (projectId && state.projects.some(p=>String(p.project_id)===String(projectId))) {
      await openProject(projectId,tab);
    } else if(/invitation|join request/i.test(message)){state.view='invites';state.myRequests=(await api('/team/mine')).requests;render();}
    else {state.view='notifications';await reloadNotifications();}
    return;
  }
  if(action==='nav-profile'){try{await openProfile();}catch(err){render();throw err;}return;}
  if(action==='choose-avatar'){document.querySelector('#profilePhotoInput')?.click();return;}
  if(action==='remove-avatar'){await api('/profile/avatar',{method:'DELETE'});state.avatarVersion++;state.profile.has_avatar=false;state.user.has_avatar=false;updateUserChrome();updateProfileEditor();notify('Profile photo removed.');return;}
  if(action.startsWith('nav-')){await loadGlobal();state.view=action.slice(4);render();return;}
  if(action==='new-project'){createProjectModal();return;}
  if(action==='open-project'){await openProject(idValue);return;}
  if(action==='retry-planning'){await loadProject();render();if(state.planningError)notify(state.planningError,true);else notify('Meetings loaded.');return;}
  if(action==='task-from-global'){if(await openProject(target.dataset.projectId,'tasks'))await taskDetails(idValue);return;}
  if(action==='project-tab'){if(state.tab!==target.dataset.tab){mentionSelections.clear();chatEpoch++;}if(target.dataset.tab==='library'&&state.tab!=='library'){state.libraryCategory=null;state.libraryQuery='';}state.tab=target.dataset.tab;render();return;}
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
  if(action==='library-filter'){state.libraryCategory=target.dataset.category;state.libraryQuery='';render();return;}
  if(action==='library-root'){state.libraryCategory=null;state.libraryQuery='';render();return;}
  if(action==='upload-library'){uploadFileModal();return;}
  if(action==='download-file'){window.location.assign('/api'+libraryUrl(`/files/${idValue}/download`));return;}
  if(action==='delete-file'){
    const file=state.files.find(f=>String(f.file_id)===String(idValue));
    confirmAction('Delete file',`Permanently delete ${file?.original_name||'this file'}?`,
      ()=>api(libraryUrl(`/files/${idValue}`),{method:'DELETE',body:{}}),true);
    return;
  }
  if(action==='edit-project'){createProjectModal(state.project);return;}
  if(action==='project-status'){
    const next=active()?'archived':'active';
    confirmAction(next==='archived'?'Archive research':'Restore research',
      next==='archived'?'Team members will be unable to make changes until restored.':'The workspace will become editable again.',
      ()=>api(projectUrl('/status'),{method:'PATCH',body:{status:next}}));return;
  }
  if(action==='delete-project'){
    confirmAction('Delete research','This permanently removes project tasks, messages and other records. Uploaded files must be deleted first (restore archived research before removing files). This cannot be undone.',
      async()=>{await api(projectUrl(''),{method:'DELETE',body:{confirm_title:state.project.title}});state.view='projects';state.projectId=null;state.project=null;},true,state.project.title);return;
  }
  if(action==='transfer-owner'){transferForm();return;}
  if(action==='invite-member'){inviteModal();return;}
  if(action==='change-role'){roleForm(idValue);return;}
  if(action==='remove-member'){
    const member=state.members.find(m=>String(m.user_id)===String(idValue));
    confirmAction('Remove member',`Remove ${member?.full_name||'this person'} from the active team? Their previous contributions remain in the research history.`,
      ()=>api(projectUrl(`/members/${idValue}`),{method:'DELETE',body:{}}));return;
  }
  if(action==='invite-accept'||action==='invite-decline'){
    await api(`/invitations/${idValue}/respond`,{method:'POST',body:{decision:action==='invite-accept'?'accept':'decline'}});
    await refresh();notify('Invitation updated.');return;
  }
  if(action==='new-task'){taskForm();return;}
  if(action==='task-view'){await taskDetails(idValue);return;}
  if(action==='task-edit'){
    const task=state.tasks.find(t=>String(t.task_id)===String(idValue));dialog.close();taskForm(task);return;
  }
  if(action==='task-delete'){
    dialog.close();confirmAction('Delete task','This permanently deletes the task and all related submissions.',
      ()=>api(tasksUrl(`/${idValue}`),{method:'DELETE',body:{}}),true);return;
  }
  if(action==='review-task'){reviewForm(target.dataset.taskId,target.dataset.submissionId,target.dataset.decision);return;}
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
document.addEventListener('click',event=>{
  if(!event.target.closest('#notificationAnchor'))closeNotifications();
  const target=event.target.closest('[data-action]'); if(!target)return;
  target.closest('details')?.removeAttribute('open');
  event.preventDefault(); handleAction(target).catch(error=>notify(error.message,true));
});
document.addEventListener('submit',async event=>{
  if(event.target.id==='profileInfoForm'){
    event.preventDefault();
    const form=event.target, button=form.querySelector('[type="submit"]');button.disabled=true;
    try {
      const values=Object.fromEntries(new FormData(form));
      if(values.email.trim().toLowerCase()===state.profile.email.toLowerCase())delete values.current_password;
      const {profile}=await api('/profile',{method:'PATCH',body:values});
      state.profile=profile;state.user={...state.user,full_name:profile.full_name,email:profile.email,has_avatar:profile.has_avatar};
      updateUserChrome();updateProfileEditor();
      const panel=document.querySelector('#profileEmailCheck');if(panel){panel.hidden=true;const input=panel.querySelector('input');input.required=false;input.value='';}
      const status=document.querySelector('#profileSaveStatus');if(status)status.textContent='Changes saved';notify('Profile updated.');
    }catch(error){notify(error.message,true);}finally{button.disabled=false;}
  }
  if(event.target.id==='profilePasswordForm'){
    event.preventDefault();
    const form=event.target, button=form.querySelector('[type="submit"]');
    const values=Object.fromEntries(new FormData(form));
    if(values.new_password!==values.confirm_password){notify('New passwords do not match.',true);return;}
    button.disabled=true;
    try {await api('/profile/password',{method:'POST',body:values});form.reset();notify('Password updated. Other sessions have been signed out.');}
    catch(error){notify(error.message,true);}finally{button.disabled=false;}
  }
});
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
document.addEventListener('change',async event=>{
  if(event.target.id==='profileEmail'){
    const panel=document.querySelector('#profileEmailCheck');
    if(panel){const changed=event.target.value.trim().toLowerCase()!==state.profile.email.toLowerCase();panel.hidden=!changed;panel.querySelector('input').required=changed;}
  }
  if(event.target.id==='profilePhotoInput'){
    const input=event.target,file=input.files?.[0];if(!file)return;
    input.disabled=true;
    try {const image_data=await resizeAvatar(file);await api('/profile/avatar',{method:'POST',body:{image_data}});
      state.avatarVersion++;state.profile.has_avatar=true;state.user.has_avatar=true;updateUserChrome();updateProfileEditor();notify('Profile photo updated.');}
    catch(error){notify(error.message,true);}finally{input.disabled=false;input.value='';}
  }
});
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
// Dashboard filter and keyboard-accessible notification navigation.
document.addEventListener('change', event => {
  if(event.target.id==='myTaskFilter'){state.taskFilter=event.target.value;render();return;}
  if(event.target.id==='taskCategoryFilter'){state.taskCategory=event.target.value;render();return;}
  if (event.target.id==='homeProjectFilter') {
    state.homeFilter=event.target.value;
    render();
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!noticePopover.hidden){closeNotifications(true);}
  if(event.key==='Escape') document.querySelector('#searchResults').hidden=true;
});
const searchInput=document.querySelector('#globalSearch');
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
searchInput.addEventListener('focus',()=>{if(searchInput.value.trim())searchInput.dispatchEvent(new Event('input'));});
document.addEventListener('click',event=>{
  if(!event.target.closest('.global-search')) document.querySelector('#searchResults').hidden=true;
  if(event.target.closest('.search-results [data-action]')) { searchInput.value='';document.querySelector('#searchResults').hidden=true; }
});
async function bootstrap(){
  try {
    const {user}=await api('/auth/me');state.user=user;
    updateUserChrome();
    await refresh();
  }catch(error){main.innerHTML=empty('Connection problem',error.message,btn('Retry','nav-home','','btn-primary'));}
}
bootstrap();

// Keep project discussion current without replacing a researcher's draft message.
// This is lightweight polling, not WebSocket-based instant messaging.
let chatPollBusy=false;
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
document.addEventListener('keydown',event=>{
  if(event.target.id!=='chatInput'||event.isComposing)return;
  const panel=document.querySelector('#mentionOptions');if(!panel.hidden){
    if(event.key==='Escape'){panel.hidden=true;event.preventDefault();return;}
    if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();mentionIndex+=event.key==='ArrowDown'?1:-1;showMentionOptions(event.target,false);return;}
    if(event.key==='Enter'&&!event.shiftKey){const choice=panel.querySelector('.selected');if(choice){event.preventDefault();chooseMention(choice.dataset.id);return;}}
  }
  if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();event.target.form.requestSubmit();}
});
document.addEventListener('click',event=>{if(!event.target.closest('.rb45-compose-field')){const p=document.querySelector('#mentionOptions');if(p)p.hidden=true;}});
document.addEventListener('error',event=>{if(event.target.matches?.('.rb45-discussion .rb-chat-avatar img,.rb45-discussion .rb-mini-avatar img'))event.target.hidden=true;},true);

document.addEventListener('click',event=>{for(const menu of document.querySelectorAll('details[open]'))if(!menu.contains(event.target))menu.removeAttribute('open');});
document.addEventListener('keydown',event=>{if(event.key==='Escape')document.querySelectorAll('details[open]').forEach(m=>m.removeAttribute('open'));});

// Keep the non-editable mention mirror aligned during scroll, resize and IME input.
document.addEventListener('scroll',event=>{if(event.target.id==='chatInput'){const mirror=document.querySelector('#chatHighlight');if(mirror){mirror.scrollTop=event.target.scrollTop;mirror.scrollLeft=event.target.scrollLeft;}}},true);
window.addEventListener('resize',()=>syncChatComposer(document.querySelector('#chatInput')));
document.addEventListener('compositionend',event=>{if(event.target.id==='chatInput'){syncChatComposer(event.target);showMentionOptions(event.target);}});
