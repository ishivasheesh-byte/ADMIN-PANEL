-- ============================================
-- TORKK DB SEED
-- Realistic sample data matching the mobile-app schema.
-- Run inside torkk_db after applying torkk_db_ddl.sql.
-- ============================================

-- ─── Users (Customers) ─────────────────────
INSERT INTO users (phone, full_name, gender, email, dob, aadhaar_number, current_latitude, current_longitude, current_location_address, has_biometric, biometric_type, created_at) VALUES
('8310501036', 'Arihant Kochar', 'Male', 'arihant@example.com', '1995-04-12', '123412341234', 14.4633, 75.9237, 'MCC B Block, Davangere', TRUE, 'fingerprint', NOW() - INTERVAL '90 days'),
('9876543210', 'Priya Sharma', 'Female', 'priya@example.com', '1998-08-21', '223344556677', 14.4673, 75.9287, 'PJ Extension, Davangere', TRUE, 'face', NOW() - INTERVAL '60 days'),
('9743446504', 'Rahul Kumar', 'Male', 'rahul@example.com', '1993-01-30', '334455667788', 14.4653, 75.9257, 'Kondajji Road, Davangere', FALSE, NULL, NOW() - INTERVAL '45 days'),
('8765432109', 'Sneha Patel', 'Female', 'sneha@example.com', '2000-11-05', '445566778899', 14.4693, 75.9307, 'SS Layout, Davangere', TRUE, 'fingerprint', NOW() - INTERVAL '30 days'),
('9876545896', 'Vikram Singh', 'Male', 'vikram@example.com', '1990-06-17', '556677889900', 14.4713, 75.9327, 'Shamanur Road, Davangere', FALSE, NULL, NOW() - INTERVAL '20 days')
ON CONFLICT (phone) DO NOTHING;

-- ─── Customer Wallets ──────────────────────
INSERT INTO customer_wallets (customer_phone, balance, updated_at, created_at) VALUES
('8310501036', 500.00, NOW(), NOW()),
('9876543210', 250.00, NOW(), NOW()),
('9743446504', 1000.00, NOW(), NOW()),
('8765432109', 75.00, NOW(), NOW()),
('9876545896', 320.00, NOW(), NOW())
ON CONFLICT (customer_phone) DO NOTHING;

-- ─── Customer Wallet Transactions ──────────
INSERT INTO customer_wallet_transactions (customer_phone, type, amount, balance_after, description, razorpay_payment_id, status, created_at) VALUES
('8310501036', 'credit', 500.00, 500.00, 'Added ₹500 via Razorpay', 'pay_mock001', 'completed', NOW() - INTERVAL '10 days'),
('9876543210', 'credit', 250.00, 250.00, 'Added ₹250 via Razorpay', 'pay_mock002', 'completed', NOW() - INTERVAL '8 days'),
('9743446504', 'credit', 1000.00, 1000.00, 'Added ₹1000 via Razorpay', 'pay_mock003', 'completed', NOW() - INTERVAL '5 days'),
('8765432109', 'credit', 75.00, 75.00, 'Added ₹75 via Razorpay', 'pay_mock004', 'completed', NOW() - INTERVAL '3 days'),
('9876545896', 'credit', 320.00, 320.00, 'Added ₹320 via Razorpay', 'pay_mock005', 'completed', NOW() - INTERVAL '1 day');

