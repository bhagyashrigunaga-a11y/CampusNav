-- Additive migration: existing campus data is not changed.
CREATE TABLE IF NOT EXISTS qr_locations (
    id VARCHAR(100) PRIMARY KEY,
    location_type ENUM('block', 'floor', 'node') NOT NULL,
    location_id VARCHAR(50) NOT NULL,
    node_id VARCHAR(50) NOT NULL,
    label VARCHAR(120) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_qr_location (location_type, location_id),
    INDEX idx_qr_node (node_id),
    CONSTRAINT fk_qr_location_node
      FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE CASCADE
);
