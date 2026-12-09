// R3: verify source graph, syntax, feature inventory, and unchanged CSS cascade.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const modules=['Authentication','Dashboard','Profile','Research_Projects','Invitations','Team_Management','Task_Management','Research_Library','Discussion','Meetings','Progress_Tracking','Notifications','AI_Assistant'];
const expectedStyles=[
  {
    "url": "/styles.css",
    "sha256": "76a1c35996b63908239e5ca538d380eb0f503cbfffb42107d71b04e9f7f12647"
  },
  {
    "url": "/pro-ui.css",
    "sha256": "d9cb1200ab7c553860fab6f90f0edc3f4b59f864b626ca0e9a198648faa21bd3"
  },
  {
    "url": "/refined-ui.css",
    "sha256": "dea8b82e8173fb2eaf08bce138c32441e98d2abfe6e0a3e2bde67d4e7e478210"
  },
  {
    "url": "/collaboration-ui.css",
    "sha256": "6a55379a2e218fb3b868931bd2acba56cd7c2d246b4c7d0ab06c636acf2d0180"
  },
  {
    "url": "/feature/Meetings/planning-ui.css",
    "sha256": "1ceedb627fc8049d77ee8011261420018c56e31c25d8f86637c53f777838feef"
  },
  {
    "url": "/feature/Research_Library/library-folders.css",
    "sha256": "210fb6b428705553162b658df2b04961e70c83723a5196bd3f8ae915e5ea30e0"
  },
  {
    "url": "/compact-ui.css",
    "sha256": "b9703ed924101071a8833b8a5894bb0aeb0bb0e5bc0dfb3cc6ad7cc98fd6cad9"
  },
  {
    "url": "/professional35.css",
    "sha256": "2e70c04600a289d1037ab3351294af9833ef8848c7fe66b5632f1259c03113e3"
  },
  {
    "url": "/professional36.css",
    "sha256": "ae6f6f66aa51bb852a66bbc56f641075a7424d5dbbf5af3f6a0f4aafada10d2a"
  },
  {
    "url": "/feature/Notifications/notifications37.css",
    "sha256": "5d4407e6a1829d4c49affed2333e67838be5f43709dd902dbe01c95bee40e9a0"
  },
  {
    "url": "/branding38.css",
    "sha256": "383cd18bc746383f806d9a60765c7541e91a1f2d4e437356a360b971f453fcc2"
  },
  {
    "url": "/feature/Discussion/discussion45.css",
    "sha256": "e19b734b5527284fafd4aaccd85738ac3e5514e3c6a30f65ca7ca714c1d28cd8"
  }
];
expectedStyles.push({url:"/feature/AI_Assistant/ai.css",sha256:"f002b23ace72d5b5d8f31f756348e0b23b96d7edc122554491e8fced22150cbf"});
function publicFile(url){
 if(url.startsWith('/feature/')){const [, ,feature,...rest]=url.split('/');assert(modules.includes(feature));return path.join(root,'Modules',feature,'Frontend',...rest);}
 if(url.startsWith('/shared/'))return path.join(root,'Shared',url==='/shared/ui.js'?'Components/ui.js':'Workspace/'+url.slice(8));
 if(url==='/js/api.js')return path.join(root,'Shared/Utilities/api.js');
 if(url.endsWith('.css'))return path.join(root,'Shared/Styles',url.slice(1));
 if(url.startsWith('/assets/'))return path.join(root,'Shared/Assets',url.slice(8));
 return path.join(root,'Frontend',url.slice(1));
}
const read=url=>fs.readFileSync(publicFile(url),'utf8');
const html=read('/app.html');
assert.deepEqual([...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]),expectedStyles.map(x=>x.url));
for(const s of expectedStyles)assert.equal(createHash('sha256').update(fs.readFileSync(publicFile(s.url))).digest('hex'),s.sha256,s.url);
console.log('PASS | Original 12 stylesheets preserve exact bytes and order; scoped AI stylesheet appended');
const seen=new Set();
function visit(url){
 if(seen.has(url))return;seen.add(url);
 const code=read(url);const check=spawnSync(process.execPath,['--input-type=module','--check'],{input:code,encoding:'utf8'});assert.equal(check.status,0,url+' '+check.stderr);
 for(const m of code.matchAll(/(?:from\s+|import\s*)['"]([^'"]+)['"]/g)){assert(m[1].startsWith('/'),m[1]);visit(m[1]);}
}
visit('/js/app.js');visit('/feature/Authentication/auth.js');
for(const mod of modules){const dir=path.join(root,'Modules',mod,'Frontend');assert(fs.readdirSync(dir).some(x=>x.endsWith('.js')));for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.js')))assert(seen.has(`/feature/${mod}/${f}`),`Unused ${mod}/${f}`);}
assert(read('/js/app.js').split('\n').length<45);
assert(read('/feature/Authentication/index.html').includes('/feature/Authentication/auth.js'));
for(const old of ['Frontend/js/auth.js','Frontend/js/avatar.js','Frontend/index.html','Frontend/discussion45.css','Frontend/notifications37.css','Frontend/library-folders.css','Frontend/planning-ui.css'])assert(!fs.existsSync(path.join(root,old)),old);
console.log(`PASS | ${modules.length} feature frontends, ${seen.size} reachable JavaScript modules; no duplicate legacy feature files`);
