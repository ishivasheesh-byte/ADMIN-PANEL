-- Add the driver PAN field expected by the admin API and profile UI.
-- Existing driver records remain unchanged; PostgreSQL permits multiple NULLs
-- in this unique column until a PAN is provided.
ALTER TABLE drivers
  ADD COLUMN IF NOT EXISTS pan_number VARCHAR(20);

CREATE UNIQUE INDEX IF NOT EXISTS drivers_pan_number_key
  ON drivers (pan_number);

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS insurance_provider VARCHAR(120),
  ADD COLUMN IF NOT EXISTS insurance_policy_number VARCHAR(80),
  ADD COLUMN IF NOT EXISTS insurance_expiry_date DATE;
