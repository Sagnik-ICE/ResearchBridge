// Read modular UI code for legacy source-level assertions (no duplicate app implementation).
const fs=require('node:fs'),path=require('node:path');
module.exports=function(root){
  const read=f=>fs.readFileSync(path.join(root,f),'utf8');
  const modules=fs.readdirSync(path.join(root,'Modules')).filter(n=>fs.existsSync(path.join(root,'Modules',n,'Frontend')));
  return [...modules.flatMap(n=>fs.readdirSync(path.join(root,'Modules',n,'Frontend')).filter(f=>f.endsWith('.js')).map(f=>read(`Modules/${n}/Frontend/${f}`))),...['Components/ui.js','Workspace/workspace.js','Workspace/workspaceEvents.js','Workspace/workspaceState.js'].map(f=>read('Shared/'+f)),read('Frontend/js/app.js')].join('\n');
};
