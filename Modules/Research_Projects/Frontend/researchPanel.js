// ResearchBridge — researchPanel.
// Feature view, interactions, or shared workspace helpers.
import { byProject, percentDone } from '/feature/Dashboard/overviewPanel.js';
import { backButton, btn, confirmAction, empty, icon, openForm, pageHeader, roleBadge, statusBadge } from '/shared/ui.js';
import { api, e } from '/js/api.js';
import { active, isOwner, projectUrl, state } from '/shared/workspaceState.js';
import { renderProjectOverview } from '/feature/Progress_Tracking/projectOverview.js';
import { renderProjectTasks } from '/feature/Task_Management/tasksPanel.js';
import { renderLibrary } from '/feature/Research_Library/libraryPanel.js';
import { renderProjectTeam } from '/feature/Team_Management/teamPanel.js';
import { renderMeetingPage } from '/feature/Meetings/meetingsPanel.js';
import { renderDiscussion, resetDiscussion } from '/feature/Discussion/discussionPanel.js';
import { openProject, render } from '/shared/workspace.js';
import { renderAiPanel } from '/feature/AI_Assistant/aiPanel.js';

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

function renderProjects(){
  return `${pageHeader('My Research',btn('New Research','new-project','','btn-primary'))}
    ${state.projects.length?`<section class="card rb-research-list" aria-label="Research projects"><div class="rb-research-list-head"><span>Research</span><span>Role</span><span>Status</span><span>Team &amp; tasks</span><span>Task completion</span><span></span></div>${state.projects.map(projectCard).join('')}</section>`:
      empty('No research yet','Join a research team or create your first project.')}`;
}

function renderWorkspace(){
  const p=state.project;
  const tabs=[['overview','Overview'],['tasks','Tasks'],['library','Library'],['discussion','Discussion'],['meetings','Meetings'],['team','Team'],['ai','AI Chat']];
  const settings=isOwner()||p.project_role==='lead';
  let more='';
  if(settings)more=`<details class="actions-menu rb35-manage"><summary class="btn btn-outline">${icon('edit')} Manage research ${icon('chevron')}</summary><div class="menu-pop">
    ${isOwner()||p.project_role==='lead'?`<button data-action="edit-project">${icon('edit')} Edit details</button>`:''}
    ${isOwner()?`<button data-action="project-status">${icon('archive')} ${active()?'Archive':'Restore'}</button><button data-action="transfer-owner">${icon('users')} Transfer ownership</button><button class="danger" data-action="delete-project">${icon('trash')} Delete research</button>`:''}
    </div></details>`;
  return `<div class="project-hero"><div class="project-hero-top"><div>${backButton('Back to My Research','nav-projects')}<h1>${e(p.title)}</h1><p>${e(p.research_area||'Research')} · ${e(state.members.length)} members · ${roleBadge(p.project_role)} ${statusBadge(p.project_status)}</p></div>${more}</div></div>
    <div class="tabs" role="tablist">${tabs.map(([key,title])=>`<button class="tab ${state.tab===key?'selected':''}" data-action="project-tab" data-tab="${key}">${title}</button>`).join('')}</div>
    ${state.tab==='overview'?renderProjectOverview():state.tab==='tasks'?renderProjectTasks():state.tab==='library'?renderLibrary():state.tab==='team'?renderProjectTeam():state.tab==='meetings'?renderMeetingPage():state.tab==='ai'?renderAiPanel():renderDiscussion()}`;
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

async function handleProjectsAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='new-project'){createProjectModal();return;}
  if(action==='open-project'){await openProject(idValue);return;}
  if(action==='project-tab'){if(state.tab!==target.dataset.tab){resetDiscussion();}if(target.dataset.tab==='library'&&state.tab!=='library'){state.libraryCategory=null;state.libraryQuery='';}state.tab=target.dataset.tab;render();return;}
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
}

export { projectCard, renderProjects, renderWorkspace, createProjectModal, handleProjectsAction };
