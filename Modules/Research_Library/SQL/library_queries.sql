-- ResearchBridge Build 5.0 (R5): Research Library
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- File and paper metadata, storage quota, scoped access and removal. Files themselves are handled by the backend filesystem.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT project_id, COUNT(*) AS total_files,
--        COALESCE(SUM(file_size), 0) AS total_bytes
-- FROM project_files
-- GROUP BY project_id;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Read/check records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:57
-- SELECT f.file_id,f.project_id,f.uploaded_by,f.original_name,f.mime_type,
--        f.file_size,f.file_category,f.uploaded_at,COALESCE(u.full_name, 'Former researcher') AS uploaded_by_name
--        FROM project_files f LEFT JOIN users u ON f.uploaded_by=u.user_id
--        WHERE f.project_id=? ORDER BY f.file_id DESC;

-- Q002 | Read/check records in paper_references
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:61
-- SELECT r.paper_id,r.project_id,r.added_by,r.title,r.authors,r.publication_year,
--        r.doi,r.source_url,r.notes,r.created_at,COALESCE(u.full_name, 'Former researcher') AS added_by_name
--        FROM paper_references r LEFT JOIN users u ON r.added_by=u.user_id
--        WHERE r.project_id=? ORDER BY r.paper_id DESC LIMIT 250;

-- Q003 | Read/check records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:65
-- SELECT COUNT(*) AS total_files,COALESCE(SUM(file_size),0) AS total_bytes FROM project_files WHERE project_id=?;

-- Q004 | Read/check records in paper_references
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:66
-- SELECT COUNT(*) AS total_papers FROM paper_references WHERE project_id=?;

-- Q005 | Read/check records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:79
-- SELECT COALESCE(SUM(file_size),0) AS total FROM project_files WHERE project_id=?;

-- Q006 | Read/check records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:104
-- SELECT COALESCE(SUM(file_size),0) AS total FROM project_files WHERE project_id=?;

-- Q007 | Create records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:108
-- INSERT INTO project_files
--         (project_id,uploaded_by,original_name,stored_name,mime_type,file_size,file_category)
--         VALUES (?,?,?,?,?,?,?);

-- Q008 | Read/check records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:131
-- SELECT original_name,stored_name FROM project_files WHERE project_id=? AND file_id=?;

-- Q009 | Read/check records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:154
-- SELECT stored_name,uploaded_by FROM project_files WHERE project_id=? AND file_id=? FOR UPDATE;

-- Q010 | Remove records in project_files
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:160
-- DELETE FROM project_files WHERE project_id=? AND file_id=?;

-- Q011 | Create records in paper_references
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:187
-- INSERT INTO paper_references
--     (project_id,added_by,title,authors,publication_year,doi,source_url,notes)
--     VALUES (?,?,?,?,?,?,?,?);

-- Q012 | Modify records in paper_references
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:198
-- UPDATE paper_references SET title=?,authors=?,publication_year=?,doi=?,source_url=?,notes=?
--     WHERE project_id=? AND paper_id=? AND (added_by=? OR ? IN ('owner','supervisor','lead'));

-- Q013 | Remove records in paper_references
-- Source: Modules/Research_Library/Backend/libraryRoutes.js:209
-- DELETE FROM paper_references
--     WHERE project_id=? AND paper_id=? AND (added_by=? OR ? IN ('owner','supervisor','lead'));
