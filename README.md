# ResearchBridge

Supervisor–Student Research Collaboration and Progress Management System.

ResearchBridge is a database-driven web application for research teams, task assignments and review, private discussion and file sharing, meetings, notifications, and researcher profiles.

## Technology

HTML, CSS, JavaScript, Node.js, Express, MySQL (18 tables and 29 foreign keys).

## Local setup (new installation only)

Requires Node.js 20+ and MySQL 8.0.16+ (or MySQL 8.4). Clone into a new directory. Use a local MySQL server on which the `researchbridge` database does not already exist. Never run the installer against the existing working installation.

From the repository root in PowerShell:

```powershell
$sql = Join-Path $env:TEMP ("ResearchBridge_" + [guid]::NewGuid().ToString("N") + ".sql")
node .\Backend\scripts\schema.cjs --write $sql
Write-Host $sql
```

Open the generated SQL file in MySQL Workbench and execute it only for a fresh installation. Alternatively, use `setup_database.cmd` if the MySQL CLI is installed. Do not run both. Create a dedicated local application account with access to the new schema (SELECT, INSERT, UPDATE, DELETE) using your MySQL administrator. Do not commit its password.

```powershell
cd Backend
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
npm.cmd ci
```

Edit `Backend/.env` with the local MySQL account, password and generated `AUTH_SECRET`. Keep `DB_NAME=researchbridge` and `NODE_ENV=development` for local HTTP.

```powershell
npm.cmd start
```

Open http://localhost:3000. Register a new account with academic information and a profile photo. Do not expose the development server directly to the Internet.

## SQL and testing

- `Database/Table_Create`: individual table definitions in dependency order.
- `Database/Queries`: course-style queries; 01–05 reporting, 06 temporary-table CRUD, 07 fresh-install database objects. Do not run 07 on an existing database.
- `Backend/scripts/41_live_audit.js`: read-only integrity checks, run from Backend after local configuration.
- `Backend/scripts/45_uat.mjs --self-test`: schema parser check. The full runner requires an authorized local test account with permission to create and drop its isolated test schema. Do not grant these privileges to the regular application account just to run tests.
- `Tests`: regression and manual verification scripts. `44_constraint_demo.sql` is for a separate `researchbridge_verify` schema only.

Run static JavaScript checks from the repository root:

```powershell
Get-ChildItem .\Tests -Filter '*.js' | Sort-Object Name | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { throw "Test failed: $($_.Name)" } }
```

Local credentials, uploads, profile photos, dependencies, database dumps and generated test reports must never be committed. This project is intended for local academic demonstration; production hardening is outside the validated scope.
