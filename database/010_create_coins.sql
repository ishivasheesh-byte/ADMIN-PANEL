-- Coins foundation. Additive and idempotent; no settlement tables are changed.

CREATE TABLE IF NOT EXISTS coin_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  min_lifetime_earned BIGINT NOT NULL CHECK (min_lifetime_earned >= 0),
  max_lifetime_earned BIGINT,
  benefits JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (max_lifetime_earned IS NULL OR max_lifetime_earned >= min_lifetime_earned)
);

CREATE TABLE IF NOT EXISTS coin_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  driver_id INTEGER REFERENCES drivers(id) ON DELETE RESTRICT,
  level_id UUID REFERENCES coin_levels(id) ON DELETE RESTRICT,
  current_balance BIGINT NOT NULL DEFAULT 0 CHECK (current_balance >= 0),
  lifetime_earned BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
  lifetime_redeemed BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_redeemed >= 0),
  lifetime_expired BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_expired >= 0),
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'blocked', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((customer_id IS NOT NULL)::int + (driver_id IS NOT NULL)::int = 1)
);

CREATE TABLE IF NOT EXISTS coin_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  event_key VARCHAR(120) NOT NULL,
  audience VARCHAR(16) NOT NULL CHECK (audience IN ('customer', 'driver', 'both')),
  fixed_coin_amount BIGINT NOT NULL CHECK (fixed_coin_amount > 0),
  daily_limit BIGINT CHECK (daily_limit IS NULL OR daily_limit >= 0),
  monthly_limit BIGINT CHECK (monthly_limit IS NULL OR monthly_limit >= 0),
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  priority INTEGER NOT NULL DEFAULT 0,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until > valid_from)
);

CREATE TABLE IF NOT EXISTS coin_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  audience VARCHAR(16) NOT NULL CHECK (audience IN ('customer', 'driver', 'both')),
  coin_cost BIGINT NOT NULL CHECK (coin_cost > 0),
  eligibility JSONB NOT NULL DEFAULT '{}'::jsonb,
  inventory_cap BIGINT CHECK (inventory_cap IS NULL OR inventory_cap >= 0),
  inventory_issued BIGINT NOT NULL DEFAULT 0 CHECK (inventory_issued >= 0),
  validity JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (inventory_cap IS NULL OR inventory_issued <= inventory_cap)
);

CREATE TABLE IF NOT EXISTS coin_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  redemption_key VARCHAR(120) NOT NULL UNIQUE,
  account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE RESTRICT,
  reward_id UUID NOT NULL REFERENCES coin_rewards(id) ON DELETE RESTRICT,
  requested_amount BIGINT NOT NULL CHECK (requested_amount > 0),
  requester_type VARCHAR(32) NOT NULL,
  requester_id TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'rejected', 'fulfilled', 'cancelled', 'failed')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by_type VARCHAR(32),
  reviewed_by_id TEXT,
  rejection_reason TEXT,
  rejected_at TIMESTAMPTZ,
  fulfilled_at TIMESTAMPTZ,
  fulfilled_by_type VARCHAR(32),
  fulfilled_by_id TEXT,
  fulfillment_reference TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coin_reward_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key VARCHAR(160) NOT NULL UNIQUE,
  event_type VARCHAR(120) NOT NULL,
  source_reference_type VARCHAR(64) NOT NULL,
  source_reference_id TEXT NOT NULL,
  account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE RESTRICT,
  rule_id UUID REFERENCES coin_rules(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'eligible', 'applied', 'rejected', 'expired')),
  requested_amount BIGINT NOT NULL CHECK (requested_amount >= 0),
  applied_amount BIGINT NOT NULL DEFAULT 0 CHECK (applied_amount >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (applied_amount <= requested_amount)
);

CREATE TABLE IF NOT EXISTS coin_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE RESTRICT,
  event_key VARCHAR(160) NOT NULL UNIQUE,
  entry_type VARCHAR(24) NOT NULL CHECK (
    entry_type IN ('CREDIT', 'DEBIT', 'REDEMPTION', 'EXPIRY', 'REVERSAL', 'ADMIN_ADJUSTMENT')
  ),
  amount BIGINT NOT NULL CHECK (amount > 0),
  signed_delta BIGINT NOT NULL CHECK (signed_delta <> 0),
  balance_before BIGINT NOT NULL CHECK (balance_before >= 0),
  balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
  source VARCHAR(64) NOT NULL,
  reference_type VARCHAR(64) NOT NULL,
  reference_id TEXT NOT NULL,
  actor_type VARCHAR(32) NOT NULL,
  actor_id TEXT NOT NULL,
  rule_id UUID REFERENCES coin_rules(id) ON DELETE SET NULL,
  reward_id UUID REFERENCES coin_rewards(id) ON DELETE SET NULL,
  redemption_id UUID REFERENCES coin_redemptions(id) ON DELETE SET NULL,
  reversal_of_id UUID REFERENCES coin_ledger(id) ON DELETE RESTRICT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (balance_after = balance_before + signed_delta),
  CHECK (
    (entry_type IN ('CREDIT', 'REVERSAL') AND signed_delta > 0)
    OR (entry_type IN ('DEBIT', 'REDEMPTION', 'EXPIRY') AND signed_delta < 0)
    OR entry_type = 'ADMIN_ADJUSTMENT'
  ),
  CHECK (entry_type <> 'REDEMPTION' OR redemption_id IS NOT NULL),
  CHECK (entry_type <> 'REVERSAL' OR reversal_of_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_coin_accounts_customer
  ON coin_accounts(customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_coin_accounts_driver
  ON coin_accounts(driver_id) WHERE driver_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_coin_accounts_level_status
  ON coin_accounts(level_id, status);
CREATE INDEX IF NOT EXISTS idx_coin_ledger_account_created
  ON coin_ledger(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_ledger_reference
  ON coin_ledger(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_coin_ledger_event_key
  ON coin_ledger(event_key);
CREATE INDEX IF NOT EXISTS idx_coin_ledger_event_type
  ON coin_ledger(entry_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_rules_enabled_priority
  ON coin_rules(is_enabled, priority DESC, valid_from);
CREATE INDEX IF NOT EXISTS idx_coin_levels_threshold
  ON coin_levels(min_lifetime_earned);
CREATE INDEX IF NOT EXISTS idx_coin_rewards_status
  ON coin_rewards(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_redemptions_account_created
  ON coin_redemptions(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_redemptions_status
  ON coin_redemptions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_reward_events_account_created
  ON coin_reward_events(account_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_reward_events_source
  ON coin_reward_events(source_reference_type, source_reference_id);
CREATE INDEX IF NOT EXISTS idx_coin_reward_events_event_key
  ON coin_reward_events(event_key);

CREATE OR REPLACE FUNCTION prevent_coin_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'coin_ledger is immutable';
END;
$$;

DROP TRIGGER IF EXISTS trg_coin_ledger_immutable ON coin_ledger;
CREATE TRIGGER trg_coin_ledger_immutable
BEFORE UPDATE OR DELETE ON coin_ledger
FOR EACH ROW EXECUTE FUNCTION prevent_coin_ledger_mutation();
