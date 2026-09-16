-- 011_update_coins_pdf_spec.sql
-- Torkk Coins & Rewards: Schema updates and default seed data aligned with PDF specification

-- 1. Ensure audience column exists in coin_levels
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'coin_levels' AND column_name = 'audience'
  ) THEN
    ALTER TABLE coin_levels ADD COLUMN audience VARCHAR(16) NOT NULL DEFAULT 'both'
      CHECK (audience IN ('customer', 'driver', 'both'));
  END IF;
END $$;

-- 2. Create coin_adjustments table for manual adjustments (Section 8)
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

-- 3. Create coin_fraud_flags table for Fraud & Abuse Management (Section 10)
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

-- 4. Create coin_match_rewards table for Ride + Parcel Match Reward (Section 9)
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

-- 5. Update coin_redemptions status check if needed
-- Allow PDF statuses: Pending, Approved, Completed, Cancelled, Reversed, Expired alongside existing
DO $$
BEGIN
  ALTER TABLE coin_redemptions DROP CONSTRAINT IF EXISTS coin_redemptions_status_check;
  ALTER TABLE coin_redemptions ADD CONSTRAINT coin_redemptions_status_check
    CHECK (status IN ('requested', 'pending', 'approved', 'completed', 'fulfilled', 'cancelled', 'reversed', 'expired', 'rejected', 'failed'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 6. Seed Default Levels from PDF Section 5
-- Customer Levels: Starter (0-499), Silver (500-1,499), Gold (1,500-2,999), Torkk Pro (3,000+)
INSERT INTO coin_levels (code, name, audience, min_lifetime_earned, max_lifetime_earned, benefits, status)
VALUES
  ('customer_starter', 'Starter', 'customer', 0, 499, '{"badge":"Starter","multiplier":1.0,"description":"Base loyalty rewards tier"}'::jsonb, 'active'),
  ('customer_silver', 'Silver', 'customer', 500, 1499, '{"badge":"Silver","multiplier":1.1,"description":"5% ride discounts & priority customer support"}'::jsonb, 'active'),
  ('customer_gold', 'Gold', 'customer', 1500, 2999, '{"badge":"Gold","multiplier":1.25,"description":"10% ride discounts & zero surge fee credits"}'::jsonb, 'active'),
  ('customer_pro', 'Torkk Pro', 'customer', 3000, NULL, '{"badge":"Pro","multiplier":1.5,"description":"15% off all rides & exclusive parcel express perks"}'::jsonb, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  audience = EXCLUDED.audience,
  min_lifetime_earned = EXCLUDED.min_lifetime_earned,
  max_lifetime_earned = EXCLUDED.max_lifetime_earned,
  benefits = EXCLUDED.benefits;

-- Driver Levels: Starter (0-499), Active (500-1,499), Trusted (1,500-2,999), Torkk Pro (3,000+)
INSERT INTO coin_levels (code, name, audience, min_lifetime_earned, max_lifetime_earned, benefits, status)
VALUES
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

-- 7. Seed Default Coin Rules from PDF Section 4
-- Customer Rules
INSERT INTO coin_rules (code, name, description, event_key, audience, fixed_coin_amount, daily_limit, monthly_limit, is_enabled, priority, config)
VALUES
  ('cust_complete_profile', 'Complete Profile', 'Awarded once when a customer completes their profile verification and details', 'customer:profile_complete', 'customer', 50, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('cust_first_ride', 'First Ride', 'Welcome bonus for taking the very first ride on Torkk platform', 'customer:first_ride', 'customer', 100, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('cust_ride_completed', 'Ride Completed', 'Coins awarded for each successfully completed passenger ride', 'customer:ride_completed', 'customer', 10, 50, 500, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('cust_parcel_completed', 'Parcel Completed', 'Coins awarded for each successfully booked and delivered parcel request', 'customer:parcel_completed', 'customer', 15, 60, 600, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('cust_5_rides', '5 Rides Milestone', 'Milestone achievement bonus awarded upon reaching 5 completed rides', 'customer:milestone_5_rides', 'customer', 100, NULL, NULL, TRUE, 8, '{"target":5}'::jsonb),
  ('cust_10_rides', '10 Rides Milestone', 'Milestone achievement bonus awarded upon reaching 10 completed rides', 'customer:milestone_10_rides', 'customer', 250, NULL, NULL, TRUE, 8, '{"target":10}'::jsonb),
  ('cust_referral_success', 'Successful Referral', 'Coins awarded to customer when their invited contact takes their first ride', 'customer:referral', 'customer', 200, 1000, 5000, TRUE, 9, '{"repeatable":true}'::jsonb),
  ('cust_rate_ride', 'Rate a Ride', 'Rewarding customers for rating and giving feedback on completed rides', 'customer:rate_ride', 'customer', 10, 50, 500, TRUE, 3, '{"repeatable":true}'::jsonb),
  ('cust_return_week', 'Return Within a Week', 'Engagement reward when a customer returns to book another ride within 7 days', 'customer:return_within_week', 'customer', 50, 50, 200, TRUE, 6, '{"interval_days":7}'::jsonb),
  ('cust_special_campaign', 'Special Campaign', 'Variable seasonal and festival promotional bonus campaign for customers', 'customer:campaign_bonus', 'customer', 75, 500, 2000, TRUE, 4, '{"variable":true}'::jsonb)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  event_key = EXCLUDED.event_key,
  fixed_coin_amount = EXCLUDED.fixed_coin_amount,
  daily_limit = EXCLUDED.daily_limit,
  monthly_limit = EXCLUDED.monthly_limit,
  is_enabled = EXCLUDED.is_enabled;

-- Driver Rules
INSERT INTO coin_rules (code, name, description, event_key, audience, fixed_coin_amount, daily_limit, monthly_limit, is_enabled, priority, config)
VALUES
  ('driver_verification', 'Driver Verification', 'One-time reward upon successful document KYC verification and onboarding', 'driver:verification', 'driver', 100, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('driver_first_order', 'First Order', 'Coins awarded to driver upon successfully fulfilling their first ride or parcel order', 'driver:first_order', 'driver', 200, 1, 1, TRUE, 10, '{"repeatable":false}'::jsonb),
  ('driver_ride_completed', 'Ride Completed', 'Coins earned by partner driver for every fulfilled ride trip', 'driver:ride_completed', 'driver', 10, 200, 2000, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('driver_parcel_delivered', 'Parcel Delivered', 'Coins earned by driver for each completed parcel dispatch assignment', 'driver:parcel_delivered', 'driver', 15, 300, 3000, TRUE, 5, '{"repeatable":true}'::jsonb),
  ('driver_10_orders', '10 Orders Milestone', 'Performance milestone granted when driver completes 10 total orders', 'driver:milestone_10_orders', 'driver', 250, NULL, NULL, TRUE, 8, '{"target":10}'::jsonb),
  ('driver_25_orders', '25 Orders Milestone', 'High performance achievement granted upon completing 25 orders', 'driver:milestone_25_orders', 'driver', 500, NULL, NULL, TRUE, 8, '{"target":25}'::jsonb),
  ('driver_match_reward', 'Ride + Parcel Match', 'Signature multi-earning reward for simultaneously matching passenger and parcel along the route', 'driver:ride_parcel_match', 'driver', 100, 500, 2500, TRUE, 10, '{"signature":true}'::jsonb),
  ('driver_referral', 'Driver Referral', 'Awarded when a referred driver friend joins and completes their first trip', 'driver:referral', 'driver', 300, 1500, 6000, TRUE, 9, '{"repeatable":true}'::jsonb),
  ('driver_daily_target', 'Daily Target', 'Incentive bonus for drivers achieving daily ride trip target goals', 'driver:daily_target', 'driver', 150, 150, 4500, TRUE, 7, '{"daily_target":true}'::jsonb),
  ('driver_high_rating', 'Qualifying High Rating', 'Weekly bonus for drivers maintaining an average rating of 4.8 or higher', 'driver:high_rating_weekly', 'driver', 100, NULL, 400, TRUE, 6, '{"min_rating":4.8,"period":"weekly"}'::jsonb),
  ('driver_campaign', 'Special Campaign', 'Seasonal driver incentive campaign and rush-hour participation bonus', 'driver:campaign_bonus', 'driver', 100, 500, 2500, TRUE, 4, '{"variable":true}'::jsonb)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  event_key = EXCLUDED.event_key,
  fixed_coin_amount = EXCLUDED.fixed_coin_amount,
  daily_limit = EXCLUDED.daily_limit,
  monthly_limit = EXCLUDED.monthly_limit,
  is_enabled = EXCLUDED.is_enabled;

-- 8. Seed Default Benefits & Rewards from PDF Section 6
-- 100 Torkk Coins -> Up to ₹10 in eligible Torkk benefits
INSERT INTO coin_rewards (code, name, description, audience, coin_cost, eligibility, inventory_cap, validity, status)
VALUES
  ('rew_credits_10', '₹10 Torkk Ride Credit', '100 Torkk Coins → Up to ₹10 in eligible Torkk ride credits. Valid on next ride.', 'customer', 100, '{"min_level":"customer_starter","benefit_value":10,"unit":"INR"}'::jsonb, 5000, '{"valid_days":30}'::jsonb, 'active'),
  ('rew_credits_50', '₹50 Premium Ride Voucher', '500 Torkk Coins → Up to ₹50 off city or outstation rides. Loyalty exclusive.', 'customer', 500, '{"min_level":"customer_silver","benefit_value":50,"unit":"INR"}'::jsonb, 2000, '{"valid_days":45}'::jsonb, 'active'),
  ('rew_parcel_25', '₹25 Parcel Delivery Discount', '250 Torkk Coins → Up to ₹25 off any parcel delivery booking across city.', 'customer', 250, '{"min_level":"customer_starter","benefit_value":25,"unit":"INR"}'::jsonb, 3000, '{"valid_days":30}'::jsonb, 'active'),
  ('rew_partner_coffee', 'Partner Café Voucher', '200 Torkk Coins → Complimentary beverage at participating partner coffee shops.', 'both', 200, '{"partner":"Torkk Cafes","benefit_value":80,"unit":"INR"}'::jsonb, 1000, '{"valid_days":60}'::jsonb, 'active'),
  ('driver_fuel_100', '₹100 Partner Fuel Card', '1,000 Torkk Coins → Up to ₹100 fuel recharge credit at partner petrol pumps.', 'driver', 1000, '{"min_level":"driver_active","benefit_value":100,"unit":"INR"}'::jsonb, 1500, '{"valid_days":30}'::jsonb, 'active'),
  ('driver_pass_discount', '20% Off Subscription Pass', '800 Torkk Coins → 20% discount on driver weekly or monthly unlimited pass.', 'driver', 800, '{"min_level":"driver_active","benefit_value":150,"unit":"INR"}'::jsonb, 2500, '{"valid_days":30}'::jsonb, 'active'),
  ('driver_priority_dispatch', 'Priority Dispatch Boost (24h)', '300 Torkk Coins → Priority order assignment in high-demand surge clusters for 24 hours.', 'driver', 300, '{"min_level":"driver_starter","benefit_value":100,"unit":"BOOST"}'::jsonb, 5000, '{"duration_hours":24}'::jsonb, 'active')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  audience = EXCLUDED.audience,
  coin_cost = EXCLUDED.coin_cost,
  eligibility = EXCLUDED.eligibility,
  status = EXCLUDED.status;
