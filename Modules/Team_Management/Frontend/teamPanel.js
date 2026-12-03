// ResearchBridge — teamPanel.
// Feature view, interactions, or shared workspace helpers.
import { active, canManage, isOwner, projectUrl, state } from '/shared/workspaceState.js';
import { btn, confirmAction, icon, initials, notify, openForm, roleBadge } from '/shared/ui.js';
import { api, apiUrl, e, formatDate } from '/js/api.js';
import { refresh } from '/shared/workspace.js';

function renderProjectTeam(){
 const members=state.members, manager=['owner','supervisor'].includes(state.project.project_role);
 return `<div class="toolbar rb-section-toolbar"><h2>Research Team <span class="rb-muted-count">${members.length}</span></h2><div class="rb35-actions">${canManage()&&active()?btn('Invite member','invite-member','','btn-primary'):''}${!isOwner()?btn('Leave team','leave-team','','btn-outline'):''}</div></div>
 ${manager&&state.teamError?`<p class="notice danger-note">${e(state.teamError)}</p>`:''}${manager?`<div class="rb35-two rb35-team-management"><section class="card rb35-list"><div class="rb35-list-head"><h2>${icon('shield')} Team access</h2>${active()?btn(state.teamAccess?'Edit access':'Create access','team-access','','btn-outline btn-small'):''}</div><div class="rb35-access"><div><small>Team ID</small><strong>${e(state.teamAccess?.team_code||'Not configured')}</strong></div>${state.teamAccess&&active()?btn('Disable','disable-team-access','','btn-outline btn-small'):''}</div></section><section class="card rb35-list"><div class="rb35-list-head"><h2>Join requests</h2><span class="tag">${state.joinRequests.length} pending</span></div>${state.joinRequests.map(r=>`<div class="rb35-entry"><div class="rb35-grow"><strong>${e(r.full_name)}</strong><small>${formatDate(r.requested_at)}</small></div>${active()?`<div class="rb35-actions">${btn('Approve','join-approve',`data-id="${r.user_id}"`,'btn-primary btn-small')}${btn('Decline','join-decline',`data-id="${r.user_id}"`,'btn-outline btn-small')}</div>`:''}</div>`).join('')||'<div class="rb35-empty">No pending requests</div>'}</section></div>`:''}
 <div class="card rb35-list"><div class="rb35-list-head"><h2>Members</h2></div>${members.map(m=>`<div class="rb35-entry"><span class="rb-avatar-lg">${m.has_avatar?`<img src="${apiUrl(`/profile/team/${state.projectId}/${m.user_id}/avatar`)}" alt="">`:e(initials(m.full_name))}</span><div class="rb35-grow"><strong>${e(m.full_name)}</strong><small>${e(m.email)}</small></div>${roleBadge(m.project_role)}${btn('View profile','member-profile',`data-id="${m.user_id}"`,'btn-outline btn-small')}${isOwner()&&active()&&String(m.user_id)!==String(state.project.owner_id)?`<details class="rb-context-menu"><summary aria-label="Member actions">${icon('dots')}</summary><div class="rb-context-popup"><button data-action="change-role" data-id="${m.user_id}">${icon('edit')} Change role</button><button class="danger" data-action="remove-member" data-id="${m.user_id}">${icon('trash')} Remove member</button></div></details>`:''}</div>`).join('')}</div>`;
}

function teamCredentials(join=false){openForm(join?'Join a research team':'Team access',`<div class="form-group"><label>Team ID</label><input name="team_code" inputmode="numeric" pattern="[0-9]{4,16}" maxlength="16" required value="${join?'':e(state.teamAccess?.team_code||'')}"></div><div class="form-group"><label>${join?'Password':'New team password'}</label><input name="password" type="password" minlength="6" maxlength="128" required autocomplete="${join?'off':'new-password'}"></div><div class="notice">${join?'Your request must be approved before you join.':'Use at least 6 characters, including a letter, digit and special character. The existing password is never displayed.'}</div>`,data=>api(join?'/team/join':'/team/'+state.projectId+'/access',{method:join?'POST':'PUT',body:Object.fromEntries(data)}),join?'Request to join':'Save access');}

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

async function handleTeamAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='join-team'){teamCredentials(true);return;}
  if(action==='team-access'){teamCredentials();return;}
  if(action==='disable-team-access'){confirmAction('Disable team access','New requests using the Team ID will be blocked.',()=>api('/team/'+state.projectId+'/access',{method:'DELETE'}));return;}
  if(action==='join-approve'||action==='join-decline'){await api('/team/'+state.projectId+'/requests/'+idValue,{method:'POST',body:{decision:action==='join-approve'?'approved':'declined'}});await refresh();notify('Request updated.');return;}
  if(action==='transfer-owner'){transferForm();return;}
  if(action==='leave-team'){
    confirmAction('Leave research team','You will lose access to this research. Your previous contributions will remain. Resolve or reassign any open tasks first.',async()=>{
      await api(projectUrl('/leave'),{method:'POST'});
      state.view='projects';state.projectId=null;state.project=null;state.members=[];state.tasks=[];state.messages=[];state.files=[];
    });return;
  }
  if(action==='change-role'){roleForm(idValue);return;}
  if(action==='remove-member'){
    const member=state.members.find(m=>String(m.user_id)===String(idValue));
    confirmAction('Remove member',`Remove ${member?.full_name||'this person'} from the active team? Their previous contributions remain in the research history.`,
      ()=>api(projectUrl(`/members/${idValue}`),{method:'DELETE',body:{}}));return;
  }
}

export { renderProjectTeam, teamCredentials, roleForm, transferForm, handleTeamAction };
