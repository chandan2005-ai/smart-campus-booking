-- Smart Campus authentication and account-approval migration.
-- Run this after selecting the existing smart_campus database.
-- Safe to rerun: this file only adds missing columns/indexes and creates missing tables.
-- It does not drop users, resources, bookings, or existing records.
USE smart_campus;

DROP PROCEDURE IF EXISTS ensure_auth_column;
DELIMITER $$
CREATE PROCEDURE ensure_auth_column(IN column_name_value VARCHAR(64), IN column_definition_value TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = column_name_value) THEN
    SET @ddl = CONCAT('ALTER TABLE users ADD COLUMN `', column_name_value, '` ', column_definition_value);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;
CALL ensure_auth_column('password_hash', 'VARCHAR(255) NULL');
CALL ensure_auth_column('account_status', 'ENUM(''Pending'',''Approved'',''Rejected'',''Suspended'') NOT NULL DEFAULT ''Pending''');
CALL ensure_auth_column('student_or_employee_id', 'VARCHAR(60) NULL');
CALL ensure_auth_column('department', 'VARCHAR(100) NULL');
CALL ensure_auth_column('year_of_study', 'VARCHAR(30) NULL');
CALL ensure_auth_column('designation', 'VARCHAR(100) NULL');
CALL ensure_auth_column('rejection_reason', 'VARCHAR(500) NULL');
CALL ensure_auth_column('updated_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
DROP PROCEDURE IF EXISTS ensure_auth_column;

DROP PROCEDURE IF EXISTS ensure_auth_index;
DELIMITER $$
CREATE PROCEDURE ensure_auth_index(IN index_name_value VARCHAR(64), IN index_definition_value TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'users' AND index_name = index_name_value) THEN
    SET @ddl = CONCAT('ALTER TABLE users ADD ', index_definition_value);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;
CALL ensure_auth_index('uq_users_student_employee_id', 'UNIQUE INDEX uq_users_student_employee_id (student_or_employee_id)');
DROP PROCEDURE IF EXISTS ensure_auth_index;

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_session_expiry (expires_at), INDEX idx_session_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_approval_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_id INT UNSIGNED NOT NULL,
  admin_id INT UNSIGNED NOT NULL,
  previous_status ENUM('Pending','Approved','Rejected','Suspended') NOT NULL,
  new_status ENUM('Pending','Approved','Rejected','Suspended') NOT NULL,
  reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_approval_account FOREIGN KEY (account_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_approval_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_approval_created (created_at), INDEX idx_approval_account (account_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_password_reset_expiry (expires_at), INDEX idx_password_reset_user (user_id)
) ENGINE=InnoDB;
