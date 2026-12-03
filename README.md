<div align="center">
  <img src="Shared/Assets/researchbridge-logo.png" alt="ResearchBridge" width="340" />
  <h1>ResearchBridge</h1>
  <p><strong>Supervisor–Student Research Collaboration and Progress Management System</strong></p>
  <p>Build 5.0 · Modular Architecture</p>
  <p><strong>Node.js · Express.js · MySQL · HTML · CSS · JavaScript</strong></p>
</div>

---

## Overview

ResearchBridge is a web-based research collaboration platform designed to help university students, project leaders and supervisors manage their research activities in a structured workspace. It brings team coordination, task assignment, submission review, research resources, discussions, meetings and progress monitoring together in one application.

Developed as an academic Database Management System Lab project, ResearchBridge emphasizes relational database design, role-based access control, referential integrity and maintainable, feature-based source code. Build 5.0 preserves the established non-AI application and reorganizes its implementation into clearly documented modules.

| Release at a glance | |
| :--- | :--- |
| Feature modules | 12 |
| MySQL tables | 18 |
| Foreign key constraints | 29 |
| API endpoints | 76, including health check |
| SQL reference files | 13, including shared Core queries |
| Architecture | Modular, single-server web application |

## Key features

| Module | Capabilities |
| :--- | :--- |
| [Authentication](Modules/Authentication) | Registration without a mandatory photo, sign-in, independent browser-tab sessions and sign-out |
| [Dashboard](Modules/Dashboard) | Personalized research overview, task summaries and project activity |
| [Profile](Modules/Profile) | Academic profile, portfolio, optional avatar, password change and password-verified permanent account deletion |
| [Research Projects](Modules/Research_Projects) | Create, manage, archive, restore and delete research projects |
| [Invitations](Modules/Invitations) | Send, accept, decline and manage invitations; membership requires recipient consent |
| [Team Management](Modules/Team_Management) | Project roles, join requests, team access credentials, ownership transfer and leaving a team |
| [Task Management](Modules/Task_Management) | Assign tasks, submit work, request revisions, approve submissions and monitor completion |
| [Research Library](Modules/Research_Library) | Organize research files, maintain paper references and control file access |
| [Discussion](Modules/Discussion) | Project conversations, message management and teammate mentions |
| [Meetings](Modules/Meetings) | Create and manage research meeting schedules |
| [Progress Tracking](Modules/Progress_Tracking) | Project overview, milestone and progress-related operations |
| [Notifications](Modules/Notifications) | Personal alerts and read-state management |

Project permissions distinguish owners, supervisors, leads and research members. Destructive operations enforce ownership and outstanding-task safeguards. Shared historical contributions are preserved when a user permanently deletes their account, with former-researcher attribution where applicable.

## Technology stack

| Layer | Technology |
| :--- | :--- |
| Frontend | HTML5, CSS3, vanilla JavaScript (ES modules) |
| Backend | Node.js 20+, Express.js 4 |
| Database | MySQL with InnoDB, mysql2 connection pool |
| Configuration | dotenv and environment variables |
| Security | scrypt password hashing, signed tab-scoped sessions, role and membership validation, parameterized SQL |
| Verification | Node.js regression tests, isolated MySQL acceptance tests and browser test scripts |

## System architecture

```text
Browser / Research Workspace
           |
           | HTTP requests, authenticated by tab
           v
Core Server (Express.js)
           |
           +-- Security & common middleware
           |
           +-- Feature-specific backend modules
                         |
                         +-- Parameterized SQL --> MySQL
                         |
                         +-- Authorized private file storage
```

Frontend views and actions are organized alongside their corresponding backend modules. Shared state, UI helpers and styles remain centralized. Only approved public frontend resources are served by the application; backend source and private storage are not public static directories.

## Project structure

```text
ResearchBridge/
├── Backend/             # Launch adapter, configuration and database/test scripts
├── Core/                # Server, database connection, security and middleware
├── Database/            # Table definitions and DBMS course SQL examples
├── Frontend/            # Application shell and startup entry point
├── Modules/             # Feature-specific frontend, backend, SQL and documentation
│   ├── Authentication/
│   ├── Dashboard/
│   ├── Profile/
│   ├── Research_Projects/
│   ├── Invitations/
│   ├── Team_Management/
│   ├── Task_Management/
│   ├── Research_Library/
│   ├── Discussion/
│   ├── Meetings/
│   ├── Progress_Tracking/
│   └── Notifications/
├── Shared/              # Common assets, components, styles and workspace utilities
├── Tests/               # Regression tests and synthetic fixtures
├── .gitignore
├── README.md
├── setup_database.cmd
└── start_backend.cmd
```

