CREATE DATABASE IF NOT EXISTS islamic_graduation
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE islamic_graduation;

CREATE TABLE IF NOT EXISTS access_codes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  selector CHAR(12) NOT NULL UNIQUE,
  code_hash VARCHAR(255) NOT NULL,
  label VARCHAR(120) NOT NULL DEFAULT 'Guest',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at DATETIME NULL,
  max_uses INT UNSIGNED NULL,
  uses_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS access_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  access_code_id BIGINT UNSIGNED NULL,
  event_type ENUM('access_granted', 'access_denied') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_access_events_created (created_at),
  CONSTRAINT fk_event_code
    FOREIGN KEY (access_code_id)
    REFERENCES access_codes(id)
    ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS photos (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Walimatul Qur’an',
  preview_path VARCHAR(500) NOT NULL,
  original_path VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);





/*CREATE USER 'gallery_app'@'localhost'
IDENTIFIED BY 'walimat@2026';

GRANT SELECT, INSERT, UPDATE
ON islamic_graduation.access_codes
TO 'gallery_app'@'localhost';

GRANT SELECT, INSERT
ON islamic_graduation.access_events
TO 'gallery_app'@'localhost';

GRANT SELECT
ON islamic_graduation.photos
TO 'gallery_app'@'localhost';

FLUSH PRIVILEGES;*/