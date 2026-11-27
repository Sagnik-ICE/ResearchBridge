CREATE TABLE IF NOT EXISTS users (
    user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    account_status ENUM('active','disabled') NOT NULL DEFAULT 'active',
    institution VARCHAR(180) NULL,
    department VARCHAR(180) NULL,
    academic_title VARCHAR(120) NULL,
    research_interests VARCHAR(400) NULL,
    phone VARCHAR(40) NULL,
    bio TEXT NULL,
    avatar_filename VARCHAR(100) NULL,
    session_version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
