// R4: preserve shared file contents, module layout and private server wiring.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const file=n=>path.join(root,n);
const moved=[
  {
    "old": "Frontend/professional36.css",
    "new": "Shared/Styles/professional36.css",
    "sha256": "ae6f6f66aa51bb852a66bbc56f641075a7424d5dbbf5af3f6a0f4aafada10d2a"
  },
  {
    "old": "Frontend/collaboration-ui.css",
    "new": "Shared/Styles/collaboration-ui.css",
    "sha256": "6a55379a2e218fb3b868931bd2acba56cd7c2d246b4c7d0ab06c636acf2d0180"
  },
  {
    "old": "Frontend/pro-ui.css",
    "new": "Shared/Styles/pro-ui.css",
    "sha256": "d9cb1200ab7c553860fab6f90f0edc3f4b59f864b626ca0e9a198648faa21bd3"
  },
  {
    "old": "Frontend/compact-ui.css",
    "new": "Shared/Styles/compact-ui.css",
    "sha256": "b9703ed924101071a8833b8a5894bb0aeb0bb0e5bc0dfb3cc6ad7cc98fd6cad9"
  },
  {
    "old": "Frontend/branding38.css",
    "new": "Shared/Styles/branding38.css",
    "sha256": "383cd18bc746383f806d9a60765c7541e91a1f2d4e437356a360b971f453fcc2"
  },
  {
    "old": "Frontend/refined-ui.css",
    "new": "Shared/Styles/refined-ui.css",
    "sha256": "dea8b82e8173fb2eaf08bce138c32441e98d2abfe6e0a3e2bde67d4e7e478210"
  },
  {
    "old": "Frontend/styles.css",
    "new": "Shared/Styles/styles.css",
    "sha256": "76a1c35996b63908239e5ca538d380eb0f503cbfffb42107d71b04e9f7f12647"
  },
  {
    "old": "Frontend/professional35.css",
    "new": "Shared/Styles/professional35.css",
    "sha256": "2e70c04600a289d1037ab3351294af9833ef8848c7fe66b5632f1259c03113e3"
  },
  {
    "old": "Frontend/assets/researchbridge-favicon.png",
    "new": "Shared/Assets/researchbridge-favicon.png",
    "sha256": "69e070ceb4066c7c1e4cadfd137d6fc94b4b78298bc5d994f70f0d25a4666cc8"
  },
  {
    "old": "Frontend/assets/researchbridge-logo.png",
    "new": "Shared/Assets/researchbridge-logo.png",
    "sha256": "3aa9fbc43c9e99e5af2dd712a9fd78009211558d2ddb3e5a50073ccb249fe6b6"
  },
  {
    "old": "Frontend/assets/researchbridge-mark.png",
    "new": "Shared/Assets/researchbridge-mark.png",
    "sha256": "e99b2983e4119ff8131ddf7fdce0383a4fc8067a6439b4792391204046dc2c94"
  },
  {
    "old": "Frontend/js/api.js",
    "new": "Shared/Utilities/api.js",
    "sha256": "07f6758f254c474e9a4b93b42adf269e6b6b39e22b48401b022fef7de430d694"
  },
  {
    "old": "Shared/Frontend/ui.js",
    "new": "Shared/Components/ui.js",
    "sha256": "3af902309c6ac4ca6087fb4c1a8bef153f86011d84d8f3a6789e52c06e67529d"
  },
  {
    "old": "Shared/Frontend/workspace.js",
    "new": "Shared/Workspace/workspace.js",
    "sha256": "55823d00695b9640771ecde701f6b14dba3d36080a637837994a17e81e2d0e1c"
  },
  {
    "old": "Shared/Frontend/workspaceState.js",
    "new": "Shared/Workspace/workspaceState.js",
    "sha256": "2445eedcd3f2cb67edb3d044fd6213ddd3621926cb4150c036fdb5757ca40976"
  },
  {
    "old": "Shared/Frontend/workspaceEvents.js",
    "new": "Shared/Workspace/workspaceEvents.js",
    "sha256": "160871c3cf946df7d86f5afe1ed3e924cc606bad685be8bd741d2e40c8cd6845"
  },
  {
    "old": "Backend/src/dates.js",
    "new": "Shared/Utilities/dates.js",
    "sha256": "d5387ddd5e661d33321dc8c2800ece5468be54f33fc0963344d0e899fb8633f3"
  }
];
for(const m of moved){assert(!fs.existsSync(file(m.old)),m.old);assert.equal(createHash('sha256').update(fs.readFileSync(file(m.new))).digest('hex'),m.sha256,m.new);}
for(const n of ['Core/Server/server.js','Core/Database_Connection/db.js','Core/Security/security.js','Core/Middleware/shared.js','Backend/src/runtimeDependencies.js']) assert(fs.existsSync(file(n)),n);
for(const n of ['db.js','security.js','shared.js','expressRouter.js','accountDeletion.js']) assert(!fs.existsSync(file('Backend/src/'+n)),n);
const server=fs.readFileSync(file('Core/Server/server.js'),'utf8');
assert(server.includes("app.get(url, (req,res)"));
assert(!server.includes("express.static(sharedRoot"));
assert(!server.includes("'Utilities/dates.js'"));
assert(fs.readFileSync(file('Backend/src/server.js'),'utf8').includes("import '../../Core/Server/server.js'"));
console.log(`PASS | ${moved.length} relocated shared files are byte-identical; Core layout, public allowlist and launch entry verified.`);
