// ResearchBridge | project-owned resource library.
// File bytes are stored outside the public frontend; MySQL stores only metadata.
import { Router } from '../../../Backend/src/runtimeDependencies.js';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, unlink, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { db } from '../../../Core/Database_Connection/db.js';
import { asyncRoute, checkAccess, lockProjectAccess, fail, id, logActivity, text } from '../../../Core/Middleware/shared.js';

const router = Router();
const here = path.dirname(fileURLToPath(import.meta.url));
const storage = path.resolve(here, '../../../Backend/storage/research_files');
const LIMIT = 20 * 1024 * 1024; // 20 MB per file; course-scale deployment.
const TOTAL_LIMIT = 1024 * 1024 * 1024; // 1 GB (1024 MB) per project.
const categories = new Set(['literature','dataset','manuscript','results','other','review','models','presentations']);
const extensions = new Set(['.pdf','.docx','.xlsx','.pptx','.txt','.csv','.zip','.jpg','.jpeg','.png','.webp']);
const managerRoles = new Set(['owner','supervisor','lead']);

function validFilename(input) {
  if (typeof input !== 'string' || input.length > 720) return null;
  let value;
  try { value = decodeURIComponent(input); } catch { return null; }
  if (value.length < 1 || value.length > 180 || value.startsWith('.') || /[\\/\x00-\x1f\x7f]/.test(value) || value==='.' || value==='..') return null;
  if (!extensions.has(path.extname(value).toLowerCase())) return null;
  return value;
}
function mimeFromExtension(filename) {
  return ({'.pdf':'application/pdf','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.zip':'application/zip','.csv':'text/csv','.txt':'text/plain',
    '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'})[path.extname(filename).toLowerCase()];
}
function matchesFormat(filename, start) {
  const ext=path.extname(filename).toLowerCase();
  if (ext==='.txt' || ext==='.csv') {
    if (!start.length || start.includes(0)) return false;
    // Text files have no reliable magic signature; reject binary-looking prefixes.
    return !start.subarray(0, Math.min(256,start.length)).some(b => b < 9 || (b > 13 && b < 32));
  }
  if (ext==='.pdf') return start.subarray(0,5).toString('ascii')==='%PDF-';
  if (['.zip','.docx','.pptx','.xlsx'].includes(ext)) return start[0]===0x50 && start[1]===0x4b && [3,5,7].includes(start[3]) && start[2]===0x03;
  if (['.jpg','.jpeg'].includes(ext)) return start[0]===0xff && start[1]===0xd8 && start[2]===0xff;
  if (ext==='.png') return start.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (ext==='.webp') return start.subarray(0,4).toString('ascii')==='RIFF' && start.subarray(8,12).toString('ascii')==='WEBP';
  return false;
}

// Every list and download is scoped by project membership.
router.get('/:projectId', asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res);
  if(!member)return;
  const [files]=await db.query(`SELECT f.file_id,f.project_id,f.uploaded_by,f.original_name,f.mime_type,
       f.file_size,f.file_category,f.uploaded_at,COALESCE(u.full_name, 'Former researcher') AS uploaded_by_name
       FROM project_files f LEFT JOIN users u ON f.uploaded_by=u.user_id
       WHERE f.project_id=? ORDER BY f.file_id DESC`,[member.project_id]);
  const [papers]=await db.query(`SELECT r.paper_id,r.project_id,r.added_by,r.title,r.authors,r.publication_year,
       r.doi,r.source_url,r.notes,r.created_at,COALESCE(u.full_name, 'Former researcher') AS added_by_name
       FROM paper_references r LEFT JOIN users u ON r.added_by=u.user_id
       WHERE r.project_id=? ORDER BY r.paper_id DESC LIMIT 250`,[member.project_id]);
  const [totals]=await db.query('SELECT COUNT(*) AS total_files,COALESCE(SUM(file_size),0) AS total_bytes FROM project_files WHERE project_id=?',[member.project_id]);
  const [paperCounts]=await db.query('SELECT COUNT(*) AS total_papers FROM paper_references WHERE project_id=?',[member.project_id]);
  res.json({files,papers,totals:{files:Number(totals[0].total_files),papers:Number(paperCounts[0].total_papers),bytes:Number(totals[0].total_bytes)},limits:{per_file_mb:20,project_mb:1024}});
}));

