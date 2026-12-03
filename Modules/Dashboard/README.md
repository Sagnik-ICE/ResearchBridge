# Dashboard

Research overview, unread counters and activity feed.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`overviewPanel.js`](Frontend/overviewPanel.js) |
| Backend | [`dashboardRoutes.js`](Backend/dashboardRoutes.js) |
| SQL reference (5 runtime query sites) | [`dashboard_queries.sql`](SQL/dashboard_queries.sql) |

## Related database tables

- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`tasks`](../../Database/Table_Create/06_tasks.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
