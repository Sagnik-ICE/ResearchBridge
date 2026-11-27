CREATE TABLE IF NOT EXISTS task_assignees (
    project_id BIGINT UNSIGNED NOT NULL,
    task_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    assignee_status ENUM('todo','in_progress','submitted','approved') NOT NULL DEFAULT 'todo',
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (task_id, user_id),
    FOREIGN KEY (project_id, task_id)
        REFERENCES tasks(project_id, task_id)
        ON DELETE CASCADE,
    FOREIGN KEY (project_id, user_id)
        REFERENCES project_members(project_id, user_id)
        ON DELETE RESTRICT
) ENGINE=InnoDB;
