// Assemble the numbered SQL files. No database connection or writes.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const tables = [
    'users',
    'research_projects',
    'project_members',
    'project_invitations',
    'milestones',
    'tasks',
    'task_assignees',
    'task_submissions',
    'messages',
    'project_files',
    'paper_references',
    'progress_updates',
    'meetings',
    'notifications',
    'activity_logs',
    'team_access',
    'team_join_requests',
    'profile_items',
    'ai_chat_history',
];

function tableSql() {
    const folder = path.join(root, 'Database', 'Table_Create');
    return tables.map((name, index) => {
        const file = `${String(index + 1).padStart(2, '0')}_${name}.sql`;
        return fs.readFileSync(path.join(folder, file), 'utf8').trim();
    }).join('\n\n');
}

function buildSchema(database = 'researchbridge') {
    if (!['researchbridge', 'researchbridge_verify'].includes(database)) {
        throw new Error('Unknown installation schema');
    }
    const objects = fs.readFileSync(path.join(root, 'Database', 'Queries', '07_database_objects.sql'), 'utf8');
    // Intentionally fail if the target already exists. Fresh installation only.
    return `CREATE DATABASE ${database}\n    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\nUSE ${database};\n\n`
        + tableSql() + '\n\n' + objects;
}

module.exports = { tables, tableSql, buildSchema };

if (require.main === module) {
    const [flag, filename, mode] = process.argv.slice(2);
    if (flag !== '--write' || !filename || (mode && mode !== '--verify')) {
        console.error('Usage: node Backend/scripts/schema.cjs --write <new-file.sql> [--verify]');
        process.exit(1);
    }
    const schema = mode === '--verify' ? 'researchbridge_verify' : 'researchbridge';
    fs.writeFileSync(filename, buildSchema(schema), { encoding: 'utf8', flag: 'wx' });
    console.log('Fresh-install SQL written to: ' + filename);
}
