-- Smart Campus Resource Booking System - safe, re-runnable schema setup
-- This script never drops existing tables or booking/resource records.
-- Run from MySQL Workbench, or: mysql -u root -p < database/schema.sql

CREATE DATABASE IF NOT EXISTS smart_campus
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smart_campus;

-- Base users table for new installations. On an existing installation this
-- statement leaves current rows untouched; the migration below adds columns.
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  role ENUM('Student','Faculty','Admin') NOT NULL DEFAULT 'Student',
  account_status ENUM('Pending','Approved','Rejected','Suspended') NOT NULL DEFAULT 'Pending',
  student_or_employee_id VARCHAR(60) NULL,
  department VARCHAR(100) NULL,
  year_of_study VARCHAR(30) NULL,
  designation VARCHAR(100) NULL,
  rejection_reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Add columns safely to the original project users table without removing rows.
DROP PROCEDURE IF EXISTS ensure_user_column;
DELIMITER $$
CREATE PROCEDURE ensure_user_column(IN column_name_value VARCHAR(64), IN column_definition_value TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = column_name_value
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE users ADD COLUMN `', REPLACE(column_name_value, '`', '``'), '` ', column_definition_value);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;

CALL ensure_user_column('password_hash', 'VARCHAR(255) NULL');
CALL ensure_user_column('account_status', 'ENUM(''Pending'',''Approved'',''Rejected'',''Suspended'') NOT NULL DEFAULT ''Pending''');
CALL ensure_user_column('student_or_employee_id', 'VARCHAR(60) NULL');
CALL ensure_user_column('department', 'VARCHAR(100) NULL');
CALL ensure_user_column('year_of_study', 'VARCHAR(30) NULL');
CALL ensure_user_column('designation', 'VARCHAR(100) NULL');
CALL ensure_user_column('rejection_reason', 'VARCHAR(500) NULL');
CALL ensure_user_column('updated_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
DROP PROCEDURE IF EXISTS ensure_user_column;

-- The original schema did not have unique student/employee IDs. This index
-- permits multiple NULL values for older rows while enforcing new registrations.
DROP PROCEDURE IF EXISTS ensure_user_index;
DELIMITER $$
CREATE PROCEDURE ensure_user_index(IN index_name_value VARCHAR(64), IN index_definition_value TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = 'users' AND index_name = index_name_value
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE users ADD ', index_definition_value);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;
CALL ensure_user_index('uq_users_student_employee_id', 'UNIQUE INDEX uq_users_student_employee_id (student_or_employee_id)');
DROP PROCEDURE IF EXISTS ensure_user_index;

CREATE TABLE IF NOT EXISTS resources (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  category VARCHAR(100) NOT NULL,
  location VARCHAR(150) NOT NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  resource_type ENUM('AIB_DEPARTMENT','SHARED_CAMPUS') NOT NULL DEFAULT 'SHARED_CAMPUS'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  resource_id INT UNSIGNED NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  purpose VARCHAR(255) NOT NULL,
  status ENUM('Pending','Confirmed','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
  resource_type_at_booking ENUM('AIB_DEPARTMENT','SHARED_CAMPUS') NOT NULL DEFAULT 'SHARED_CAMPUS',
  required_permission_authority ENUM('HOD','Principal') NULL,
  rejection_reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_resource FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE,
  CONSTRAINT chk_booking_time CHECK (end_time > start_time),
  INDEX idx_resource_date (resource_id, booking_date)
) ENGINE=InnoDB;



-- Booking approval and permission-letter support. The ALTER statements are
-- intentionally repeatable so existing installations can run schema.sql again.
DROP PROCEDURE IF EXISTS ensure_booking_column;
DELIMITER $$
CREATE PROCEDURE ensure_booking_column(IN table_name_value VARCHAR(64), IN column_name_value VARCHAR(64), IN column_definition_value TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = table_name_value AND column_name = column_name_value
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', REPLACE(table_name_value, '`', '``'), '` ADD COLUMN `', REPLACE(column_name_value, '`', '``'), '` ', column_definition_value);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;
CALL ensure_booking_column('resources', 'resource_type', 'ENUM(''AIB_DEPARTMENT'',''SHARED_CAMPUS'') NOT NULL DEFAULT ''SHARED_CAMPUS''');
CALL ensure_booking_column('bookings', 'rejection_reason', 'VARCHAR(500) NULL');
CALL ensure_booking_column('bookings', 'resource_type_at_booking', 'ENUM(''AIB_DEPARTMENT'',''SHARED_CAMPUS'') NOT NULL DEFAULT ''SHARED_CAMPUS''');
CALL ensure_booking_column('bookings', 'required_permission_authority', 'ENUM(''HOD'',''Principal'') NULL');
DROP PROCEDURE IF EXISTS ensure_booking_column;

-- The original resource category ENUM was too restrictive for campus spaces.
ALTER TABLE resources MODIFY category VARCHAR(100) NOT NULL;
-- Preserve legacy confirmed reservations while introducing the approval queue.
ALTER TABLE bookings MODIFY status ENUM('Pending','Confirmed','Rejected','Cancelled') NOT NULL DEFAULT 'Pending';

CREATE TABLE IF NOT EXISTS booking_permission_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  storage_filename VARCHAR(100) NOT NULL UNIQUE,
  file_format ENUM('PDF','PNG','DOCX') NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  required_authority ENUM('HOD','Principal') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_permission_document_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_permission_document_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_permission_document_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking_approval_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  admin_id INT UNSIGNED NOT NULL,
  previous_status ENUM('Pending','Confirmed','Rejected','Cancelled') NOT NULL,
  new_status ENUM('Confirmed','Rejected','Cancelled') NOT NULL,
  reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_history_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_history_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_booking_history_created (created_at),
  INDEX idx_booking_history_booking (booking_id)
) ENGINE=InnoDB;

-- Add the shared campus facilities requested by the institution. Location and
-- capacity remain explicitly unconfigured rather than inventing campus facts.
INSERT IGNORE INTO resources (name, category, location, capacity, is_available, resource_type) VALUES
  ('SJB Room', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Auditorium', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Library', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Quadrangle', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Cricket Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Volleyball Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Basketball Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS');

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_session_expiry (expires_at),
  INDEX idx_session_user (user_id)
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
  INDEX idx_approval_created (created_at),
  INDEX idx_approval_account (account_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_password_reset_expiry (expires_at),
  INDEX idx_password_reset_user (user_id)
) ENGINE=InnoDB;

-- Seed only campus resources. Existing resources and all bookings are preserved.
INSERT IGNORE INTO resources (name, category, location, capacity, is_available) VALUES
  ('Computer Lab 1', 'Computer Lab', 'CS Block, Floor 2', 60, TRUE),
  ('Computer Lab 2', 'Computer Lab', 'CS Block, Floor 3', 40, TRUE),
  ('Seminar Hall A', 'Seminar Hall', 'Main Building, Ground', 200, TRUE),
  ('Seminar Hall B', 'Seminar Hall', 'Main Building, Floor 1', 120, TRUE),
  ('Classroom 101', 'Classroom', 'Academic Block, Floor 1', 60, TRUE),
  ('Classroom 204', 'Classroom', 'Academic Block, Floor 2', 50, TRUE),
  ('Projector - Epson X1', 'Projector', 'Equipment Store', 1, TRUE),
  ('Projector - BenQ W2', 'Projector', 'Equipment Store', 1, TRUE),
  ('Portable PA System', 'Equipment', 'Equipment Store', 1, FALSE);
