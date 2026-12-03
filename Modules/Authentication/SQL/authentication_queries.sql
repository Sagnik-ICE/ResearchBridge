-- ResearchBridge Build 5.0 (R5): Authentication
-- REFERENCE ONLY: All statements are comments. Running this file does not change the database.
-- Runtime SQL stays in the backend files listed below (the single source of truth).
-- ? = a value bound by mysql2; ${...} = a controlled JavaScript SQL fragment.
-- Never run individual writes outside the original authorization checks and transaction.
-- Use an isolated demonstration database for exercises; do not expose private data.
-- Registration and sign-in; password hashing and session validation are implemented in Core/Security.

-- SECTION 1: Simple read-only viva example (adapted, not the production access filter).
-- Select and uncomment only this SELECT in your test database to try it.
-- SELECT user_id, full_name, institution, department
-- FROM users
-- WHERE account_status = 'active'
-- ORDER BY full_name;

-- SECTION 2: Actual runtime SQL, in source-file order.
-- SQL text is reproduced from its first argument; parameters, control flow and transactions stay in JavaScript.

-- Q001 | Create records in users
-- Source: Modules/Authentication/Backend/authRoutes.js:31
-- INSERT INTO users (full_name,email,password_hash,institution,department,academic_title) VALUES (?,?,?,?,?,?);

-- Q002 | Read/check records in users
-- Source: Modules/Authentication/Backend/authRoutes.js:44
-- SELECT user_id, full_name, email, password_hash, account_status, session_version FROM users WHERE email = ?;
