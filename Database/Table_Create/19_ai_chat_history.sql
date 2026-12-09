-- Private prototype history: one bounded conversation collection per user and research.
CREATE TABLE IF NOT EXISTS ai_chat_history (
    user_id BIGINT UNSIGNED NOT NULL,
    project_id BIGINT UNSIGNED NOT NULL,
    revision INT UNSIGNED NOT NULL,
    history_json JSON NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, project_id),
    CONSTRAINT fk_ai_history_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_ai_history_project FOREIGN KEY (project_id) REFERENCES research_projects(project_id) ON DELETE CASCADE
) ENGINE=InnoDB;
