-- Smart Campus booking approval and permission-letter migration.
-- Back up the database before applying. This migration is re-runnable and
-- preserves existing booking rows and their Confirmed statuses.
USE smart_campus;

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

ALTER TABLE resources MODIFY category VARCHAR(100) NOT NULL;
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

INSERT IGNORE INTO resources (name, category, location, capacity, is_available, resource_type) VALUES
  ('SJB Room', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Auditorium', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Library', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Quadrangle', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Cricket Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Volleyball Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS'),
  ('Basketball Ground', 'Shared Campus Facility', 'To be configured', 0, FALSE, 'SHARED_CAMPUS');
