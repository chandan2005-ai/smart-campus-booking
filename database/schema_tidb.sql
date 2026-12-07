-- Smart Campus Booking: fresh-install schema for TiDB Cloud Starter (MySQL-compatible).
-- Run this in the TiDB SQL Editor. This script is for a NEW database; do not use it
-- over an existing production database containing records.

CREATE DATABASE IF NOT EXISTS smart_campus CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smart_campus;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NULL,
  role ENUM('Student','Faculty','Admin') NOT NULL DEFAULT 'Student',
  account_status ENUM('Pending','Approved','Rejected','Suspended') NOT NULL DEFAULT 'Pending',
  student_or_employee_id VARCHAR(60) NULL,
  department VARCHAR(100) NULL,
  year_of_study VARCHAR(30) NULL,
  designation VARCHAR(100) NULL,
  rejection_reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_student_employee_id (student_or_employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS resources (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(100) NOT NULL,
  location VARCHAR(150) NOT NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  resource_type ENUM('AIB_DEPARTMENT','SHARED_CAMPUS') NOT NULL DEFAULT 'SHARED_CAMPUS',
  UNIQUE KEY uq_resources_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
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
  KEY idx_resource_date (resource_id, booking_date),
  CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_resource FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking_permission_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  storage_filename VARCHAR(100) NOT NULL,
  file_format ENUM('PDF','PNG','DOCX') NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  required_authority ENUM('HOD','Principal') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_permission_document_booking (booking_id),
  UNIQUE KEY uq_permission_document_storage (storage_filename),
  KEY idx_permission_document_user (user_id),
  CONSTRAINT fk_permission_document_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_permission_document_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking_approval_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  admin_id INT UNSIGNED NOT NULL,
  previous_status ENUM('Pending','Confirmed','Rejected','Cancelled') NOT NULL,
  new_status ENUM('Confirmed','Rejected','Cancelled') NOT NULL,
  reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_booking_history_created (created_at),
  KEY idx_booking_history_booking (booking_id),
  CONSTRAINT fk_booking_history_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_history_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_sessions_token_hash (token_hash),
  KEY idx_session_expiry (expires_at),
  KEY idx_session_user (user_id),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_approval_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_id INT UNSIGNED NOT NULL,
  admin_id INT UNSIGNED NOT NULL,
  previous_status ENUM('Pending','Approved','Rejected','Suspended') NOT NULL,
  new_status ENUM('Pending','Approved','Rejected','Suspended') NOT NULL,
  reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_approval_created (created_at),
  KEY idx_approval_account (account_id),
  CONSTRAINT fk_approval_account FOREIGN KEY (account_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_approval_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_password_reset_token_hash (token_hash),
  KEY idx_password_reset_expiry (expires_at),
  KEY idx_password_reset_user (user_id),
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Seed resource entries once. Placeholder shared facilities must be configured
-- by an Admin with actual location/capacity before being made available.
INSERT IGNORE INTO resources (name, category, location, capacity, is_available, resource_type) VALUES
  ('SJB Room', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Auditorium', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Library', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Quadrangle', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Cricket Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Volleyball Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Basketball Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Computer Lab 1', 'Computer Lab', 'CS Block, Floor 2', 60, TRUE, 'SHARED_CAMPUS'),
  ('Computer Lab 2', 'Computer Lab', 'CS Block, Floor 3', 40, TRUE, 'SHARED_CAMPUS'),
  ('Seminar Hall A', 'Seminar Hall', 'Main Building, Ground', 200, TRUE, 'SHARED_CAMPUS'),
  ('Seminar Hall B', 'Seminar Hall', 'Main Building, Floor 1', 120, TRUE, 'SHARED_CAMPUS'),
  ('Classroom 101', 'Classroom', 'Academic Block, Floor 1', 60, TRUE, 'SHARED_CAMPUS'),
  ('Classroom 204', 'Classroom', 'Academic Block, Floor 2', 50, TRUE, 'SHARED_CAMPUS'),
  ('Projector - Epson X1', 'Projector', 'Equipment Store', 1, TRUE, 'SHARED_CAMPUS'),
  ('Projector - BenQ W2', 'Projector', 'Equipment Store', 1, TRUE, 'SHARED_CAMPUS'),
  ('Portable PA System', 'Equipment', 'Equipment Store', 1, FALSE, 'SHARED_CAMPUS');
