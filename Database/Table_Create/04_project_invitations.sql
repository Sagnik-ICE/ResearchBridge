CREATE TABLE IF NOT EXISTS project_invitations (
    invitation_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    invited_user_id BIGINT UNSIGNED NOT NULL,
    invited_by BIGINT UNSIGNED NOT NULL,
    invited_role ENUM('supervisor','lead','member') NOT NULL DEFAULT 'member',
    invitation_status ENUM('pending','accepted','declined','cancelled') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMP NULL,
    UNIQUE KEY uq_invitation (project_id, invited_user_id),
    FOREIGN KEY (project_id)
        REFERENCES research_projects(project_id)
        ON DELETE CASCADE,
    FOREIGN KEY (invited_user_id)
        REFERENCES users(user_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (invited_by)
        REFERENCES users(user_id)
        ON DELETE RESTRICT
) ENGINE=InnoDB;
