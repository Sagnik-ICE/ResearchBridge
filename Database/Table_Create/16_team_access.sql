CREATE TABLE IF NOT EXISTS team_access (
    project_id BIGINT UNSIGNED PRIMARY KEY,
    team_code VARCHAR(16) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    FOREIGN KEY (project_id)
        REFERENCES research_projects(project_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;
