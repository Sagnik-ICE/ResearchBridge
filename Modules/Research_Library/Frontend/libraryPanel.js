// ResearchBridge — libraryPanel.
// Feature view, interactions, or shared workspace helpers.
import { active, canManage, libraryUrl, state } from '/shared/workspaceState.js';
import { backButton, confirmAction, icon, openForm, statusBadge } from '/shared/ui.js';
import { api, apiUrl, e, formatDate } from '/js/api.js';
import { render } from '/shared/workspace.js';

const allowedFileExt = /\.(pdf|docx|xlsx|pptx|txt|csv|zip|png|jpe?g|webp)$/i;

const fileSize = bytes => bytes >= 1024*1024 ? `${(bytes/1024/1024).toFixed(1)} MB` : `${Math.ceil(Number(bytes||0)/1024)} KB`;

const canEditResource = ownerId => active() && (canManage() || String(ownerId) === String(state.user.user_id));

const resourceGroups=[
  {key:'literature',name:'Literature',glyph:'book',tone:'mint'},
  {key:'review',name:'Review',glyph:'sheet',tone:'cyan'},
  {key:'dataset',name:'Datasets',glyph:'database',tone:'blue'},
  {key:'models',name:'Model archives',glyph:'box',tone:'violet'},
  {key:'results',name:'Results',glyph:'activity',tone:'amber'},
  {key:'presentations',name:'Presentations',glyph:'presentation',tone:'rose'},
  {key:'manuscript',name:'Manuscripts',glyph:'file',tone:'cyan'},
  {key:'other',name:'Other resources',glyph:'folder',tone:'slate'}
];

const isModelArchive = f => f.file_category==='models';

const matchesResourceGroup=(f,k)=>f.file_category===k;

const fileGlyph = f => {
  const name=String(f.original_name||'').toLowerCase();
  if(/\.pdf$/.test(name))return {glyph:'file',tone:'rose',type:'PDF'};
  if(/\.(xlsx|csv)$/.test(name))return {glyph:'sheet',tone:'mint',type:/\.csv$/.test(name)?'CSV':'Spreadsheet'};
  if(/\.pptx$/.test(name))return {glyph:'presentation',tone:'amber',type:'Presentation'};
  if(/\.(docx|txt)$/.test(name))return {glyph:'file',tone:'blue',type:'Document'};
  if(/\.zip$/.test(name))return {glyph:isModelArchive(f)?'box':'archive',tone:'violet',type:isModelArchive(f)?'Model archive':'Archive'};
  if(/\.(png|jpg|jpeg|webp)$/.test(name))return {glyph:'image',tone:'cyan',type:'Image'};
  return {glyph:'file',tone:'slate',type:'File'};
};

