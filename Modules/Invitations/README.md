# Invitations

Send, list, accept and decline invitations. Pending invitations grant no membership; the recipient must accept. The legacy route is a guard, not a direct-add query.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`invitationsPanel.js`](Frontend/invitationsPanel.js) |
| Backend | [`invitationsRoutes.js`](Backend/invitationsRoutes.js), [`legacyInvitationRoute.js`](Backend/legacyInvitationRoute.js), [`sendInvitationRoutes.js`](Backend/sendInvitationRoutes.js) |
| SQL reference (15 runtime query sites) | [`invitation_queries.sql`](SQL/invitation_queries.sql) |

## Related database tables

- [`project_invitations`](../../Database/Table_Create/04_project_invitations.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`team_join_requests`](../../Database/Table_Create/17_team_join_requests.sql)
- [`notifications`](../../Database/Table_Create/14_notifications.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
