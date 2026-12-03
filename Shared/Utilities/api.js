// Session identifiers are not credentials; the credential stays in an HttpOnly cookie.
// sessionStorage survives reload, but normally disappears when its tab is closed.
const TAB_KEY = 'rb_tab_scope_v1';
const newTabId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
let tabId = sessionStorage.getItem(TAB_KEY);
if (!/^[a-f0-9]{32}$/.test(tabId || '')) tabId = newTabId();
let releaseTabLock;
// Duplicated tabs can inherit sessionStorage. A live document owns its tab ID.
// In a secure context, Web Locks detects a duplicate before any API calls.
async function claimTab() {
  if (!navigator.locks) {
    // An opener may copy sessionStorage on non-secure LAN origins.
    if (window.opener) {tabId=newTabId();window.opener=null;}
    return;
  }
  let retries=0;
  while (true) {
    const acquired = await new Promise((resolve,reject) => {
      navigator.locks.request('rb-tab-' + tabId,{ifAvailable:true},lock => {
        if (!lock) { resolve(false); return; }
        return new Promise(release => {releaseTabLock=release;resolve(true);});
      }).catch(reject);
    });
    if (acquired) return;
    // Allow an unloading predecessor to release its lock during normal navigation.
    if (retries++ < 2) {await new Promise(resolve=>setTimeout(resolve,40));continue;}
    tabId = newTabId();retries=0;
  }
}
await claimTab();
sessionStorage.setItem(TAB_KEY,tabId);
window.addEventListener('pagehide',()=>releaseTabLock?.());
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
export const apiUrl = path => '/api/tab/' + tabId + path;
export async function api(path, options = {}) {
  const config = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options
  };
  if (options.body && typeof options.body !== 'string') config.body = JSON.stringify(options.body);
  let response;
  try { response = await fetch(apiUrl(path), config); }
  catch { throw new Error('Could not connect to ResearchBridge. Check the server.'); }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && window.location.pathname !== '/' && window.location.pathname !== '/index.html' && !path.includes('/auth/login') && !path.includes('/auth/register')) {
      window.location.replace('/');
    }
    throw new Error(payload.error || `Request failed (${response.status}).`);
  }
  return payload;
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
export function formatDate(value) {
  if (!value) return '—';
  // Calendar dates have no timezone; render their literal day in every browser.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(value + 'T12:00:00Z') : new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric', ...(/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? {timeZone:'UTC'} : {}) });
}
export const e = escapeHtml;
