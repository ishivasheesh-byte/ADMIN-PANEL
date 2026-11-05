-- ============================================
-- TORKK COMPLETE DATABASE SCHEMA
-- PostgreSQL Database Setup Script
-- ============================================

-- Drop existing tables (CAUTION: This will delete all data!)
-- Uncomment below lines if you want to start fresh
-- DROP TABLE IF EXISTS emergency_contacts CASCADE;
-- DROP TABLE IF EXISTS sos_events CASCADE;
-- DROP TABLE IF EXISTS rides CASCADE;
-- DROP TABLE IF EXISTS driver_wallets CASCADE;
-- DROP TABLE IF EXISTS driver_documents CASCADE;
-- DROP TABLE IF EXISTS driver_locations CASCADE;
-- DROP TABLE IF EXISTS vehicles CASCADE;
-- DROP TABLE IF EXISTS drivers CASCADE;
-- DROP TABLE IF EXISTS users CASCADE;

-- Add phone unique constraint if not exists
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'phone_unique') THEN 
        ALTER TABLE users ADD CONSTRAINT phone_unique UNIQUE (phone); 
    END IF; 
END $$;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- ============================================
-- TABLE: drivers
-- ============================================
CREATE TABLE IF NOT EXISTS drivers (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(100),
    phone VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(100),
    gender VARCHAR(20),
    dob VARCHAR(50),
    aadhaar_number VARCHAR(30) UNIQUE,
    pan_number VARCHAR(20) UNIQUE,
    driving_licence_number VARCHAR(50) UNIQUE,
    profile_photo_url TEXT,
    is_verified BOOLEAN DEFAULT FALSE,
    rating DECIMAL(2,1) DEFAULT 5.0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for drivers
CREATE INDEX IF NOT EXISTS idx_drivers_phone ON drivers(phone);
CREATE INDEX IF NOT EXISTS idx_drivers_verified ON drivers(is_verified);
CREATE INDEX IF NOT EXISTS idx_drivers_active ON drivers(is_active);

-- ============================================
-- TABLE: vehicles
-- ============================================
-- ============================================

-- Check all tables
SELECT 'users' as table_name, COUNT(*) as row_count FROM users
UNION ALL
SELECT 'drivers', COUNT(*) FROM drivers
UNION ALL
SELECT 'vehicles', COUNT(*) FROM vehicles
UNION ALL
SELECT 'driver_locations', COUNT(*) FROM driver_locations
UNION ALL
SELECT 'driver_wallets', COUNT(*) FROM driver_wallets
UNION ALL
SELECT 'rides', COUNT(*) FROM rides
UNION ALL
SELECT 'sos_events', COUNT(*) FROM sos_events
UNION ALL
SELECT 'emergency_contacts', COUNT(*) FROM emergency_contacts;

-- ============================================
-- USEFUL QUERIES FOR TESTING
-- ============================================

-- Get all active drivers with their current location
SELECT d.id, d.full_name, d.phone, d.rating, d.is_active,
       dl.latitude, dl.longitude, dl.updated_at
FROM drivers d
LEFT JOIN driver_locations dl ON d.id = dl.driver_id
WHERE d.is_active = TRUE AND d.is_verified = TRUE;

-- Get all completed rides with earnings
SELECT r.id, r.customer_phone, u.full_name as customer_name,
       d.full_name as driver_name, r.vehicle_type,
       r.pickup_address, r.drop_address,
       r.distance_km, r.estimated_fare, r.driver_earnings,
       r.male_passengers, r.female_passengers,
       r.is_picked_up, r.is_dropped, r.status,
       r.created_at
FROM rides r
LEFT JOIN users u ON r.customer_phone = u.phone
LEFT JOIN drivers d ON r.driver_id = d.id
WHERE r.status = 'completed'
ORDER BY r.created_at DESC;

-- Get driver wallet balances
SELECT d.full_name, d.phone, 
       dw.balance, dw.total_earnings, dw.last_settled_at
FROM drivers d
INNER JOIN driver_wallets dw ON d.id = dw.driver_id
ORDER BY dw.total_earnings DESC;

-- Get rides by status
SELECT status, COUNT(*) as count, SUM(estimated_fare) as total_fare
FROM rides
GROUP BY status;

-- Get passenger gender distribution by vehicle type
SELECT vehicle_type,
       SUM(male_passengers) as total_male,
       SUM(female_passengers) as total_female,
       COUNT(*) as total_rides
FROM rides
WHERE status = 'completed'
GROUP BY vehicle_type;

-- ============================================
-- END OF SCHEMA
-- ============================================
