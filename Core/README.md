# Core (private backend)

- `Server/server.js`: Express application, API route mounting, public static allowlist and request/error handling.
- `Database_Connection/db.js`: single MySQL connection pool.
- `Security/security.js`: password hashing, tab sessions and authentication.
- `Middleware/shared.js`: access checks, transaction locks, activity logging and exclusive account-deletion guard.

`Backend/src/server.js` is a small launch entry point. `Backend/src/runtimeDependencies.js` resolves the existing installed packages and loads Backend/.env. No duplicated business logic.

## SQL reference (R5)

- [`core_queries.sql`](SQL/core_queries.sql): shared membership checks, transaction locks, activity logging and session lookup. Commented for safety.
- Canonical database schema remains in [`Database/Table_Create`](../Database/Table_Create).