-- ─── Drivers ───────────────────────────────
INSERT INTO drivers (full_name, phone, email, gender, dob, aadhaar_number, driving_licence_number, rc_number, profile_photo_url, is_verified, rating, is_active, vehicle_type, is_online, created_at) VALUES
('Rajesh Kumar', '9876543211', 'rajesh.driver@torkk.com', 'Male', '1990-05-15', '123456789012', 'DL1234567890', 'RC1234567890', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rajesh', TRUE, 4.8, TRUE, 'cab', TRUE, NOW() - INTERVAL '120 days'),
('Amit Patel', '9876543212', 'amit.driver@torkk.com', 'Male', '1988-08-22', '123456789013', 'DL1234567891', 'RC1234567891', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Amit', TRUE, 4.9, TRUE, 'cab', TRUE, NOW() - INTERVAL '110 days'),
('Sunita Devi', '9876543213', 'sunita.driver@torkk.com', 'Female', '1992-03-10', '123456789014', 'DL1234567892', 'RC1234567892', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sunita', TRUE, 5.0, TRUE, 'auto', TRUE, NOW() - INTERVAL '100 days'),
('Mohammed Ali', '9876543214', 'ali.driver@torkk.com', 'Male', '1985-12-05', '123456789015', 'DL1234567893', 'RC1234567893', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Ali', TRUE, 4.7, TRUE, 'auto', FALSE, NOW() - INTERVAL '90 days'),
('Lakshmi Naidu', '9876543215', 'lakshmi.driver@torkk.com', 'Female', '1995-07-18', '123456789016', 'DL1234567894', 'RC1234567894', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Lakshmi', TRUE, 4.9, TRUE, 'bike', FALSE, NOW() - INTERVAL '80 days'),
('Karan Verma', '9876543216', 'karan.driver@torkk.com', 'Male', '1991-09-09', '123456789017', 'DL1234567895', 'RC1234567895', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Karan', FALSE, 4.0, TRUE, 'cab', FALSE, NOW() - INTERVAL '10 days'),
('Neha Joshi', '9876543217', 'neha.driver@torkk.com', 'Female', '1996-02-14', '123456789018', 'DL1234567896', 'RC1234567896', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Neha', FALSE, 4.0, TRUE, 'bike', FALSE, NOW() - INTERVAL '5 days')
ON CONFLICT (phone) DO NOTHING;

-- ─── Vehicles ──────────────────────────────
INSERT INTO vehicles (driver_id, vehicle_type, plate_number, model) VALUES
(1, 'cab', 'KA01AB1234', 'Maruti Swift Dzire'),
(2, 'cab', 'KA02CD5678', 'Hyundai i10'),
(3, 'auto', 'KA03EF9012', 'Bajaj RE Auto'),
(4, 'auto', 'KA04GH3456', 'Piaggio Ape'),
(5, 'bike', 'KA05IJ7890', 'Honda Activa'),
(6, 'cab', 'KA06KL1122', 'Toyota Etios')
ON CONFLICT (plate_number) DO NOTHING;

-- ─── Driver Locations (live GPS) ───────────
INSERT INTO driver_locations (driver_id, latitude, longitude, updated_at) VALUES
(1, 14.4633, 75.9237, NOW() - INTERVAL '2 minutes'),
(2, 14.4673, 75.9287, NOW() - INTERVAL '1 minute'),
(3, 14.4693, 75.9307, NOW() - INTERVAL '3 minutes'),
(4, 14.4713, 75.9327, NOW() - INTERVAL '10 minutes'),
(5, 14.4653, 75.9257, NOW() - INTERVAL '15 minutes')
ON CONFLICT (driver_id) DO UPDATE SET
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude,
    updated_at = EXCLUDED.updated_at;

-- ─── Driver Wallets ────────────────────────
INSERT INTO driver_wallets (driver_id, balance, total_earnings, last_settled_at) VALUES
(1, 2500.00, 15000.00, NOW() - INTERVAL '7 days'),
(2, 3200.00, 22000.00, NOW() - INTERVAL '7 days'),
(3, 1800.00, 8500.00, NOW() - INTERVAL '7 days'),
(4, 2900.00, 18000.00, NOW() - INTERVAL '7 days'),
(5, 2100.00, 12000.00, NOW() - INTERVAL '7 days'),
(6, 0.00, 0.00, NULL)
ON CONFLICT (driver_id) DO NOTHING;

-- ─── Driver Documents (KYC) ────────────────
INSERT INTO driver_documents (driver_id, doc_type, extracted_data, verification_status, uploaded_at) VALUES
(1, 'AADHAAR', '{"name": "Rajesh Kumar", "aadhaar": "123456789012"}', 'APPROVED', NOW() - INTERVAL '110 days'),
(1, 'DRIVING_LICENCE', '{"dl_number": "DL1234567890"}', 'APPROVED', NOW() - INTERVAL '110 days'),
(2, 'AADHAAR', '{"name": "Amit Patel", "aadhaar": "123456789013"}', 'APPROVED', NOW() - INTERVAL '100 days'),
(2, 'DRIVING_LICENCE', '{"dl_number": "DL1234567891"}', 'APPROVED', NOW() - INTERVAL '100 days'),
(3, 'AADHAAR', '{"name": "Sunita Devi", "aadhaar": "123456789014"}', 'APPROVED', NOW() - INTERVAL '90 days'),
(3, 'DRIVING_LICENCE', '{"dl_number": "DL1234567892"}', 'APPROVED', NOW() - INTERVAL '90 days'),
(6, 'AADHAAR', '{"name": "Karan Verma", "aadhaar": "123456789017"}', 'PENDING', NOW() - INTERVAL '9 days'),
(6, 'DRIVING_LICENCE', '{"dl_number": "DL1234567895"}', 'PENDING', NOW() - INTERVAL '9 days'),
(7, 'AADHAAR', '{"name": "Neha Joshi", "aadhaar": "123456789018"}', 'PENDING', NOW() - INTERVAL '4 days');

-- ─── Rides (Completed) ─────────────────────
INSERT INTO rides (customer_phone, driver_id, pickup_lat, pickup_lng, pickup_address, drop_lat, drop_lng, drop_address, vehicle_type, distance_km, estimated_fare, driver_earnings, status, transaction_id, upi_id, payment_method, is_picked_up, is_dropped, male_passengers, female_passengers, created_at) VALUES
('8310501036', 1, 14.4633, 75.9237, 'MCC B Block, Davangere', 14.4693, 75.9307, 'Saraswathipuram, Davangere', 'cab', 5.2, 120.00, 96.00, 'completed', 'TXN10001', 'upi://pay', 'upi', 1, 1, 1, 0, NOW() - INTERVAL '2 hours'),
('9876543210', 2, 14.4673, 75.9287, 'PJ Extension, Davangere', 14.4733, 75.9347, 'Vidyanagar, Davangere', 'cab', 3.5, 45.00, 36.00, 'completed', 'TXN10002', 'upi://pay', 'upi', 1, 1, 0, 1, NOW() - INTERVAL '3 hours'),
('9743446504', 3, 14.4653, 75.9257, 'Kondajji Road, Davangere', 14.4713, 75.9327, 'Bathi Bus Stand, Davangere', 'auto', 4.1, 55.00, 44.00, 'completed', 'TXN10003', 'cash', 'cash', 1, 1, 1, 0, NOW() - INTERVAL '1 hour'),
('8765432109', 4, 14.4693, 75.9307, 'SS Layout, Davangere', 14.4753, 75.9367, 'University of Davangere, Davangere', 'auto', 6.0, 150.00, 120.00, 'completed', 'TXN10004', 'upi://pay', 'upi', 1, 1, 2, 1, NOW() - INTERVAL '4 hours'),
('9876545896', 5, 14.4713, 75.9327, 'Shamanur Road, Davangere', 14.4643, 75.9247, 'City Hospital, Davangere', 'bike', 2.5, 80.00, 64.00, 'completed', 'TXN10005', 'cash', 'cash', 1, 1, 1, 0, NOW() - INTERVAL '30 minutes'),
('8310501036', 1, 14.4633, 75.9237, 'City Market, Davangere', 14.4723, 75.9357, 'Kuvempu Nagar, Davangere', 'cab', 4.0, 95.00, 76.00, 'completed', 'TXN10006', 'upi://pay', 'upi', 1, 1, 0, 2, NOW() - INTERVAL '1 day'),
('9876543210', 2, 14.4673, 75.9287, 'Savalanga Road, Davangere', 14.4663, 75.9267, 'Avenue Road, Davangere', 'cab', 2.1, 40.00, 32.00, 'completed', 'TXN10007', 'cash', 'cash', 1, 1, 1, 1, NOW() - INTERVAL '2 days');

-- ─── Rides (In Progress / Requested) ───────
INSERT INTO rides (customer_phone, driver_id, pickup_lat, pickup_lng, pickup_address, drop_lat, drop_lng, drop_address, vehicle_type, distance_km, estimated_fare, status, pickup_otp, payment_method, is_picked_up, is_dropped, male_passengers, female_passengers, created_at) VALUES
('8310501036', 1, 14.4633, 75.9237, 'Railway Station, Davangere', 14.4693, 75.9307, 'Bus Stand, Davangere', 'auto', 3.8, 50.00, 'in_progress', '4821', 'cash', 1, 0, 1, 0, NOW() - INTERVAL '15 minutes'),
('9876543210', 2, 14.4673, 75.9287, 'JP Nagar, Davangere', 14.4733, 75.9347, 'Mall Road, Davangere', 'cab', 5.5, 130.00, 'accepted', '7392', 'upi', 0, 0, 2, 1, NOW() - INTERVAL '8 minutes'),
('9743446504', NULL, 14.4653, 75.9257, 'K H Road, Davangere', 14.4743, 75.9367, 'APMC Yard, Davangere', 'auto', 3.2, 48.00, 'requested', NULL, 'cash', 0, 0, 1, 0, NOW() - INTERVAL '2 minutes'),
('8765432109', NULL, 14.4693, 75.9307, 'Mandipet, Davangere', 14.4773, 75.9407, 'Hampankatta, Davangere', 'cab', 7.0, 175.00, 'requested', NULL, 'upi', 0, 0, 1, 1, NOW() - INTERVAL '5 minutes'),
('9876545896', 3, 14.4713, 75.9327, 'Nrupatunga Road, Davangere', 14.4683, 75.9287, 'Vasantha Nagar, Davangere', 'bike', 2.8, 40.00, 'cancelled', NULL, 'cash', 0, 0, 1, 0, NOW() - INTERVAL '1 day');

-- ─── SOS Events ────────────────────────────
INSERT INTO sos_events (ride_id, customer_phone, lat, lng, status, created_at) VALUES
(NULL, '9876543210', 14.4673, 75.9287, 'resolved', NOW() - INTERVAL '3 days'),
(8, '8310501036', 14.4633, 75.9237, 'active', NOW() - INTERVAL '1 minute');

-- ─── Emergency Contacts ────────────────────
INSERT INTO emergency_contacts (customer_phone, contact_phone, contact_name, created_at) VALUES
('8310501036', '9876543220', 'Ramesh Kochar (Father)', NOW()),
('8310501036', '9876543221', 'Sunita Kochar (Mother)', NOW()),
('9876543210', '9876543222', 'Rajesh Sharma (Husband)', NOW()),
('9743446504', '9876543223', 'Kavita Kumar (Sister)', NOW())
ON CONFLICT (customer_phone, contact_phone) DO NOTHING;
