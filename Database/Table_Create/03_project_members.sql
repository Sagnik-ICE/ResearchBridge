CREATE TABLE IF NOT EXISTS project_members (
    project_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    project_role ENUM('owner','supervisor','lead','member') NOT NULL DEFAULT 'member',
    member_status ENUM('active','removed') NOT NULL DEFAULT 'active',
    -- Historical user_id remains stable after account deletion.
    active_user_id BIGINT UNSIGNED GENERATED ALWAYS AS
        (CASE WHEN member_status = 'active' THEN user_id ELSE NULL END) STORED,
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (project_id, user_id),
    FOREIGN KEY (project_id)
        REFERENCES research_projects(project_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_member_active_user FOREIGN KEY (active_user_id)
        REFERENCES users(user_id)
        ON DELETE RESTRICT
) ENGINE=InnoDB;
