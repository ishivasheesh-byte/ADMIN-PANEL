CREATE TABLE IF NOT EXISTS driver_bank_accounts (
  driver_id INTEGER PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE,
  account_holder_name VARCHAR(150) NOT NULL,
  bank_name VARCHAR(150),
  branch_name VARCHAR(150),
  account_number_ciphertext TEXT NOT NULL,
  account_number_iv VARCHAR(24) NOT NULL,
  account_number_auth_tag VARCHAR(32) NOT NULL,
  account_last4 VARCHAR(4) NOT NULL,
  ifsc_code VARCHAR(11) NOT NULL,
  account_type VARCHAR(20),
  verification_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT driver_bank_accounts_type_check
    CHECK (account_type IS NULL OR account_type IN ('savings', 'current', 'salary', 'other')),
  CONSTRAINT driver_bank_accounts_status_check
    CHECK (verification_status IN ('pending', 'verified', 'rejected'))
);

ALTER TABLE driver_bank_accounts
  ADD COLUMN IF NOT EXISTS branch_name VARCHAR(150);

CREATE INDEX IF NOT EXISTS idx_driver_bank_accounts_status
  ON driver_bank_accounts (verification_status);