router.post('/:projectId/files', asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const name=validFilename(req.headers['x-file-name']);
  const category=req.headers['x-file-category'];
  if (!name || !categories.has(category)) return fail(res,400,'Choose a supported file and category.');
  if (req.headers['content-type'] !== 'application/octet-stream') return fail(res,415,'Upload a file, not JSON.');
  const declared=Number(req.headers['content-length']);
  if (!Number.isSafeInteger(declared) || declared < 1 || declared > LIMIT) return fail(res,413,'File must be between 1 byte and 20 MB.');
  const [current]=await db.query('SELECT COALESCE(SUM(file_size),0) AS total FROM project_files WHERE project_id=?',[member.project_id]);
  if (Number(current[0].total)+declared > TOTAL_LIMIT) return fail(res,413,'Research storage limit is 1 GB.');
  const storedName=randomUUID()+path.extname(name).toLowerCase();
  const destination=path.join(storage,storedName);
  let bytes=0, prefix=Buffer.alloc(0), persisted=false;
  const guard=new Transform({transform(chunk,encoding,done){
    bytes+=chunk.length;
    if(bytes>LIMIT) return done(new Error('SIZE_LIMIT'));
    if(prefix.length<512)prefix=Buffer.concat([prefix,chunk.subarray(0,512-prefix.length)]);
    done(null,chunk);
  }});
  await mkdir(storage,{recursive:true});
  try {
    await pipeline(req,guard,createWriteStream(destination,{flags:'wx',mode:0o600}));
    if (!bytes || bytes!==declared) return fail(res,400,'Upload was incomplete.');
    if (!matchesFormat(name,prefix)) return fail(res,415,'File content does not match the extension.');
    const connection=await db.getConnection();
    try {
      await connection.beginTransaction();
      // Re-check project is active in a transaction before adding metadata.
      const current=await lockProjectAccess(connection,member.project_id,req.user.user_id);
      if(!current) {
        await connection.rollback();return fail(res,409,'Research access changed. Upload was not saved.');
      }
      // Serialized by the research-project row lock: concurrent uploads share the quota.
      const [quota]=await connection.query('SELECT COALESCE(SUM(file_size),0) AS total FROM project_files WHERE project_id=?',[member.project_id]);
      if(Number(quota[0].total)+bytes>TOTAL_LIMIT){
        await connection.rollback();return fail(res,413,'Research storage limit is 1 GB.');
      }
      const [result]=await connection.query(`INSERT INTO project_files
        (project_id,uploaded_by,original_name,stored_name,mime_type,file_size,file_category)
        VALUES (?,?,?,?,?,?,?)`,[member.project_id,req.user.user_id,name,storedName,mimeFromExtension(name),bytes,category]);
      await logActivity(connection,member.project_id,req.user.user_id,'upload','file',result.insertId);
      await connection.commit();
      persisted=true;
      return res.status(201).json({file_id:result.insertId});
    }catch(err){await connection.rollback();throw err;}
    finally{connection.release();}
  } catch (err) {
    if (err.message==='SIZE_LIMIT') return fail(res,413,'File is larger than 20 MB.');
    throw err;
  } finally {
    // A failed/incomplete upload never leaves its bytes behind.
    if (!persisted) await unlink(destination).catch(()=>{});
  }
}));

router.get('/:projectId/files/:fileId/download',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res);
  if(!member)return;
  const fileId=id(req.params.fileId);
  if(!fileId)return fail(res,400,'Invalid file.');
  const [files]=await db.query('SELECT original_name,stored_name FROM project_files WHERE project_id=? AND file_id=?',[member.project_id,fileId]);
  if(!files.length)return fail(res,404,'File not found.');
  const file=files[0];
  const location=path.join(storage,path.basename(file.stored_name));
  try { await stat(location); } catch {return fail(res,404,'Stored file is unavailable.');}
  res.set('Cache-Control','private, no-store');
  res.set('X-Content-Type-Options','nosniff');
  return res.download(location,file.original_name, {headers:{'Content-Type':'application/octet-stream'}}, err=>{
    if(err&&!res.headersSent)res.status(500).json({error:'Download could not be completed.'});
  });
}));

