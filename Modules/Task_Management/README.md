# Task Management

Task CRUD, assignment, submission, review and completion safeguards.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`tasksPanel.js`](Frontend/tasksPanel.js) |
| Backend | [`tasksRoutes.js`](Backend/tasksRoutes.js) |
| SQL reference (34 runtime query sites) | [`task_queries.sql`](SQL/task_queries.sql) |

## Related database tables

- [`tasks`](../../Database/Table_Create/06_tasks.sql)
- [`task_assignees`](../../Database/Table_Create/07_task_assignees.sql)
- [`task_submissions`](../../Database/Table_Create/08_task_submissions.sql)
- [`milestones`](../../Database/Table_Create/05_milestones.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
