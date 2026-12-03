// ResearchBridge — notificationsPanel.
// Feature view, interactions, or shared workspace helpers.
import { main, state } from '/shared/workspaceState.js';
import { api, e } from '/js/api.js';
import { backButton, btn, icon, notify, pageHeader, relativeTime } from '/shared/ui.js';
import { loadGlobal, openProject, render } from '/shared/workspace.js';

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

async function handleNotificationsAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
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
    if(message==='You received a research invitation.'||/^Your team join request was /i.test(message)){state.myRequests=(await api('/team/mine')).requests;state.view='invites';render();return;}
    if (projectId && state.projects.some(p=>String(p.project_id)===String(projectId))) {
      await openProject(projectId,tab);
    } else if(/invitation|join request/i.test(message)){state.view='invites';state.myRequests=(await api('/team/mine')).requests;render();}
    else {state.view='notifications';await reloadNotifications();}
    return;
  }
}

export { noticePopover, noticeTrigger, noticePanel, updateNotificationBadge, closeNotifications, notificationRows, notificationContent, renderNotificationPopover, renderNotificationHistory, fetchNotificationList, reloadNotifications, handleNotificationsAction };
