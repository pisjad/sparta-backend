-- Migration for Battlefield functionality
-- Creates necessary tables for caching and storing battlefield data

-- Create top_customer_cache table for caching top customer data
CREATE TABLE IF NOT EXISTS top_customer_cache (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cache_key VARCHAR(255) NOT NULL UNIQUE,
    data LONGTEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NULL,
    INDEX idx_cache_key (cache_key),
    INDEX idx_created_at (created_at),
    INDEX idx_expires_at (expires_at)
);

-- Create battlefield_cache table for general battlefield caching
CREATE TABLE IF NOT EXISTS battlefield_cache (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cache_key VARCHAR(255) NOT NULL UNIQUE,
    cache_type ENUM('revenue', 'odp', 'polygon', 'filters') NOT NULL,
    data LONGTEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NULL,
    INDEX idx_cache_key (cache_key),
    INDEX idx_cache_type (cache_type),
    INDEX idx_created_at (created_at),
    INDEX idx_expires_at (expires_at)
);

-- Add cleanup procedure for expired cache entries
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS CleanupExpiredCache()
BEGIN
    -- Clean up expired top_customer_cache entries
    DELETE FROM top_customer_cache 
    WHERE expires_at IS NOT NULL AND expires_at < NOW();
    
    -- Clean up expired battlefield_cache entries  
    DELETE FROM battlefield_cache 
    WHERE expires_at IS NOT NULL AND expires_at < NOW();
    
    -- Clean up old cache entries (older than 7 days)
    DELETE FROM top_customer_cache 
    WHERE created_at < DATE_SUB(NOW(), INTERVAL 7 DAY);
    
    DELETE FROM battlefield_cache 
    WHERE created_at < DATE_SUB(NOW(), INTERVAL 7 DAY);
END //
DELIMITER ;

-- Create event to automatically cleanup cache every day at 2 AM
-- Note: This requires EVENT_SCHEDULER to be enabled
-- SET GLOBAL event_scheduler = ON;

-- DROP EVENT IF EXISTS cleanup_battlefield_cache;
-- CREATE EVENT cleanup_battlefield_cache
-- ON SCHEDULE EVERY 1 DAY
-- STARTS (TIMESTAMP(CURRENT_DATE) + INTERVAL 1 DAY + INTERVAL 2 HOUR)
-- DO
--   CALL CleanupExpiredCache();

-- Create indexes for better performance on existing tables if they don't exist
-- These are just examples - adjust based on your actual table structure

-- Indexes for sto_telda_data table (if not already exist)
-- ALTER TABLE sto_telda_data ADD INDEX idx_new_regional (new_regional);
-- ALTER TABLE sto_telda_data ADD INDEX idx_new_witel (new_witel);  
-- ALTER TABLE sto_telda_data ADD INDEX idx_telkom_daerah (telkom_daerah);
-- ALTER TABLE sto_telda_data ADD INDEX idx_sto (sto);
-- ALTER TABLE sto_telda_data ADD INDEX idx_composite (new_regional, new_witel, telkom_daerah);

-- Indexes for odp_data table (if not already exist)
-- ALTER TABLE odp_data ADD INDEX idx_sto (STO);
-- ALTER TABLE odp_data ADD INDEX idx_status (STATUS);
-- ALTER TABLE odp_data ADD INDEX idx_coordinates (LATITUDE, LONGITUDE);

-- Grant necessary permissions for the application user
-- GRANT SELECT, INSERT, UPDATE, DELETE ON top_customer_cache TO 'sparta_user'@'%';
-- GRANT SELECT, INSERT, UPDATE, DELETE ON battlefield_cache TO 'sparta_user'@'%';
-- GRANT EXECUTE ON PROCEDURE CleanupExpiredCache TO 'sparta_user'@'%'; 