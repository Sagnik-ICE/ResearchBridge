<div align="center">
  <img src="Shared/Assets/researchbridge-logo.png" alt="ResearchBridge" width="340" />
  <h1>ResearchBridge</h1>
  <p><strong>Supervisor–Student Research Collaboration and Progress Management System</strong></p>
  <p>Build 5.1 · Modular Architecture & AI Prototype</p>
  <p><strong>Node.js · Express.js · MySQL · HTML · CSS · JavaScript</strong></p>
</div>

---

## Overview

ResearchBridge is a web-based research collaboration platform designed to help university students, project leaders and supervisors manage their research activities in a structured workspace. It brings team coordination, task assignment, submission review, research resources, discussions, meetings and progress monitoring together in one application.

Developed as an academic Database Management System Lab project, ResearchBridge emphasizes relational database design, role-based access control, referential integrity and maintainable, feature-based source code. Build 5.1 preserves the established modular database application and adds an optional AI research assistant prototype.

| Release at a glance | |
| :--- | :--- |
| Feature modules | 13 (12 core modules and 1 optional AI prototype) |
| MySQL tables | 19 (18 core + AI history) |
| Foreign key constraints | 31 |
| API endpoints | 80, including health check and 4 AI endpoints |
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
| [AI Assistant](Modules/AI_Assistant) | Account-saved project-specific research chats and academic paper search (optional prototype) |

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
├── Modules/             # Feature-specific frontend, backend and SQL references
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
│   ├── Notifications/
│   └── AI_Assistant/
├── Shared/              # Common assets, components, styles and workspace utilities
├── Tests/               # Regression tests and synthetic fixtures
├── .gitignore
├── README.md
├── setup_database.cmd
└── start_backend.cmd
```

For example, open [`Modules/Invitations`](Modules/Invitations) to locate the invitation panel, sending and acceptance endpoints, and related SQL reference. Feature SQL directories link queries to their backend sources. This main README serves as the central project guide.

Each feature directory contains its `Frontend/`, `Backend/` and (where applicable) `SQL/` subfolders. The SQL reference files identify the actual backend query locations. Core connection and middleware queries are documented in [`Core/SQL/core_queries.sql`](Core/SQL/core_queries.sql). The `Shared` folder contains `Assets`, `Components`, `Styles`, `Utilities` and `Workspace`; no additional README is required in these directories.

## Database design

The relational schema comprises 19 tables and 31 foreign key constraints (18 original tables plus private AI chat history). It covers users, research projects, memberships, invitations, tasks, task assignees, submissions, discussion messages, project files, references, progress, meetings, notifications, activity logs, team access, join requests, profile items and private AI chat history.

- [Table definitions](Database/Table_Create) contain the canonical numbered CREATE TABLE scripts.
- [SQL examples](Database/Queries) cover basic queries, joins, aggregation, subqueries, CRUD and database objects.
- Database objects, including views, stored procedure and trigger, are in [`07_database_objects.sql`](Database/Queries/07_database_objects.sql).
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

## Optional AI assistant prototype

Open a research project and select **AI Chat**. Use **Ask AI** for research questions or public text excerpts, and **Find papers** for actual OpenAlex publication records. New and Delete controls manage conversations separately for each user and project. The private MySQL history is scoped to the authenticated account and research and survives logout, refresh and server restart. Deleting a chat saves the new history, while deleting an account or project cascades its AI history. Replies render safe basic Markdown. AI does not access project files or automatically send project information. Full document upload and streaming are outside this prototype.

Existing databases: back up MySQL and run `node Backend/scripts/AI_history_schema.mjs --apply --backup-confirmed` with the backend stopped. Fresh installations already include the new table.

Enable the optional service in the existing private `Backend/.env` file:

```ini
RB_AI_ENABLED=true
RB_GEMINI_KEY=YOUR_FREE_GEMINI_KEY
RB_OPENALEX_KEY=YOUR_OPENALEX_KEY
RB_GEMINI_MODEL=gemini-3.5-flash-lite
```

Get keys from [Google AI Studio](https://aistudio.google.com/api-keys) and [OpenAlex](https://openalex.org/settings/api). Confirm free-tier eligibility and the configured model before enabling; never enable billing just for this demo. Either service can be configured independently. Provider failures are shown explicitly; the prototype never substitutes fabricated results. The single-server demonstration limit is 10 combined external requests per UTC day and 3 per user, with up to two simultaneous requests. These in-memory counters reset on restart and are not billing controls. No additional dependency is required; upgrading an existing 18-table database requires the migration above.

## Testing and verification

From the project root, with local dependencies and configuration available:

```powershell
node Tests/AI_prototype.mjs
node Tests/AI_history.mjs
node Tests/AI_persistent_history.mjs
node Tests/R2_routes.mjs
node Tests/R3_frontend.mjs
node Tests/R4_core.mjs
node Tests/R5_sql.mjs
node Tests/47_http_workflow.mjs
node Tests/48_account_guard.mjs
node Backend/scripts/45_uat.mjs
node Backend/scripts/481_hard_delete.mjs --check
node Backend/scripts/AI_history_schema.mjs --check
```

The HTTP regression suite uses a synthetic database. The MySQL acceptance suite creates and removes an isolated test schema; its database account must have the necessary schema privileges. Keep the normal backend stopped during local acceptance testing. The hard-delete check validates the current schema without modifying it.

Run a read-only live integrity audit with:

```powershell
cd Backend
node scripts/41_live_audit.js
```

The final Build 5.1 checkpoint passed 16 synthetic HTTP regression checks, 43 isolated MySQL acceptance checks and the live 19-table / 31-foreign-key integrity audit with zero failures or warnings. The user also confirmed manual chat persistence and browser checks. Local test outputs should be reviewed after any changes.

## Security and privacy

- Configure secrets locally; never publish real database passwords or session-signing secrets.
- Uploaded research documents and profile photos are private runtime data and are intentionally excluded from this repository.
- File access is checked against project membership and permissions.
- Account deletion removes personal account records while preserving necessary historical research relationships.
- Keep a separate database and private-file backup for recovery. This repository is a source-code distribution, not a backup of live research data.
- The optional AI prototype is disabled by default. Keep provider keys in `Backend/.env`; never commit them. Do not send unpublished, confidential, sensitive or personal data to the free AI service.

## Academic context

**Project:** ResearchBridge  
**Course:** ICE 3324 — Database Management System Lab  
**Department:** Information and Communication Engineering  
**Institution:** Daffodil International University, Bangladesh

ResearchBridge is a course-scale academic implementation intended for learning, demonstration and controlled research collaboration. A public production deployment would require additional operational and security review.
