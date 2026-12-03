# Notifications

Notification inbox, unread counts, visibility and read state.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`notifications37.css`](Frontend/notifications37.css), [`notificationsPanel.js`](Frontend/notificationsPanel.js) |
| Backend | [`announce.js`](Backend/announce.js), [`notificationRoutes.js`](Backend/notificationRoutes.js) |
| SQL reference (8 runtime query sites) | [`notification_queries.sql`](SQL/notification_queries.sql) |

## Related database tables

- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`project_invitations`](../../Database/Table_Create/04_project_invitations.sql)
- [`team_join_requests`](../../Database/Table_Create/17_team_join_requests.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
