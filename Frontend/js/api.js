export async function api(path, options = {}) {
  const config = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options
  };
  if (options.body && typeof options.body !== 'string') config.body = JSON.stringify(options.body);
  let response;
  try { response = await fetch('/api' + path, config); }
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
