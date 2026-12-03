// ResearchBridge — tasksPanel.
// Feature view, interactions, or shared workspace helpers.
import { active, canManage, dialog, state, tasksUrl } from '/shared/workspaceState.js';
import { btn, calendarDate, confirmAction, empty, icon, notify, openForm, pageHeader, statusBadge } from '/shared/ui.js';
import { api, e, formatDate } from '/js/api.js';
import { openProject, refresh } from '/shared/workspace.js';

function renderMyTasks(){
 const pending=state.mine.filter(t=>t.assignee_status!=='approved'&&!['completed','cancelled'].includes(t.task_status));
 const rows=state.mine.filter(t=>state.taskFilter==='all'||(state.taskFilter==='open'?pending.includes(t):t.assignee_status==='approved'));
 return `${pageHeader('My Tasks')}<div class="rb35-metrics">${[['Assigned',state.mine.length,'task'],['Remaining',pending.length,'clock'],['Approved',state.mine.filter(t=>t.assignee_status==='approved').length,'check']].map(([n,v,i])=>`<div class="card rb35-metric">${icon(i)}<div><small>${n}</small><strong>${v}</strong></div></div>`).join('')}</div>
 <section class="card rb35-list"><div class="rb35-list-head"><h2>Assignments</h2><select id="myTaskFilter" aria-label="Filter assignments">${[['all','All tasks'],['open','Remaining'],['approved','Approved']].map(([v,n])=>`<option value="${v}" ${state.taskFilter===v?'selected':''}>${n}</option>`).join('')}</select></div>${rows.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Task</th><th>Research</th><th>Deadline</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr><td><strong>${e(t.title)}</strong></td><td>${e(t.project_title)}</td><td>${formatDate(t.due_date)}</td><td>${statusBadge(t.task_status==='cancelled'?'cancelled':t.assignee_status)}</td><td>${btn('Open','task-from-global',`data-id="${t.task_id}" data-project-id="${t.project_id}"`,'btn-outline btn-small')}</td></tr>`).join('')}</tbody></table></div>`:empty('No matching tasks','')}</section>`;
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
    <div class="form-group"><label>Assign to</label><div class="checkbox-grid">${checks}</div>${task?.assignees?.some(a=>a.former_account)?'<small class="muted">Former researchers’ historical assignments are retained automatically.</small>':''}</div>`,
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

async function handleTasksAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='task-from-global'){if(await openProject(target.dataset.projectId,'tasks'))await taskDetails(idValue);return;}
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
}

export { renderMyTasks, taskRow, renderProjectTasks, taskForm, taskDetails, reviewForm, handleTasksAction };
