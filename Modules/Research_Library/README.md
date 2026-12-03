# Research Library

File and paper metadata, storage quota, scoped access and removal. Files themselves are handled by the backend filesystem.

## Find the code

| Area | Files |
| --- | --- |
| Frontend | [`library-folders.css`](Frontend/library-folders.css), [`libraryPanel.js`](Frontend/libraryPanel.js) |
| Backend | [`libraryRoutes.js`](Backend/libraryRoutes.js) |
| SQL reference (13 runtime query sites) | [`library_queries.sql`](SQL/library_queries.sql) |

## Related database tables

- [`project_files`](../../Database/Table_Create/10_project_files.sql)
- [`paper_references`](../../Database/Table_Create/11_paper_references.sql)
- [`research_projects`](../../Database/Table_Create/02_research_projects.sql)
- [`project_members`](../../Database/Table_Create/03_project_members.sql)
- [`users`](../../Database/Table_Create/01_users.sql)
- [`activity_logs`](../../Database/Table_Create/15_activity_logs.sql)

## Viva notes

- SQL examples in `SQL/` are commented reference copies, not executable migrations. The backend is authoritative.
- `?` placeholders are bound by mysql2. Dynamic template fragments and their source locations are documented in the reference.
- Actual permissions, validation, transaction order and filesystem effects must be explained using the backend files.
- Common access checks and activity queries: [Core SQL](../../Core/SQL/core_queries.sql). Shared browser code and styles are in `Shared/`.
- Original lecture-topic examples remain in [`Database/Queries`](../../Database/Queries).
