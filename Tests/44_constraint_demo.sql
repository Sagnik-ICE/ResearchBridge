-- OPTIONAL: run ONLY after creating the isolated researchbridge_verify schema
-- Generate isolated SQL: node Backend/scripts/schema.cjs --write verify.sql --verify
-- Execute that generated file in Workbench first (fresh schema only).
-- This script NEVER targets researchbridge. It creates a temporary demo procedure
-- in the verification schema, rolls back all sample rows, then removes the procedure.
-- Run in a fresh Workbench connection with no open transaction; stop on errors.
USE researchbridge_verify;

DELIMITER $$
CREATE PROCEDURE researchbridge_verify.RB43_VerifyWorkflow()
BEGIN
    DECLARE owner_id_demo BIGINT UNSIGNED;
    DECLARE member_id_demo BIGINT UNSIGNED;
    DECLARE project_id_demo BIGINT UNSIGNED;
    DECLARE task_id_demo BIGINT UNSIGNED;
    DECLARE email_demo VARCHAR(190);
    DECLARE duplicate_blocked INT DEFAULT 0;
    DECLARE fk_blocked INT DEFAULT 0;
    DECLARE trigger_blocked INT DEFAULT 0;
    DECLARE check_blocked INT DEFAULT 0;
    DECLARE approved_count INT DEFAULT 0;
    DECLARE remaining_count INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    SET email_demo = CONCAT('rb43-', UUID(), '@example.invalid');
    INSERT INTO researchbridge_verify.users (full_name, email, password_hash)
    VALUES ('Demo owner', email_demo, 'NOT_A_REAL_PASSWORD_HASH');
    SET owner_id_demo = LAST_INSERT_ID();
    INSERT INTO researchbridge_verify.users (full_name, email, password_hash)
    VALUES ('Demo member', CONCAT('rb43-', UUID(), '@example.invalid'), 'NOT_A_REAL_PASSWORD_HASH');
    SET member_id_demo = LAST_INSERT_ID();
    INSERT INTO researchbridge_verify.research_projects (owner_id, title)
    VALUES (owner_id_demo, 'SQL demonstration');
    SET project_id_demo = LAST_INSERT_ID();
    INSERT INTO researchbridge_verify.project_members (project_id, user_id, project_role)
    VALUES (project_id_demo, owner_id_demo, 'owner'), (project_id_demo, member_id_demo, 'member');
    INSERT INTO researchbridge_verify.tasks (project_id, created_by, title)
    VALUES (project_id_demo, owner_id_demo, 'Review one paper');
    SET task_id_demo = LAST_INSERT_ID();
    INSERT INTO researchbridge_verify.task_assignees (project_id, task_id, user_id)
    VALUES (project_id_demo, task_id_demo, member_id_demo);

    -- Duplicate membership must fail (composite primary key).
    BEGIN
        DECLARE CONTINUE HANDLER FOR 1062 SET duplicate_blocked = 1;
        INSERT INTO researchbridge_verify.project_members (project_id, user_id, project_role)
        VALUES (project_id_demo, member_id_demo, 'member');
    END;
    -- FK must fail: zero is not a user in this fresh verification schema.
    BEGIN
        DECLARE CONTINUE HANDLER FOR 1452 SET fk_blocked = 1;
        INSERT INTO researchbridge_verify.project_members (project_id, user_id, project_role)
        VALUES (project_id_demo, 0, 'member');
    END;
    -- CHECK must reject zero-byte metadata (no physical file is created).
    BEGIN
        DECLARE CONTINUE HANDLER FOR 3819 SET check_blocked = 1;
        INSERT INTO researchbridge_verify.project_files
            (project_id, uploaded_by, original_name, stored_name, file_size)
        VALUES (project_id_demo, owner_id_demo, 'demo.txt', UUID(), 0);
    END;
    -- The existing trigger must block premature completion.
    BEGIN
        DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET trigger_blocked = 1;
        UPDATE researchbridge_verify.tasks SET task_status = 'completed'
        WHERE task_id = task_id_demo;
    END;
    -- Follow the approved submission workflow.
    INSERT INTO researchbridge_verify.task_submissions
        (task_id, submitted_by, submission_text, submission_status, reviewed_by, reviewed_at)
    VALUES (task_id_demo, member_id_demo, 'Demo literature review', 'approved', owner_id_demo, CURRENT_TIMESTAMP);
    UPDATE researchbridge_verify.task_assignees SET assignee_status = 'approved'
    WHERE task_id = task_id_demo AND user_id = member_id_demo;
    UPDATE researchbridge_verify.tasks SET task_status = 'completed' WHERE task_id = task_id_demo;
    SELECT COUNT(*) INTO approved_count FROM researchbridge_verify.tasks
    WHERE task_id = task_id_demo AND task_status = 'completed';
    ROLLBACK;
    SELECT COUNT(*) INTO remaining_count FROM researchbridge_verify.users WHERE email = email_demo;
    SELECT duplicate_blocked, fk_blocked, check_blocked, trigger_blocked,
           approved_count AS completion_after_approval, remaining_count AS rows_after_rollback;
    IF duplicate_blocked <> 1 OR fk_blocked <> 1 OR check_blocked <> 1
       OR trigger_blocked <> 1 OR approved_count <> 1 OR remaining_count <> 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'One or more SQL demonstration checks failed';
    END IF;
END $$
DELIMITER ;
CALL researchbridge_verify.RB43_VerifyWorkflow();
DROP PROCEDURE researchbridge_verify.RB43_VerifyWorkflow;
