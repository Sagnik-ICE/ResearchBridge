# Profile

Profile details, avatar, password changes, portfolio and permanent account deletion. The deletion transaction must retain shared historical records.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`avatar.js`](Frontend/avatar.js), [`profilePanel.js`](Frontend/profilePanel.js) |
| Backend | [`accountDeletion.js`](Backend/accountDeletion.js), [`accountDeletionRoute.js`](Backend/accountDeletionRoute.js), [`avatar.js`](Backend/avatar.js), [`profileRoutes.js`](Backend/profileRoutes.js) |
| SQL reference (26 runtime query sites) | [`profile_queries.sql`](SQL/profile_queries.sql) |

## Related database tables

- [`users`](../../Database/Table_Create/01_users.sql)
- [`profile_items`](../../Database/Table_Create/18_profile_items.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`project_invitations`](../../Database/Table_Create/04_project_invitations.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`team_join_requests`](../../Database/Table_Create/17_team_join_requests.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`task_assignees`](../../Database/Table_Create/07_task_assignees.sql)
- [`tasks`](../../Database/Table_Create/06_tasks.sql)
- [`task_submissions`](../../Database/Table_Create/08_task_submissions.sql)
- [`progress_updates`](../../Database/Table_Create/12_progress_updates.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)
- [`messages`](../../Database/Table_Create/09_messages.sql)
- [`project_files`](../../Database/Table_Create/10_project_files.sql)
- [`paper_references`](../../Database/Table_Create/11_paper_references.sql)
- [`meetings`](../../Database/Table_Create/13_meetings.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
