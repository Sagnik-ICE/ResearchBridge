CREATE TABLE IF NOT EXISTS research_projects (
    project_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    owner_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(180) NOT NULL,
    research_area VARCHAR(100),
    summary TEXT,
    project_status ENUM('active','archived') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id)
        REFERENCES users(user_id)
        ON DELETE RESTRICT,
    INDEX idx_projects_owner (owner_id)
) ENGINE=InnoDB;
