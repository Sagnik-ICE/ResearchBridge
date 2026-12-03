# Authentication

Registration and sign-in; password hashing and session validation are implemented in Core/Security.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`auth.js`](Frontend/auth.js), [`index.html`](Frontend/index.html), [`sessionActions.js`](Frontend/sessionActions.js) |
| Backend | [`authRoutes.js`](Backend/authRoutes.js) |
| SQL reference (2 runtime query sites) | [`authentication_queries.sql`](SQL/authentication_queries.sql) |

## Related database tables

- [`users`](../../Database/Table_Create/01_users.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
