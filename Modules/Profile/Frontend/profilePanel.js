// ResearchBridge — profilePanel.
// Feature view, interactions, or shared workspace helpers.
import { backButton, btn, confirmAction, icon, initials, notify, openForm, pageHeader } from '/shared/ui.js';
import { api, apiUrl, e } from '/js/api.js';
import { dialog, main, state } from '/shared/workspaceState.js';
import { render } from '/shared/workspace.js';
import { resizeAvatar } from '/feature/Profile/avatar.js';

const portfolioLabels={publication:'Publications',project:'Projects',achievement:'Achievements',other:'Other'};

function portfolio(items,editable=false){return Object.entries(portfolioLabels).filter(([key])=>items.some(i=>i.item_type===key)).map(([key,label])=>`<section class="card rb35-list"><div class="rb35-list-head"><h2>${label}</h2>${editable?btn('+ Add','portfolio-add',`data-type="${key}"`,'btn-outline btn-small'):''}</div>${items.filter(i=>i.item_type===key).map(i=>`<div class="rb35-entry rb35-portfolio-entry"><div class="rb35-grow"><strong>${e(i.title)}</strong>${i.description?`<p>${e(i.description)}</p>`:''}${i.visit_url&&/^https?:\/\//i.test(i.visit_url)?`<a class="rb35-visit" href="${e(i.visit_url)}" target="_blank" rel="noopener noreferrer">Visit link ${icon('external')}</a>`:''}</div>${editable?`<div class="rb35-actions">${btn('Edit','portfolio-edit',`data-id="${i.item_id}"`,'btn-outline btn-small')}${btn('Delete','portfolio-delete',`data-id="${i.item_id}"`,'btn-outline btn-small')}</div>`:''}</div>`).join('')||(editable?'<div class="rb35-empty">No entries</div>':'')}</section>`).join('');}

function profileDisplay(p,items,own=false){const photo=own?apiUrl('/profile/avatar?v='+state.avatarVersion):apiUrl(`/profile/team/${state.projectId}/${p.user_id}/avatar`);return `<div class="card rb35-profile-banner"><span class="rb35-large-avatar">${p.has_avatar?`<img src="${photo}" alt="Profile photo">`:e(initials(p.full_name))}</span><div class="rb35-grow"><h1>${e(p.full_name)}</h1><p>${[p.academic_title,p.department,p.institution].filter(Boolean).map(e).join(' · ')}</p>${own?`<small>${e(p.email)}</small>`:''}</div>${own?`<div class="rb35-actions">${btn('Edit profile','edit-profile','','btn-outline')}${btn('+ Add to profile','portfolio-add','','btn-primary')}</div>`:''}</div><div class="rb35-profile-sections"><section class="card rb35-list"><div class="rb35-list-head"><h2>About</h2></div><div class="rb35-bio">${p.bio?e(p.bio):'No biography added.'}${p.research_interests?`<h3>Research interests</h3><p>${e(p.research_interests)}</p>`:''}</div></section>${portfolio(items,own)}</div>`;}

function portfolioForm(item=null,type='publication'){openForm(item?'Edit portfolio entry':'Add portfolio entry',`<div class="form-group"><label>Type</label><select name="item_type">${Object.entries(portfolioLabels).map(([k,v])=>`<option value="${k}" ${(item?.item_type||type)===k?'selected':''}>${v}</option>`).join('')}</select></div><div class="form-group"><label>Title</label><input name="title" maxlength="250" required value="${e(item?.title||'')}"></div><div class="form-group"><label>Description (optional)</label><textarea name="description" maxlength="3000" rows="3">${e(item?.description||'')}</textarea></div><div class="form-group"><label>Visit link (required for publications)</label><input name="visit_url" type="url" maxlength="1000" value="${e(item?.visit_url||'')}"></div>`,data=>api('/profile/items'+(item?'/'+item.item_id:''),{method:item?'PATCH':'POST',body:Object.fromEntries(data)}),item?'Save changes':'Add entry');}

function renderProfile(){
  const p=state.profile;
  if(!p) return `<div class="loading">Loading profile…</div>`;
  if(!state.editingProfile)return `${pageHeader('My Profile')}${profileDisplay(p,state.profileItems,true)}${accountDeletionPanel()}`;
  const field=(key,label,max,extra='')=>`<div class="form-group"><label for="profile-${key}">${label}</label><input id="profile-${key}" name="${key}" value="${e(p[key]||'')}" maxlength="${max}" ${extra}></div>`;
  return `${pageHeader('Edit Profile',backButton('Back to Profile','profile-back'))}
    <section class="card rb36-photo-card"><div class="rb36-photo-identity"><span class="profile-photo-preview" id="profilePhotoPreview">${p.has_avatar?`<img src="${apiUrl('/profile/avatar?v='+state.avatarVersion)}" alt="Your profile photo">`:e(initials(p.full_name))}</span><div class="rb36-identity-text"><h2 id="profileEditorName">${e(p.full_name)}</h2><p id="profileEditorEmail">${e(p.email)}</p></div></div><div class="profile-photo-buttons" id="profilePhotoButtons">${photoActions(p)}</div><input id="profilePhotoInput" type="file" accept="image/jpeg,image/png,image/webp" class="visually-hidden"></section>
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
    <section class="card profile-card rb36-security"><div class="profile-card-heading"><h2>${icon('check')} Password &amp; security</h2></div><form id="profilePasswordForm" class="profile-form profile-security-form"><div class="rb36-password-fields"><div class="form-group"><label for="oldPassword">Current password</label><input id="oldPassword" name="current_password" type="password" autocomplete="current-password" required></div><div class="form-group"><label for="nextPassword">New password</label><input id="nextPassword" name="new_password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></div><div class="form-group"><label for="confirmPassword">Confirm new password</label><input id="confirmPassword" name="confirm_password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></div></div><div class="rb36-form-footer rb36-security-footer"><span class="muted">Minimum 10 characters</span><button class="btn btn-outline" type="submit">Update password</button></div></form></section>${accountDeletionPanel()}`;
}

function accountDeletionPanel(){return `<section class="card profile-card rb36-security"><div class="profile-card-heading"><h2>Delete profile</h2></div><div class="profile-form"><p class="muted">Permanently delete your account and personal profile information. Shared research contributions are retained without your profile details.</p><div class="rb36-form-footer">${btn('Delete profile','delete-profile','','btn-danger')}</div></div></section>`;}

function photoActions(p){return `<button type="button" data-action="choose-avatar" class="btn btn-outline">${icon('camera')} ${p.has_avatar?'Change photo':'Upload photo'}</button>${p.has_avatar?'<button type="button" data-action="remove-avatar" class="btn btn-ghost">Remove</button>':''}`;}

function updateProfileEditor(){
  const p=state.profile;if(!p||state.view!=='profile'||!state.editingProfile)return;
  const photo=document.querySelector('#profilePhotoPreview'),buttons=document.querySelector('#profilePhotoButtons');
  if(photo)photo.innerHTML=p.has_avatar?`<img src="${apiUrl('/profile/avatar?v='+state.avatarVersion)}" alt="Your profile photo">`:e(initials(p.full_name));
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
    if(user.has_avatar){node.innerHTML=`<img src="${apiUrl('/profile/avatar?v='+state.avatarVersion)}" alt="">`;}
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

function deleteProfileDialog(){
  dialog.innerHTML=`<div class="dialog-header"><h2>Delete your profile?</h2><button type="button" class="close" data-action="close-dialog" aria-label="Close">×</button></div>
    <form id="deleteProfileForm"><div class="dialog-content"><p class="notice danger-note">This is permanent. Your profile, photo, portfolio and notifications will be removed. Your user record will be permanently removed. Shared research contributions (including any personal details you wrote in them) remain under former-researcher attribution. Transfer owned projects and resolve or reassign open tasks first.</p>
    <div class="form-group"><label for="deleteProfilePassword">Current password</label><input id="deleteProfilePassword" name="current_password" type="password" required maxlength="128" autocomplete="current-password"></div>
    <div class="form-group"><label for="deleteProfileConfirm">Type DELETE to confirm</label><input id="deleteProfileConfirm" name="confirmation" required maxlength="6" pattern="DELETE" autocomplete="off"></div>
    <p class="rb35-form-error" role="alert" hidden></p></div><div class="dialog-actions"><button type="button" class="btn btn-outline" data-action="close-dialog">Cancel</button><button class="btn btn-danger" type="submit">Permanently delete profile</button></div></form>`;
  if(!dialog.open)dialog.showModal();
  const form=dialog.querySelector('#deleteProfileForm');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('[type="submit"]'),errorBox=form.querySelector('[role="alert"]');
    if(button.disabled)return;
    button.disabled=true;errorBox.hidden=true;
    try {
      const result=await api('/profile',{method:'DELETE',body:Object.fromEntries(new FormData(form))});
      form.reset();
      if(result.avatar_cleanup_pending)alert('Your account was deleted. The administrator must finish cleaning up the old profile photo.');
      location.replace('/');
    } catch(error){errorBox.textContent=error.message;errorBox.hidden=false;form.elements.current_password.value='';}
    finally{button.disabled=false;}
  });
}

function registerProfileForms(){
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
}

function registerProfileChanges(){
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
}

async function handleProfileAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='member-profile'){const {profile,items}=await api('/profile/team/'+state.projectId+'/'+idValue);dialog.innerHTML=`<div class="dialog-header"><h2>Researcher profile</h2></div><div class="dialog-content rb35-member-profile">${profileDisplay(profile,items)}</div><div class="dialog-actions">${btn('Close','close-dialog')}</div>`;dialog.showModal();return;}
  if(action==='delete-profile'){deleteProfileDialog();return;}
  if(action==='edit-profile'){state.editingProfile=true;render();return;}
  if(action==='profile-back'){state.editingProfile=false;render();return;}
  if(action==='portfolio-add'){portfolioForm(null,target.dataset.type);return;}
  if(action==='portfolio-edit'){portfolioForm(state.profileItems.find(i=>String(i.item_id)===String(idValue)));return;}
  if(action==='portfolio-delete'){confirmAction('Delete portfolio entry','Remove this entry from your profile?',()=>api('/profile/items/'+idValue,{method:'DELETE'}),true);return;}
  if(action==='nav-profile'){try{await openProfile();}catch(err){render();throw err;}return;}
  if(action==='choose-avatar'){document.querySelector('#profilePhotoInput')?.click();return;}
  if(action==='remove-avatar'){await api('/profile/avatar',{method:'DELETE'});state.avatarVersion++;state.profile.has_avatar=false;state.user.has_avatar=false;updateUserChrome();updateProfileEditor();notify('Profile photo removed.');return;}
}

export { portfolioLabels, portfolio, profileDisplay, portfolioForm, renderProfile, accountDeletionPanel, photoActions, updateProfileEditor, updateUserChrome, openProfile, deleteProfileDialog, registerProfileForms, registerProfileChanges, handleProfileAction };
