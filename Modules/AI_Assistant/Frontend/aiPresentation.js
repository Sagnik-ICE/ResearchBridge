// Small, dependency-free Markdown renderer. Provider text is untrusted: raw HTML is never rendered.
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeLink(value) {
  try { const url = new URL(value); return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
function inline(text) {
  const pattern = /`([^`\n]+)`|\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_/g;
  let output = '', end = 0;
  for (const m of text.matchAll(pattern)) {
    output += escape(text.slice(end,m.index));
    if (m[1] !== undefined) output += `<code>${escape(m[1])}</code>`;
    else if (m[2] !== undefined) {
      const url = safeLink(m[3]);
      output += url ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(m[2])}</a>` : escape(m[0]);
    } else if (m[4] !== undefined || m[5] !== undefined) output += `<strong>${escape(m[4] ?? m[5])}</strong>`;
    else output += `<em>${escape(m[6] ?? m[7])}</em>`;
    end = m.index + m[0].length;
  }
  return output + escape(text.slice(end));
}
const cells = line => line.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(x=>x.trim());
const tableDivider = line => line?.includes('|') && cells(line).every(x=>/^:?-{3,}:?$/.test(x));
const listItem = line => line.match(/^\s*([-+*]|\d+[.)])\s+(.+)$/);
const heading = line => line.match(/^\s*(#{1,6})\s+(.+)$/);
const rule = line => /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
const fence = line => line.match(/^\s*(`{3,}|~{3,})[^\n]*$/);
const tableStart = (lines,i) => lines[i]?.includes('|') && tableDivider(lines[i+1]) && cells(lines[i]).length === cells(lines[i+1]).length;
export function renderMarkdown(value) {
  const lines = String(value ?? '').replace(/\r\n?/g,'\n').split('\n');
  let output = '', i = 0;
  const blockStart = j => !lines[j]?.trim() || fence(lines[j]) || heading(lines[j]) || rule(lines[j]) || listItem(lines[j]) || /^\s*>\s?/.test(lines[j]) || tableStart(lines,j);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const f = fence(line), h = heading(line), item = listItem(line);
    if (f) {
      const code = []; i++;
      const close = new RegExp('^\\s*'+f[1][0]+'{'+f[1].length+',}\\s*$');
      while (i < lines.length && !close.test(lines[i])) code.push(lines[i++]);
      if (i < lines.length) i++;
      output += `<pre><code>${escape(code.join('\n'))}</code></pre>`;
    } else if (h) {
      const level = Math.min(6,h[1].length+1);
      output += `<h${level}>${inline(h[2])}</h${level}>`; i++;
    } else if (rule(line)) { output += '<hr>'; i++; }
    else if (tableStart(lines,i)) {
      const header = cells(line); i+=2;
      output += `<div class="rb-ai-table-wrap"><table><thead><tr>${header.map(x=>`<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>`;
      while (i < lines.length && lines[i].includes('|') && cells(lines[i]).length === header.length) output += `<tr>${cells(lines[i++]).map(x=>`<td>${inline(x)}</td>`).join('')}</tr>`;
      output += '</tbody></table></div>';
    } else if (item) {
      const ordered = /^\d/.test(item[1]), tag = ordered?'ol':'ul';
      output += `<${tag}>`;
      while (i < lines.length) {
        const next = listItem(lines[i]); if (!next || /^\d/.test(next[1]) !== ordered) break;
        output += `<li>${inline(next[2])}</li>`; i++;
      }
      output += `</${tag}>`;
    } else if (/^\s*>\s?/.test(line)) {
      const quote=[]; while (i<lines.length && /^\s*>\s?/.test(lines[i])) quote.push(inline(lines[i++].replace(/^\s*>\s?/,'')));
      output += `<blockquote>${quote.join('<br>')}</blockquote>`;
    } else {
      const paragraph=[inline(lines[i++])];
      while (i<lines.length && !blockStart(i)) paragraph.push(inline(lines[i++]));
      output += `<p>${paragraph.join('<br>')}</p>`;
    }
  }
  return output;
}

// Legacy tab-local history reader, retained for importing a still-open pre-update chat. New chats use the database.
const PREFIX = 'rb_ai_history_v1:';
let storageEnabled = true;
export function historyKey(userId, projectId) {
  const scope = sessionStorage.getItem('rb_tab_scope_v1');
  if (!/^[a-f0-9]{32}$/.test(scope || '') || !/^\d+$/.test(String(userId)) || !/^\d+$/.test(String(projectId))) return null;
  return `${PREFIX}${scope}:${userId}:${projectId}`;
}
export function clearAiHistory() {
  // Prevent an in-flight response from re-saving history while signing out.
  storageEnabled = false;
  try {
    for (let i=sessionStorage.length-1;i>=0;i--) {
      const key=sessionStorage.key(i); if(key?.startsWith(PREFIX)) sessionStorage.removeItem(key);
    }
  } catch { /* Storage may be unavailable; authentication must still work. */ }
}
function paperRecord(p) {
  if (!p || typeof p.title!=='string' || !/^https:\/\/openalex\.org\/W\d+$/.test(p.source || '')) return null;
  const doi = safeLink(p.doi);
  return {title:p.title.slice(0,500),year:Number.isInteger(p.year)?p.year:null,source:p.source,doi:doi && /^https:\/\/doi\.org\/10\./.test(doi)?doi:null};
}
function messageRecord(m) {
  if (!m || typeof m!=='object') return null;
  if (m.role==='papers' && Array.isArray(m.papers)) return {role:'papers',papers:m.papers.slice(0,8).map(paperRecord).filter(Boolean)};
  if (m.role==='user' && typeof m.text==='string') return {role:'user',mode:m.mode==='papers'?'papers':'chat',text:m.text.slice(0,4000)};
  if (m.role==='assistant' && typeof m.text==='string') return {role:'assistant',text:m.text.slice(0,12000)};
  return null;
}
export function loadHistory(key) {
  const blank = {chats:[],selected:null,storageError:''};
  if (!key || !storageEnabled) return blank;
  try {
    const raw=sessionStorage.getItem(key);if(!raw)return blank;
    const saved=JSON.parse(raw);if(saved.version!==1||!Array.isArray(saved.chats))return blank;
    const ids=new Set();
    const chats=saved.chats.slice(0,10).flatMap(c=>{
      if(!c||!Number.isSafeInteger(c.id)||c.id<1||ids.has(c.id)||!Array.isArray(c.messages))return [];
      ids.add(c.id);
      return [{id:c.id,title:typeof c.title==='string'?c.title.slice(0,42):'New chat',messages:c.messages.map(messageRecord).filter(Boolean),busy:false,error:c.busy?'Previous request was interrupted by reload. You can send a new question.':typeof c.error==='string'?c.error.slice(0,500):''}];
    });
    return {chats,selected:ids.has(saved.selected)?saved.selected:chats.at(-1)?.id??null,storageError:''};
  } catch { return {...blank,storageError:'Saved chat history could not be restored.'}; }
}
export function saveHistory(key,s) {
  if (!key || !storageEnabled) return false;
  try {
    const raw=JSON.stringify({version:1,chats:s.chats,selected:s.selected});
    if(raw.length>1_000_000)throw Error('History size limit');
    sessionStorage.setItem(key,raw);return true;
  } catch {return false;}
}
