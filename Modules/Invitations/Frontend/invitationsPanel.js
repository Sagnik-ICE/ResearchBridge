// ResearchBridge — invitationsPanel.
// Feature view, interactions, or shared workspace helpers.
import { btn, empty, icon, notify, openForm, pageHeader, statusBadge } from '/shared/ui.js';
import { dialog, isOwner, state } from '/shared/workspaceState.js';
import { api, e, formatDate } from '/js/api.js';
import { updateNotificationBadge } from '/feature/Notifications/notificationsPanel.js';
import { loadGlobal, refresh, render } from '/shared/workspace.js';

const invitationRevision = { value: 0 };

function renderInvites(){
 return `${pageHeader('Invitations',btn('Join a team','join-team','','btn-primary'))}<div class="rb35-two"><section class="card rb35-list"><div class="rb35-list-head"><h2>Invitations</h2><span class="tag">${state.invitations.length} pending</span></div>${state.invitations.map(i=>`<div class="rb35-entry"><div class="rb-category-icon mint">${icon('users')}</div><div class="rb35-grow"><strong>${e(i.project_title)}</strong><small>${e(i.invited_by)} · ${e(i.invited_role)}</small></div><div class="rb35-actions">${btn('Accept','invite-accept',`data-id="${i.invitation_id}"`,'btn-primary btn-small')}${btn('Decline','invite-decline',`data-id="${i.invitation_id}"`,'btn-outline btn-small')}</div></div>`).join('')||empty('No pending invitations','')}</section><section class="card rb35-list"><div class="rb35-list-head"><h2>Join requests</h2></div>${state.myRequests.map(r=>`<div class="rb35-entry"><div class="rb35-grow"><strong>${e(r.title)}</strong><small>${formatDate(r.requested_at)}</small></div>${statusBadge(r.request_status)}</div>`).join('')||empty('No join requests','')}</section></div>`;
}

function inviteModal(){openForm('Invite researcher',`<div class="form-group"><label>Registered email</label><input name="email" type="email" required placeholder="researcher@example.edu"></div><div class="form-group"><label>Project role</label><select name="role"><option value="member">Research Member</option>${isOwner()?'<option value="supervisor">Research Supervisor</option><option value="lead">Project Lead</option>':''}</select></div><div class="notice">The researcher must accept the invitation before joining.</div>`,data=>api('/team/'+state.projectId+'/invitations',{method:'POST',body:Object.fromEntries(data)}),'Send invitation');}

let invitePollBusy=false;

async function pollInvitations(){
  if(invitePollBusy||!state.user||document.hidden)return;
  invitePollBusy=true;
  const revision=invitationRevision.value;
  try{
    const [incoming,dashboard]=await Promise.all([api('/invitations'),api('/dashboard')]);
    if(revision!==invitationRevision.value)return;
    const changed=JSON.stringify(state.invitations)!==JSON.stringify(incoming.invitations);
    state.invitations=incoming.invitations;
    state.dashboard.unread_count=dashboard.unread_count;state.dashboard.unread_by_project=dashboard.unread_by_project;
    const count=document.querySelector('#inviteCount');count.textContent=state.invitations.length;count.hidden=!state.invitations.length;
    updateNotificationBadge();
    if(changed&&state.view==='invites'&&!dialog.open)render();
  }catch{/* A temporary connection failure must not discard the current form. */}
  finally{invitePollBusy=false;}
}

function registerInvitationPolling(){
  setInterval(pollInvitations,12000);
}

function registerInvitationVisibility(){
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollInvitations();});
}

async function handleInviteAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='nav-invites'){await loadGlobal();state.myRequests=(await api('/team/mine')).requests;state.view='invites';render();return;}
  if(action==='invite-member'){inviteModal();return;}
  if(action==='invite-accept'||action==='invite-decline'){
    await api(`/invitations/${idValue}/respond`,{method:'POST',body:{decision:action==='invite-accept'?'accept':'decline'}});
    await refresh();notify('Invitation updated.');return;
  }
}

export { invitationRevision, renderInvites, inviteModal, invitePollBusy, pollInvitations, registerInvitationPolling, registerInvitationVisibility, handleInviteAction };
