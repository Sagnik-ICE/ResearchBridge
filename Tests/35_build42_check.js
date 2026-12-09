// Read-only static check of the unified installer; no MySQL connection needed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'..');
const load = p => fs.readFileSync(path.join(root,p),'utf8');
const {buildSchema} = require('../Backend/scripts/schema.cjs');
const sql = buildSchema();
const expected = ['users','research_projects','project_members','project_invitations','milestones','tasks','task_assignees','task_submissions','messages','project_files','paper_references','progress_updates','meetings','notifications','activity_logs','team_access','team_join_requests','profile_items','ai_chat_history'];
const tables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+)/gi)].map(x=>x[1]);
assert.deepEqual(tables,expected);
const fks = [...sql.matchAll(/FOREIGN KEY\s*\([^)]*\)\s*REFERENCES\s+(\w+)\s*\(/gi)];
assert.equal(fks.length,31);
assert.ok(fks.every(x=>expected.includes(x[1])));
for (const [table,columns] of Object.entries({users:['avatar_filename','session_version','institution'],tasks:['category','milestone_id'],meetings:['meeting_location','agenda'],progress_updates:['review_status','feedback','reviewed_by','reviewed_at'],project_files:['review','models','presentations'],team_access:['team_code','password_hash'],team_join_requests:['reviewed_by'],profile_items:['visit_url']})) {
 const start = sql.indexOf('CREATE TABLE IF NOT EXISTS '+table+' (');
 assert.ok(start>=0,table);
 const block=sql.slice(start,sql.indexOf('ENGINE=InnoDB;',start));
 for(const col of columns)assert.ok(block.includes(col),table+'.'+col);
}
assert.equal([...sql.matchAll(/CREATE OR REPLACE VIEW /gi)].length,2);
assert.equal([...sql.matchAll(/CREATE PROCEDURE /gi)].length,1);
assert.equal([...sql.matchAll(/CREATE TRIGGER /gi)].length,1);
assert.ok(!/DROP\s+(?:TABLE|DATABASE)\b/i.test(sql));
const fresh=buildSchema('researchbridge_verify');
assert.ok(fresh.includes('CREATE DATABASE researchbridge_verify'));
assert.ok(!/USE researchbridge;/i.test(fresh));
const catalog=load('Tests/34_build42_catalog.sql').replace(/^\s*--.*$/gm,'');
assert.ok(!/^\s*(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|REPLACE)\b/im.test(catalog));
console.log('PASS: split table definitions assemble into 19 tables, 31 foreign keys, migration fields, 2 views, 1 procedure, 1 trigger; isolated fresh-schema test and read-only catalog.');