function renderLibrary() {
  const folder=resourceGroups.find(c=>c.key===state.libraryCategory);
  const category=folder?.key;
  const query=state.libraryQuery.toLowerCase().trim();
  const docs=state.files.filter(f=>matchesResourceGroup(f,category)&&(!query||[f.original_name,f.uploaded_by_name].some(v=>String(v||'').toLowerCase().includes(query))));
  const totalBytes=Number(state.libraryTotals?.bytes ?? state.files.reduce((t,f)=>t+Number(f.file_size||0),0));
  const usedPercent=Math.min(100,totalBytes/(1024*1024*1024)*100);
  const storageLabel=totalBytes>=1024*1024*1024?`${(totalBytes/(1024*1024*1024)).toFixed(2)} GB`:fileSize(totalBytes);
  return `<div class="rb-library rb-folder-library">
    <div class="toolbar rb-section-toolbar rb-library-toolbar"><div class="rb-library-title">${folder?backButton('Back to Library','library-root'):'<h2>Research Library</h2>'}</div>
      <div class="library-top-actions">${active()?`<button class="btn btn-primary" data-action="upload-library">${icon('upload')} Upload file</button>`:''}</div></div>
    ${!folder?`<section class="card rb-library-storage" aria-label="Research storage">
      <div class="rb-storage-identity"><span class="rb-category-icon mint">${icon('database')}</span><div><strong>Storage</strong><small>${Number(state.libraryTotals?.files??state.files.length)} ${Number(state.libraryTotals?.files??state.files.length)===1?'file':'files'}</small></div></div>
      <div class="rb-storage-capacity"><div><strong>${storageLabel} <span>/ 1 GB</span></strong><span>${usedPercent>0&&usedPercent<0.1?'&lt;0.1':usedPercent.toFixed(1)}% used</span></div><div class="rb-storage-bar" role="progressbar" aria-label="Storage used" aria-valuenow="${Math.round(usedPercent)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${usedPercent}%"></span></div></div>
    </section>
    <div class="rb-library-section-top"><h3>Folders</h3></div>
    <div class="rb-category-grid rb-folder-grid">${resourceGroups.map(c=>{
      const files=state.files.filter(f=>matchesResourceGroup(f,c.key));
      const size=files.reduce((t,f)=>t+Number(f.file_size||0),0);
      return `<button type="button" class="rb-category-tile rb-folder-tile" data-action="library-filter" data-category="${c.key}" aria-label="Open ${e(c.name)} folder">
        <span class="rb-category-icon ${c.tone}">${icon(c.glyph)}</span><span class="rb-folder-copy"><span class="rb-category-name">${e(c.name)}</span><span class="rb-category-count">${files.length} ${files.length===1?'file':'files'} · ${fileSize(size)}</span></span>${icon('chevron')}</button>`;
    }).join('')}</div>`:`<section class="card rb-resource-list" aria-label="${e(folder.name)} files">
      <div class="rb-resource-toolbar"><div class="rb-resource-heading rb-folder-heading"><span class="rb-category-icon ${folder.tone}">${icon(folder.glyph)}</span><div><h3>${e(folder.name)}</h3><small>${docs.length} ${docs.length===1?'file':'files'}</small></div></div><div class="rb-library-search">${icon('search')}<input id="librarySearch" type="search" placeholder="Search this folder" value="${e(state.libraryQuery)}" aria-label="Search this folder" maxlength="120"></div></div>
      <div id="librarySections">
        <div class="rb-file-table"><div class="rb-file-row rb-file-header"><span>Name</span><span>Category</span><span>Size</span><span>Uploaded</span><span class="rb-align-end">Actions</span></div>
        ${docs.length?docs.map(f=>{const file=fileGlyph(f);return `<div class="rb-file-row rb-file-entry"><div class="rb-file-identity"><span class="rb-file-icon ${file.tone}">${icon(file.glyph)}</span><span class="rb-file-info"><strong title="${e(f.original_name)}">${e(f.original_name)}</strong><small>${e(f.uploaded_by_name||'Research member')} · ${file.type}</small></span></div><span>${statusBadge(f.file_category)}</span><span class="rb-file-size">${fileSize(f.file_size)}</span><span class="rb-file-date">${formatDate(f.uploaded_at)}</span><div class="rb-file-actions"><button type="button" class="rb-icon-action" data-action="download-file" data-id="${f.file_id}" title="Download ${e(f.original_name)}" aria-label="Download ${e(f.original_name)}">${icon('download')}</button>${canEditResource(f.uploaded_by)?`<details class="rb-context-menu"><summary title="File options" aria-label="File options for ${e(f.original_name)}">${icon('dots')}</summary><div class="rb-context-popup"><button data-action="download-file" data-id="${f.file_id}">${icon('download')} Download</button><button class="danger" data-action="delete-file" data-id="${f.file_id}">${icon('trash')} Delete</button></div></details>`:''}</div></div>`;}).join(''):`<div class="rb-resource-empty">${icon('folder')}<strong>No files found</strong><span>${query?'Try a different search.':'Upload a file to this folder.'}</span></div>`}</div>
      </div>
    </section>`}
  </div>`;
}

async function uploadResearchFile(file, category) {
  if (!(file instanceof File) || !file.size || file.size>20*1024*1024 || !allowedFileExt.test(file.name)) throw new Error('Choose a supported file of up to 20 MB.');
  const response=await fetch(apiUrl(libraryUrl('/files')),{
    method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name),'X-File-Category':category},
    body:file
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||`Upload failed (${response.status}).`);
  return data;
}

function uploadFileModal(){
  const selected=state.libraryCategory||'literature';
  openForm('Upload research file',`<div class="form-group"><label>File</label><input name="file" type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.zip,.jpg,.jpeg,.png,.webp" required /></div>
  <div class="form-group"><label>Category</label><select name="category">${resourceGroups.map(c=>`<option value="${c.key}" ${c.key===selected?'selected':''}>${e(c.name)}</option>`).join('')}</select></div>
  <p class="library-hint">Maximum 20 MB per file. Project storage limit: 1 GB.</p>`,
  async form=>{const category=form.get('category');await uploadResearchFile(form.get('file'),category);state.libraryCategory=category;state.libraryQuery='';},'Upload file');
}

async function handleLibraryAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='library-filter'){state.libraryCategory=target.dataset.category;state.libraryQuery='';render();return;}
  if(action==='library-root'){state.libraryCategory=null;state.libraryQuery='';render();return;}
  if(action==='upload-library'){uploadFileModal();return;}
  if(action==='download-file'){window.location.assign(apiUrl(libraryUrl(`/files/${idValue}/download`)));return;}
  if(action==='delete-file'){
    const file=state.files.find(f=>String(f.file_id)===String(idValue));
    confirmAction('Delete file',`Permanently delete ${file?.original_name||'this file'}?`,
      ()=>api(libraryUrl(`/files/${idValue}`),{method:'DELETE',body:{}}),true);
    return;
  }
}

export { allowedFileExt, fileSize, canEditResource, resourceGroups, isModelArchive, matchesResourceGroup, fileGlyph, renderLibrary, uploadResearchFile, uploadFileModal, handleLibraryAction };
