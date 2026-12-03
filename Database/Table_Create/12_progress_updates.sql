CREATE TABLE IF NOT EXISTS progress_updates (
    update_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    author_id BIGINT UNSIGNED NOT NULL,
    accomplishments TEXT NOT NULL,
    blockers TEXT,
    next_steps TEXT,
    review_status ENUM('pending','acknowledged','revision') NOT NULL DEFAULT 'pending',
    feedback TEXT NULL,
    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id, author_id)
        REFERENCES project_members(project_id, user_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_progress_reviewer FOREIGN KEY (reviewed_by)
        REFERENCES users(user_id)
        ON DELETE SET NULL
) ENGINE=InnoDB;
