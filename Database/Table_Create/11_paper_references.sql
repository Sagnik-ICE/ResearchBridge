CREATE TABLE IF NOT EXISTS paper_references (
    paper_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    added_by BIGINT UNSIGNED NOT NULL,
    title VARCHAR(300) NOT NULL,
    authors TEXT,
    publication_year SMALLINT UNSIGNED,
    doi VARCHAR(160),
    source_url VARCHAR(600),
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id, added_by)
        REFERENCES project_members(project_id, user_id)
        ON DELETE RESTRICT,
    CHECK (publication_year IS NULL OR publication_year BETWEEN 1800 AND 2200)
) ENGINE=InnoDB;
