// Build 5.1: preserve the approved runtime baseline with explicitly updated AI integration files and consolidated README.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>fs.readFileSync(path.join(root,p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=JSON.parse(read('Tests/Fixtures/R5_reference_manifest.json').toString());
for(const e of manifest.unchanged){
  const b=read(e.path);
  const normalized=e.mode==='text'?Buffer.from(b.toString('utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'')):b;
  assert.equal(sha(normalized),e.sha256,e.path);
}
console.log(`PASS | ${manifest.unchanged.length} approved source files match the Build 5.1 reference baseline (including schema)`);
let count=0, refs=0;
for(const e of manifest.references){
  const b=read(e.path);assert.equal(sha(b),e.sha256,e.path);
  if(e.querySites!==null){
    const text=b.toString('utf8');
    assert(text.split(/\r?\n/).every(line=>!line.trim()||line.startsWith('--')),e.path+' contains executable SQL');
    assert.equal((text.match(/^-- Q\d{3} \|/gm)||[]).length,e.querySites,e.path);
    count+=e.querySites;refs++;
    for(const m of text.matchAll(/^-- Source: (.+):(\d+)$/gm)){
      const line=read(m[1]).toString().split(/\r?\n/)[Number(m[2])-1];
      assert.match(line,/\.(query|execute)\(/,m[0]);
    }
  }
}
let actual=0;
for(const [p,n] of Object.entries(manifest.sites)){
 const matches=(read(p).toString().match(/\.(?:query|execute)\(/g)||[]).length;
 assert.equal(matches,n,p);actual+=matches;
}
assert.equal(count,manifest.total);assert.equal(actual,manifest.total);assert.equal(refs,13);
console.log(`PASS | ${refs} commented SQL reference files; ${count} source-linked runtime query sites; no executable SQL`);
console.log('PASS | SQL reference integrity verified; main README is the central project guide. No database connection or changes.');
