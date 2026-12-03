# Team Management

Team membership, role changes, ownership transfer, leave/remove, join codes and join requests. Password hashing and role checks remain in JavaScript.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`teamPanel.js`](Frontend/teamPanel.js) |
| Backend | [`projectMembershipRoutes.js`](Backend/projectMembershipRoutes.js), [`teamRoutes.js`](Backend/teamRoutes.js), [`teamRules.js`](Backend/teamRules.js) |
| SQL reference (36 runtime query sites) | [`team_queries.sql`](SQL/team_queries.sql) |

## Related database tables

- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`tasks`](../../Database/Table_Create/06_tasks.sql)
- [`task_assignees`](../../Database/Table_Create/07_task_assignees.sql)
- [`project_invitations`](../../Database/Table_Create/04_project_invitations.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`team_access`](../../Database/Table_Create/16_team_access.sql)
- [`team_join_requests`](../../Database/Table_Create/17_team_join_requests.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
