-- Coins foundation. Additive and idempotent; no settlement tables are changed.

CREATE TABLE IF NOT EXISTS coin_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  audience VARCHAR(16) NOT NULL DEFAULT 'both'
    CHECK (audience IN ('customer', 'driver', 'both')),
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

-- ─── 011 Specification Extensions ──────────────────────────────────────────

-- Manual Coin Adjustments (Section 8)
CREATE TABLE IF NOT EXISTS coin_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE RESTRICT,
  admin_id TEXT NOT NULL,
  admin_name VARCHAR(160),
  adjustment_type VARCHAR(16) NOT NULL CHECK (adjustment_type IN ('CREDIT', 'DEBIT')),
  amount BIGINT NOT NULL CHECK (amount > 0),
  signed_delta BIGINT NOT NULL CHECK (signed_delta <> 0),
  balance_before BIGINT NOT NULL CHECK (balance_before >= 0),
  balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
  reason VARCHAR(80) NOT NULL,
  admin_note TEXT NOT NULL,
  ledger_id UUID REFERENCES coin_ledger(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_adjustments_account ON coin_adjustments(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_adjustments_created ON coin_adjustments(created_at DESC);

-- Fraud & Abuse Management (Section 10)
CREATE TABLE IF NOT EXISTS coin_fraud_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,
  user_type VARCHAR(16) NOT NULL CHECK (user_type IN ('customer', 'driver')),
  user_id INTEGER NOT NULL,
  flag_type VARCHAR(80) NOT NULL,
  severity VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  description TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' 
    CHECK (status IN ('pending', 'investigating', 'frozen', 'reversed', 'resolved', 'dismissed')),
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_taken VARCHAR(64),
  resolved_by_id TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_fraud_flags_account ON coin_fraud_flags(account_id, status);
CREATE INDEX IF NOT EXISTS idx_coin_fraud_flags_status ON coin_fraud_flags(status, severity);

-- Ride + Parcel Match Reward (Section 9)
CREATE TABLE IF NOT EXISTS coin_match_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
  ride_id INTEGER,
  parcel_id INTEGER,
  route_summary TEXT NOT NULL DEFAULT 'Matched transit corridor',
  coins_awarded BIGINT NOT NULL DEFAULT 100,
  status VARCHAR(20) NOT NULL DEFAULT 'verified' CHECK (status IN ('pending', 'verified', 'awarded', 'reversed')),
  account_id UUID REFERENCES coin_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_match_rewards_driver ON coin_match_rewards(driver_id, created_at DESC);

-- Seed Default Levels from PDF Section 5
INSERT INTO coin_levels (code, name, audience, min_lifetime_earned, max_lifetime_earned, benefits, status)
VALUES
  ('customer_starter', 'Starter', 'customer', 0, 499, '{"badge":"Starter","multiplier":1.0,"description":"Base loyalty rewards tier"}'::jsonb, 'active'),
  ('customer_silver', 'Silver', 'customer', 500, 1499, '{"badge":"Silver","multiplier":1.1,"description":"5% ride discounts & priority customer support"}'::jsonb, 'active'),
  ('customer_gold', 'Gold', 'customer', 1500, 2999, '{"badge":"Gold","multiplier":1.25,"description":"10% ride discounts & zero surge fee credits"}'::jsonb, 'active'),
  ('customer_pro', 'Torkk Pro', 'customer', 3000, NULL, '{"badge":"Pro","multiplier":1.5,"description":"15% off all rides & exclusive parcel express perks"}'::jsonb, 'active'),
  ('driver_starter', 'Starter', 'driver', 0, 499, '{"badge":"Starter","multiplier":1.0,"description":"New driver onboarding tier"}'::jsonb, 'active'),
  ('driver_active', 'Active', 'driver', 500, 1499, '{"badge":"Active","multiplier":1.15,"description":"Priority trip dispatch & fuel voucher eligibility"}'::jsonb, 'active'),
  ('driver_trusted', 'Trusted', 'driver', 1500, 2999, '{"badge":"Trusted","multiplier":1.3,"description":"Reduced platform service fee & ride match priority"}'::jsonb, 'active'),
  ('driver_pro', 'Torkk Pro', 'driver', 3000, NULL, '{"badge":"Pro","multiplier":1.5,"description":"Zero commission passes & premium insurance protection"}'::jsonb, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  audience = EXCLUDED.audience,
  min_lifetime_earned = EXCLUDED.min_lifetime_earned,
  max_lifetime_earned = EXCLUDED.max_lifetime_earned,
  benefits = EXCLUDED.benefits;

-- Seed Default Coin Rules from PDF Section 4
INSERT INTO coin_rules (code, name, description, event_key, audience, fixed_coin_amount, daily_limit, monthly_limit, is_enabled, priority, config)
VALUES
  ('cust_complete_profile', 'Complete Profile', 'Awarded once when customer completes profile verification', 'customer:profile_complete', 'customer', 50, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('cust_first_ride', 'First Ride', 'Welcome bonus for taking the very first ride on Torkk', 'customer:first_ride', 'customer', 100, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('cust_ride_completed', 'Ride Completed', 'Coins awarded for each completed ride', 'customer:ride_completed', 'customer', 10, 50, 500, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('cust_parcel_completed', 'Parcel Completed', 'Coins awarded for each delivered parcel', 'customer:parcel_completed', 'customer', 15, 60, 600, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('cust_5_rides', '5 Rides Milestone', 'Milestone bonus upon reaching 5 completed rides', 'customer:milestone_5_rides', 'customer', 100, NULL, NULL, TRUE, 8, '{"target":5}'::jsonb),
  ('cust_10_rides', '10 Rides Milestone', 'Milestone bonus upon reaching 10 completed rides', 'customer:milestone_10_rides', 'customer', 250, NULL, NULL, TRUE, 8, '{"target":10}'::jsonb),
  ('cust_referral_success', 'Successful Referral', 'Coins awarded when referred contact completes first ride', 'customer:referral', 'customer', 200, 1000, 5000, TRUE, 9, '{"repeatable":true}'::jsonb),
  ('cust_rate_ride', 'Rate a Ride', 'Rewarding customer for rating and feedback', 'customer:rate_ride', 'customer', 10, 50, 500, TRUE, 3, '{"repeatable":true}'::jsonb),
  ('cust_return_week', 'Return Within a Week', 'Engagement reward for booking another ride within 7 days', 'customer:return_within_week', 'customer', 50, 50, 200, TRUE, 6, '{"interval_days":7}'::jsonb),
  ('cust_special_campaign', 'Special Campaign', 'Variable festival or promo campaign bonus', 'customer:campaign_bonus', 'customer', 75, 500, 2000, TRUE, 4, '{"variable":true}'::jsonb),
  ('driver_verification', 'Driver Verification', 'One-time reward upon successful document KYC verification', 'driver:verification', 'driver', 100, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('driver_first_order', 'First Order', 'Coins awarded upon fulfilling first ride or parcel order', 'driver:first_order', 'driver', 200, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('driver_ride_completed', 'Ride Completed', 'Coins earned for each fulfilled trip', 'driver:ride_completed', 'driver', 10, 200, 2000, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('driver_parcel_delivered', 'Parcel Delivered', 'Coins earned for each completed parcel dispatch', 'driver:parcel_delivered', 'driver', 15, 300, 3000, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('driver_10_orders', '10 Orders Milestone', 'Performance milestone upon completing 10 orders', 'driver:milestone_10_orders', 'driver', 250, NULL, NULL, TRUE, 8, '{"target":10}'::jsonb),
  ('driver_25_orders', '25 Orders Milestone', 'High performance achievement upon completing 25 orders', 'driver:milestone_25_orders', 'driver', 500, NULL, NULL, TRUE, 8, '{"target":25}'::jsonb),
  ('driver_match_reward', 'Ride + Parcel Match', 'Signature multi-earning reward for matching passenger & parcel', 'driver:ride_parcel_match', 'driver', 100, 500, 2500, TRUE, 10, '{"signature":true}'::jsonb),
  ('driver_referral', 'Driver Referral', 'Awarded when referred driver partner completes first trip', 'driver:referral', 'driver', 300, 1500, 6000, TRUE, 9, '{"repeatable":true}'::jsonb),
  ('driver_daily_target', 'Daily Target', 'Incentive bonus for drivers achieving daily ride trip target', 'driver:daily_target', 'driver', 150, 150, 4500, TRUE, 7, '{"daily_target":true}'::jsonb),
  ('driver_high_rating', 'Qualifying High Rating', 'Weekly bonus for drivers maintaining rating 4.8 or higher', 'driver:high_rating_weekly', 'driver', 100, NULL, 400, TRUE, 6, '{"min_rating":4.8,"period":"weekly"}'::jsonb),
  ('driver_campaign', 'Special Campaign', 'Seasonal driver incentive and peak hour bonus', 'driver:campaign_bonus', 'driver', 100, 500, 2500, TRUE, 4, '{"variable":true}'::jsonb)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  event_key = EXCLUDED.event_key,
  fixed_coin_amount = EXCLUDED.fixed_coin_amount,
  daily_limit = EXCLUDED.daily_limit,
  monthly_limit = EXCLUDED.monthly_limit,
  is_enabled = EXCLUDED.is_enabled;

-- Seed Default Rewards (Section 6)
INSERT INTO coin_rewards (code, name, description, audience, coin_cost, eligibility, inventory_cap, validity, status)
VALUES
  ('rew_credits_10', '₹10 Torkk Ride Credit', '100 Torkk Coins → Up to ₹10 in eligible Torkk ride credits. Valid on next ride.', 'customer', 100, '{"min_level":"customer_starter","benefit_value":10,"unit":"INR"}'::jsonb, 5000, '{"valid_days":30}'::jsonb, 'active'),
  ('rew_credits_50', '₹50 Premium Ride Voucher', '500 Torkk Coins → Up to ₹50 off city or outstation rides.', 'customer', 500, '{"min_level":"customer_silver","benefit_value":50,"unit":"INR"}'::jsonb, 2000, '{"valid_days":45}'::jsonb, 'active'),
  ('rew_parcel_25', '₹25 Parcel Delivery Discount', '250 Torkk Coins → Up to ₹25 off any parcel delivery booking.', 'customer', 250, '{"min_level":"customer_starter","benefit_value":25,"unit":"INR"}'::jsonb, 3000, '{"valid_days":30}'::jsonb, 'active'),
  ('rew_partner_coffee', 'Partner Café Voucher', '200 Torkk Coins → Complimentary beverage at partner cafes.', 'both', 200, '{"partner":"Torkk Cafes","benefit_value":80,"unit":"INR"}'::jsonb, 1000, '{"valid_days":60}'::jsonb, 'active'),
  ('driver_fuel_100', '₹100 Partner Fuel Card', '1,000 Torkk Coins → Up to ₹100 fuel recharge credit at partner pumps.', 'driver', 1000, '{"min_level":"driver_active","benefit_value":100,"unit":"INR"}'::jsonb, 1500, '{"valid_days":30}'::jsonb, 'active'),
  ('driver_pass_discount', '20% Off Subscription Pass', '800 Torkk Coins → 20% discount on driver pass.', 'driver', 800, '{"min_level":"driver_active","benefit_value":150,"unit":"INR"}'::jsonb, 2500, '{"valid_days":30}'::jsonb, 'active'),
  ('driver_priority_dispatch', 'Priority Dispatch Boost (24h)', '300 Torkk Coins → Priority dispatch in high-demand surge clusters.', 'driver', 300, '{"min_level":"driver_starter","benefit_value":100,"unit":"BOOST"}'::jsonb, 5000, '{"duration_hours":24}'::jsonb, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  audience = EXCLUDED.audience,
  coin_cost = EXCLUDED.coin_cost,
  eligibility = EXCLUDED.eligibility,
  status = EXCLUDED.status;

