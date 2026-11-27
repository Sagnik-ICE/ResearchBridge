CREATE TABLE IF NOT EXISTS meetings (
    meeting_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    created_by BIGINT UNSIGNED NOT NULL,
    title VARCHAR(180) NOT NULL,
    scheduled_at DATETIME NOT NULL,
    meeting_link VARCHAR(500),
    meeting_location VARCHAR(250) NULL,
    agenda TEXT NULL,
    minutes TEXT,
    decisions TEXT,
    meeting_status ENUM('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
    FOREIGN KEY (project_id, created_by)
        REFERENCES project_members(project_id, user_id)
        ON DELETE RESTRICT
) ENGINE=InnoDB;
