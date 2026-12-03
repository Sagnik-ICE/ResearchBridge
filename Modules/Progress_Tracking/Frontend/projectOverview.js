// ResearchBridge — projectOverview.
// Feature view, interactions, or shared workspace helpers.
import { state } from '/shared/workspaceState.js';
import { bangladeshNow, icon, initials } from '/shared/ui.js';
import { taskRow } from '/feature/Task_Management/tasksPanel.js';
import { e } from '/js/api.js';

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

export { renderProjectOverview };
