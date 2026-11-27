CREATE TABLE IF NOT EXISTS tasks (
    task_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    milestone_id BIGINT UNSIGNED NULL,
    created_by BIGINT UNSIGNED NOT NULL,
    title VARCHAR(180) NOT NULL,
    details TEXT,
    category VARCHAR(80) NULL,
    priority ENUM('low','normal','high') NOT NULL DEFAULT 'normal',
    task_status ENUM('open','in_progress','completed','cancelled') NOT NULL DEFAULT 'open',
    due_date DATE NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_task_project (project_id, task_id),
    FOREIGN KEY (project_id)
        REFERENCES research_projects(project_id)
        ON DELETE CASCADE,
    FOREIGN KEY (project_id, milestone_id)
        REFERENCES milestones(project_id, milestone_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (project_id, created_by)
        REFERENCES project_members(project_id, user_id)
        ON DELETE RESTRICT,
    INDEX idx_task_due_date (due_date)
) ENGINE=InnoDB;
