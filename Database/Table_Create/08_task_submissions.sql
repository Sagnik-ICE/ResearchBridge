CREATE TABLE IF NOT EXISTS task_submissions (
    submission_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    task_id BIGINT UNSIGNED NOT NULL,
    submitted_by BIGINT UNSIGNED NOT NULL,
    submission_text TEXT NOT NULL,
    submission_status ENUM('pending','approved','revision') NOT NULL DEFAULT 'pending',
    feedback TEXT NULL,
    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id, submitted_by)
        REFERENCES task_assignees(task_id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_submission_reviewer FOREIGN KEY (reviewed_by)
        REFERENCES users(user_id)
        ON DELETE SET NULL,
    INDEX idx_submission_task (task_id, created_at)
) ENGINE=InnoDB;
