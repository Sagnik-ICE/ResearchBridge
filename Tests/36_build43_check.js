// Static checks only. Run with node from any directory.
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const schema = require('../Backend/scripts/schema.cjs').buildSchema();
const tables = new Set([...schema.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+)/gi)].map(x => x[1]));
assert.equal(tables.size, 18);
assert.equal([...schema.matchAll(/FOREIGN KEY\s*\(/gi)].length, 29);
const basic = ['01_basic_queries','02_joins','03_aggregation'].map(n=>read('Database/Queries/'+n+'.sql')).join('\n');
const advanced = ['04_subqueries','05_advanced_queries'].map(n=>read('Database/Queries/'+n+'.sql')).join('\n');
const practice = read('Database/Queries/06_crud_practice.sql');
const demo = read('Tests/44_constraint_demo.sql');
const clean = s => s.replace(/^\s*--.*$/gm, '');
for (const s of [basic, advanced]) {
    for (const match of clean(s).matchAll(/\b(?:FROM|JOIN)\s+(\w+)/gi)) {
        const table = match[1];
        assert(tables.has(table) || ['v_project_summary', 'v_assigned_tasks'].includes(table), `Unknown table: ${table}`);
    }
    for (const statement of clean(s).split(';').map(s => s.trim()).filter(Boolean)) {
        assert(/^(USE researchbridge\b|SELECT\b|SET @\w+\s*=|CALL GetResearchTaskSummary\b|SHOW\b|EXPLAIN SELECT\b)/i.test(statement), `Unexpected live statement: ${statement}`);
    }
}
for (const word of ['SELECT','WHERE','LIKE','ORDER BY','INNER JOIN','LEFT OUTER JOIN','RIGHT OUTER JOIN','GROUP BY','HAVING','COUNT','SUM','AVG','MIN','MAX']) assert(basic.includes(word), word);
for (const word of ['DISTINCT','BETWEEN','UNION','>= ALL','> ANY','NOT IN','EXISTS','NOT EXISTS']) assert((basic+advanced).includes(word), word);
for (const word of ['NOT EXISTS','CASE','UTC_TIMESTAMP','EXPLAIN','v_project_summary','v_assigned_tasks','GetResearchTaskSummary','trg_approve_all_assignees']) assert(advanced.includes(word), word);
for (const match of clean(practice).matchAll(/\b(?:TABLE(?: IF EXISTS)?|INTO|UPDATE|FROM)\s+(\w+)/gi)) assert.equal(match[1], 'rb43_practice_tasks');
assert(/CREATE TEMPORARY TABLE/.test(practice));
assert(/DROP TEMPORARY TABLE/.test(practice));
assert(/START TRANSACTION/.test(practice) && /ROLLBACK;/.test(practice) && /COMMIT;/.test(practice));
assert(!/\bresearchbridge\b/i.test(clean(demo)));
assert(/USE researchbridge_verify;/.test(demo));
for (const match of clean(demo).matchAll(/\b(?:INSERT INTO|UPDATE|FROM)\s+(\w+)\.(\w+)/gi)) {
    assert.equal(match[1], 'researchbridge_verify');
    assert(tables.has(match[2]), match[2]);
}
for (const marker of ['1062','1452','3819','45000','ROLLBACK','RESIGNAL','DROP PROCEDURE researchbridge_verify.RB43_VerifyWorkflow']) assert(demo.includes(marker));
for (const marker of ['v_project_summary','v_assigned_tasks','GetResearchTaskSummary','trg_approve_all_assignees']) assert(schema.includes(marker));
console.log('PASS: 18-table baseline, 29 FKs, course SQL coverage, read-only report statements, temporary CRUD, isolated constraint and rollback demonstration. Static checks only.');
