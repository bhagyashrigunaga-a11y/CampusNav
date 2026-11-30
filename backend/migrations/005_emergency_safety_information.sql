-- Additive migration: preserve existing campus nodes and add no emergency records.
SET @assembly_zone_column_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'nodes'
    AND COLUMN_NAME = 'assembly_zone'
);

SET @assembly_zone_ddl = IF(
  @assembly_zone_column_exists = 0,
  'ALTER TABLE nodes ADD COLUMN assembly_zone VARCHAR(150) NULL AFTER description',
  'SELECT 1'
);
PREPARE add_assembly_zone_column FROM @assembly_zone_ddl;
EXECUTE add_assembly_zone_column;
DEALLOCATE PREPARE add_assembly_zone_column;

CREATE TABLE IF NOT EXISTS emergency_hotlines (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
