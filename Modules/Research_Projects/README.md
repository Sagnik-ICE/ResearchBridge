# Research Projects

Create, read, edit, archive, restore and delete research projects. The deletion transaction removes children in dependency order.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`researchPanel.js`](Frontend/researchPanel.js) |
| Backend | [`projectRoutes.js`](Backend/projectRoutes.js) |
| SQL reference (13 runtime query sites) | [`research_project_queries.sql`](SQL/research_project_queries.sql) |

## Related database tables

- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`project_files`](../../Database/Table_Create/10_project_files.sql)
- [`messages`](../../Database/Table_Create/09_messages.sql)
- [`task_submissions`](../../Database/Table_Create/08_task_submissions.sql)
- [`task_assignees`](../../Database/Table_Create/07_task_assignees.sql)
- [`tasks`](../../Database/Table_Create/06_tasks.sql)
- [`milestones`](../../Database/Table_Create/05_milestones.sql)
- [`paper_references`](../../Database/Table_Create/11_paper_references.sql)
- [`progress_updates`](../../Database/Table_Create/12_progress_updates.sql)
- [`meetings`](../../Database/Table_Create/13_meetings.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)
- [`project_invitations`](../../Database/Table_Create/04_project_invitations.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
