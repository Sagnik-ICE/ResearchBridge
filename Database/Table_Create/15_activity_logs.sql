CREATE TABLE IF NOT EXISTS activity_logs (
    activity_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NULL,
    action_name VARCHAR(60) NOT NULL,
    entity_type VARCHAR(40) NOT NULL,
    entity_id BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id)
        REFERENCES research_projects(project_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_activity_actor FOREIGN KEY (actor_id)
        REFERENCES users(user_id)
        ON DELETE SET NULL,
    INDEX idx_activity_project (project_id, created_at)
) ENGINE=InnoDB;
