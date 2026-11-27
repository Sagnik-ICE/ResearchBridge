-- Run in a fresh connection. Only the temporary practice table is modified.
USE researchbridge;

DROP TEMPORARY TABLE IF EXISTS rb43_practice_tasks;

CREATE TEMPORARY TABLE rb43_practice_tasks (
    task_id INT PRIMARY KEY,
    title VARCHAR(180) NOT NULL UNIQUE,
    task_status VARCHAR(30) NOT NULL
) ENGINE=InnoDB;

ALTER TABLE rb43_practice_tasks
ADD COLUMN priority VARCHAR(20) DEFAULT 'normal';

INSERT INTO rb43_practice_tasks (task_id, title, task_status)
VALUES (1, 'Read literature', 'open');

INSERT INTO rb43_practice_tasks (task_id, title, task_status)
VALUES (2, 'Prepare proposal', 'open');

SELECT *
FROM rb43_practice_tasks
ORDER BY task_id;

UPDATE rb43_practice_tasks
SET task_status = 'completed'
WHERE task_id = 1;

DELETE FROM rb43_practice_tasks
WHERE task_id = 2;

SELECT *
FROM rb43_practice_tasks;

START TRANSACTION;

UPDATE rb43_practice_tasks
SET priority = 'high'
WHERE task_id = 1;

SELECT priority AS before_rollback
FROM rb43_practice_tasks
WHERE task_id = 1;

ROLLBACK;

SELECT priority AS after_rollback
FROM rb43_practice_tasks
WHERE task_id = 1;

START TRANSACTION;

UPDATE rb43_practice_tasks
SET priority = 'low'
WHERE task_id = 1;

COMMIT;

SELECT priority AS after_commit
FROM rb43_practice_tasks
WHERE task_id = 1;

DROP TEMPORARY TABLE rb43_practice_tasks;
