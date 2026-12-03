# Discussion

Messages, mentions, edit/delete and notification creation.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`discussion45.css`](Frontend/discussion45.css), [`discussionPanel.js`](Frontend/discussionPanel.js) |
| Backend | [`mentions.js`](Backend/mentions.js), [`messagesRoutes.js`](Backend/messagesRoutes.js) |
| SQL reference (6 runtime query sites) | [`discussion_queries.sql`](SQL/discussion_queries.sql) |

## Related database tables

- [`messages`](../../Database/Table_Create/09_messages.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
