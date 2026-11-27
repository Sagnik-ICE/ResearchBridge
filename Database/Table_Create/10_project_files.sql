CREATE TABLE IF NOT EXISTS project_files (
    file_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    uploaded_by BIGINT UNSIGNED NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL UNIQUE,
    mime_type VARCHAR(120),
    file_size BIGINT UNSIGNED NOT NULL,
    file_category ENUM('literature','dataset','manuscript','results','other','review','models','presentations') NOT NULL DEFAULT 'other',
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id, uploaded_by)
        REFERENCES project_members(project_id, user_id)
        ON DELETE RESTRICT,
    CHECK (file_size > 0)
) ENGINE=InnoDB;
