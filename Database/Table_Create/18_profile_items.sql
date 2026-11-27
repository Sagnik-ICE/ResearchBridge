CREATE TABLE IF NOT EXISTS profile_items (
    item_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    item_type ENUM('publication','project','achievement','other') NOT NULL,
    title VARCHAR(250) NOT NULL,
    description TEXT NULL,
    visit_url VARCHAR(1000) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,
    INDEX idx_profile_items_user (user_id,item_type)
) ENGINE=InnoDB;