For example, open [`Modules/Invitations`](Modules/Invitations) to locate the invitation panel, sending and acceptance endpoints, and related SQL reference. Each module has its own README with source links and related database tables. See the complete [module index](Modules/README.md) for navigation.

## Database design

The relational schema comprises 18 tables and 29 foreign key constraints. It covers users, research projects, memberships, invitations, tasks, task assignees, submissions, discussion messages, project files, references, progress, meetings, notifications, activity logs, team access, join requests and profile items.

- [Table definitions](Database/Table_Create) contain the canonical numbered CREATE TABLE scripts.
- [SQL examples](Database/Queries) cover basic queries, joins, aggregation, subqueries, CRUD and database objects.
- [Database guide](Database/README.md) maps tables, feature queries, views, stored procedure and trigger.
- Feature `SQL/` directories contain commented teaching references, not executable migrations. The backend modules remain the authoritative runtime implementation.

## Getting started (Windows)

### Prerequisites

- Node.js 20 or later, with npm
- MySQL Server and the `mysql` command-line client on PATH
- Git (for cloning the repository)

### 1. Clone the project

```powershell
git clone https://github.com/Sagnik-ICE/ResearchBridge.git
cd ResearchBridge
```

### 2. Configure the backend

```powershell
Copy-Item Backend/.env.example Backend/.env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
notepad Backend/.env
```

Enter your MySQL credentials and paste the generated random value as `AUTH_SECRET`. The example configuration uses port `3000`, MySQL host `127.0.0.1`, port `3306`, and database `researchbridge`. Keep the actual `.env` file private.

### 3. Install dependencies

```powershell
cd Backend
npm ci
cd ..
```

### 4. Initialize the database (fresh installations only)

```powershell
.\setup_database.cmd
```

Type `CREATE` when prompted and enter the MySQL root password. **Do not run this command against an existing ResearchBridge database.** Existing installations should retain their database and private storage.

### 5. Launch ResearchBridge

```powershell
.\start_backend.cmd
```

Open **http://localhost:3000** in your browser and register an account. To check database connectivity, visit `http://localhost:3000/api/health`.

## Testing and verification

From the project root, with local dependencies and configuration available:

```powershell
node Tests/R2_routes.mjs
node Tests/R3_frontend.mjs
node Tests/R4_core.mjs
node Tests/R5_sql.mjs
node Tests/47_http_workflow.mjs
node Tests/48_account_guard.mjs
node Backend/scripts/45_uat.mjs
node Backend/scripts/481_hard_delete.mjs --check
```

The HTTP regression suite uses a synthetic database. The MySQL acceptance suite creates and removes an isolated test schema; its database account must have the necessary schema privileges. Keep the normal backend stopped during local acceptance testing. The hard-delete check validates the current schema without modifying it.

Run a read-only live integrity audit with:

```powershell
cd Backend
node scripts/41_live_audit.js
```

Previous restructuring checkpoints passed the 76-endpoint comparison, 14 synthetic HTTP regression checks and 42 isolated MySQL acceptance checks. Local test outputs should be reviewed after any changes.

## Security and privacy

- Configure secrets locally; never publish real database passwords or session-signing secrets.
- Uploaded research documents and profile photos are private runtime data and are intentionally excluded from this repository.
- File access is checked against project membership and permissions.
- Account deletion removes personal account records while preserving necessary historical research relationships.
- Keep a separate database and private-file backup for recovery. This repository is a source-code distribution, not a backup of live research data.
- Build 5.0 does not include AI integration or require third-party AI API keys.

## Academic context

**Project:** ResearchBridge  
**Course:** ICE 3324 — Database Management System Lab  
**Department:** Information and Communication Engineering  
**Institution:** Daffodil International University, Bangladesh

ResearchBridge is a course-scale academic implementation intended for learning, demonstration and controlled research collaboration. A public production deployment would require additional operational and security review.
