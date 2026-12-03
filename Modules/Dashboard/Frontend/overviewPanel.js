// ResearchBridge — overviewPanel.
// Feature view, interactions, or shared workspace helpers.
import { active, state } from '/shared/workspaceState.js';
import { bangladeshNow, calendarDate, civilDay, eventKey, icon, initials, relativeTime, statusBadge } from '/shared/ui.js';
import { e, formatDate } from '/js/api.js';

const byProject = id => state.dashboard.research.find(x => String(x.project_id) === String(id)) || {total_tasks:0, completed_tasks:0, open_tasks:0};

const percentDone = id => { const p=byProject(id); return Number(p.total_tasks)>0 ? Math.min(100,Math.round(Number(p.completed_tasks)/Number(p.total_tasks)*100)) : 0; };

const filtered = row => state.homeFilter==='all'||String(row.project_id)===state.homeFilter;

const activityLabel = a => {
  const entity=({task:'a task',submission:'a submission',project:'the research',member:'a team member',invitation:'an invitation',message:'a message',milestone:'a milestone',progress:'a progress report',meeting:'a meeting'})[a.entity_type] || 'a record';
  const special=({invite:'sent a research invitation',submit:'submitted work for review',approved:'approved a submission',revision:'requested changes',transfer_owner:'transferred ownership',role_change:'changed a team role',remove:'removed a member',leave:'left the research team',archived:'archived the research',active:'restored the research'})[a.action];
  const verb=({create:'created',update:'updated',delete:'deleted',accept:'accepted',decline:'declined'})[a.action] || 'updated';
  return `${a.actor_name || 'Researcher'} ${special || `${verb} ${entity}`}`;
};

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

export { byProject, percentDone, filtered, activityLabel, renderHome };
