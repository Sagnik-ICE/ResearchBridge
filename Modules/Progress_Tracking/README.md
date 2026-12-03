# Progress Tracking

Milestones, progress reviews and calendar/overview queries. Historical APIs remain available; not every historical operation has a current standalone UI panel.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`projectOverview.js`](Frontend/projectOverview.js) |
| Backend | [`planningRoutes.js`](Backend/planningRoutes.js) |
| SQL reference (20 runtime query sites) | [`progress_queries.sql`](SQL/progress_queries.sql) |

## Related database tables

- [`milestones`](../../Database/Table_Create/05_milestones.sql)
- [`progress_updates`](../../Database/Table_Create/12_progress_updates.sql)
- [`meetings`](../../Database/Table_Create/13_meetings.sql)
- [`tasks`](../../Database/Table_Create/06_tasks.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