router.delete('/:projectId/files/:fileId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const fileId=id(req.params.fileId);
  if(!fileId)return fail(res,400,'Invalid file.');
  const connection=await db.getConnection();
  let storedName;
  try {
    await connection.beginTransaction();
    const current=await lockProjectAccess(connection,member.project_id,req.user.user_id);
    if(!current){await connection.rollback();return fail(res,409,'Research access changed. Refresh and retry.');}
    const [rows]=await connection.query('SELECT stored_name,uploaded_by FROM project_files WHERE project_id=? AND file_id=? FOR UPDATE',[member.project_id,fileId]);
    if(!rows.length){await connection.rollback();return fail(res,404,'File not found.');}
    if(!managerRoles.has(current.project_role)&&String(rows[0].uploaded_by)!==String(req.user.user_id)){
      await connection.rollback();return fail(res,403,'Only the uploader or research manager can delete this file.');
    }
    storedName=rows[0].stored_name;
    await connection.query('DELETE FROM project_files WHERE project_id=? AND file_id=?',[member.project_id,fileId]);
    await logActivity(connection,member.project_id,req.user.user_id,'delete','file',fileId);
    await connection.commit();
  }catch(err){await connection.rollback();throw err;}
  finally{connection.release();}
  await unlink(path.join(storage,path.basename(storedName))).catch(err=>{if(err.code!=='ENOENT')console.error('File cleanup:',err.message);});
  res.json({ok:true});
}));

function paperData(body) {
  const title=text(body.title,300);
  const authors=text(body.authors,1500)||null;
  const notes=text(body.notes,5000)||null;
  const year=body.publication_year==null||body.publication_year===''?null:Number(body.publication_year);
  const doi=text(body.doi,160)||null;
  const source=text(body.source_url,600)||null;
  if(title.length<3||String(body.title||'').length>300) return {error:'Paper title must be 3–300 characters.'};
  if(year!==null&&(!Number.isInteger(year)||year<1800||year>2200)) return {error:'Enter a valid publication year.'};
  if(doi&&!/^10\.\d{4,9}\/\S+$/i.test(doi))return {error:'Enter a DOI such as 10.1109/example.'};
  if(source){try{const url=new URL(source);if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return {error:'Enter a valid paper link.'};}catch{return {error:'Enter a valid paper link.'};}}
  return {title,authors,year,doi,source,notes};
}
router.post('/:projectId/papers',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const fields=paperData(req.body||{});
  if(fields.error)return fail(res,400,fields.error);
  const [result]=await db.query(`INSERT INTO paper_references
    (project_id,added_by,title,authors,publication_year,doi,source_url,notes)
    VALUES (?,?,?,?,?,?,?,?)`,[member.project_id,req.user.user_id,fields.title,fields.authors,fields.year,fields.doi,fields.source,fields.notes]);
  await logActivity(db,member.project_id,req.user.user_id,'create','paper',result.insertId);
  res.status(201).json({paper_id:result.insertId});
}));
router.patch('/:projectId/papers/:paperId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const paperId=id(req.params.paperId);if(!paperId)return fail(res,400,'Invalid paper.');
  const fields=paperData(req.body||{});if(fields.error)return fail(res,400,fields.error);
  const [result]=await db.query(`UPDATE paper_references SET title=?,authors=?,publication_year=?,doi=?,source_url=?,notes=?
    WHERE project_id=? AND paper_id=? AND (added_by=? OR ? IN ('owner','supervisor','lead'))`,
    [fields.title,fields.authors,fields.year,fields.doi,fields.source,fields.notes,member.project_id,paperId,req.user.user_id,member.project_role]);
  if(!result.affectedRows)return fail(res,404,'Paper not found or editing not allowed.');
  await logActivity(db,member.project_id,req.user.user_id,'update','paper',paperId);
  res.json({ok:true});
}));
router.delete('/:projectId/papers/:paperId',asyncRoute(async(req,res)=>{
  const member=await checkAccess(req,res,{write:true});
  if(!member)return;
  const paperId=id(req.params.paperId);if(!paperId)return fail(res,400,'Invalid paper.');
  const [result]=await db.query(`DELETE FROM paper_references
    WHERE project_id=? AND paper_id=? AND (added_by=? OR ? IN ('owner','supervisor','lead'))`,
    [member.project_id,paperId,req.user.user_id,member.project_role]);
  if(!result.affectedRows)return fail(res,404,'Paper not found or deletion not allowed.');
  await logActivity(db,member.project_id,req.user.user_id,'delete','paper',paperId);
  res.json({ok:true});
}));

export default router;
