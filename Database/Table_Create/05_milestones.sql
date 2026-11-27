CREATE TABLE IF NOT EXISTS milestones (
    milestone_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(180) NOT NULL,
    due_date DATE NULL,
    milestone_status ENUM('planned','active','completed') NOT NULL DEFAULT 'planned',
    sort_order INT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_milestone_project (project_id, milestone_id),
    FOREIGN KEY (project_id)
        REFERENCES research_projects(project_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;
