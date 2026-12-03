# Meetings

Schedule, edit and remove meetings; shared notification helpers announce changes.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`meetingsPanel.js`](Frontend/meetingsPanel.js), [`planning-ui.css`](Frontend/planning-ui.css) |
| Backend | [`meetingRoutes.js`](Backend/meetingRoutes.js) |
| SQL reference (6 runtime query sites) | [`meeting_queries.sql`](SQL/meeting_queries.sql) |

## Related database tables

- [`meetings`](../../Database/Table_Create/13_meetings.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
