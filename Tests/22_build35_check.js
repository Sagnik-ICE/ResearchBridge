const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
(async()=>{
 const {validTeamCode,validTeamPassword}=await import('../Backend/src/teamRules.js');
 for(const x of ['0001','123456','1234567890123456'])assert(validTeamCode(x));
 for(const x of ['123','123x','12345678901234567',123456,'12 34'])assert(!validTeamCode(x));
 for(const x of ['Abc1!2','a1!234','secure123!'])assert(validTeamPassword(x));
 for(const x of ['abc123','12345!','abcdef!','a1!','abc 123',null])assert(!validTeamPassword(x));
 const team=read('Backend/src/routes/team.js'),schema=[16,17,18].map((n,i)=>read('Database/Table_Create/'+n+'_'+['team_access','team_join_requests','profile_items'][i]+'.sql')).join('\n'),profile=read('Backend/src/routes/profile.js'),auth=read('Backend/src/routes/auth.js'),ui=read('Frontend/js/app.js');
 assert.equal((schema.match(/CREATE TABLE IF NOT EXISTS/g)||[]).length,3);
 assert(schema.includes('team_code VARCHAR(16) NOT NULL UNIQUE'));
 assert(team.includes('await hashPassword(password)')&&team.includes('await verifyPassword(password,access.password_hash)'));
 assert(team.includes("const managers=['owner','supervisor']")&&team.includes("await activate(c,p,u,'member')"));
 assert(team.includes("invitation_status='accepted'")&&team.includes("request_status='pending'"));
 assert(profile.includes("viewer.member_status='active'")&&profile.includes("WHERE item_id=? AND user_id=?"));
 assert(auth.includes('!institution||!department||!academicTitle||!photo'));
 assert(ui.includes('rb35-manage')&&ui.includes('profileDisplay')&&ui.includes('teamCredentials')&&ui.includes('myTaskFilter'));
 console.log('PASS: numeric Team ID and password rules, schema, profile access scope, signup fields and UI wiring.');
})().catch(e=>{console.error(e);process.exit(1)});
