-- ============================================================
-- TORKK COINS
-- STEP 2: Seed Levels and Reward Rules
-- ============================================================


-- ============================================================
-- CUSTOMER LEVELS
-- ============================================================

INSERT INTO coin_levels (
    user_type,
    name,
    min_coins,
    max_coins,
    benefits
)
VALUES
(
    'customer',
    'Starter',
    0,
    499,
    '{"description": "Starter level benefits"}'::jsonb
),
(
    'customer',
    'Silver',
    500,
    1499,
    '{"description": "Silver level benefits"}'::jsonb
),
(
    'customer',
    'Gold',
    1500,
    2999,
    '{"description": "Gold level benefits"}'::jsonb
),
(
    'customer',
    'Torkk Pro',
    3000,
    NULL,
    '{"description": "Torkk Pro level benefits"}'::jsonb
)
ON CONFLICT (user_type, name) DO NOTHING;


-- ============================================================
-- DRIVER LEVELS
-- ============================================================

INSERT INTO coin_levels (
    user_type,
    name,
    min_coins,
    max_coins,
    benefits
)
VALUES
(
    'driver',
    'Starter',
    0,
    499,
    '{"description": "Starter level benefits"}'::jsonb
),
(
    'driver',
    'Active',
    500,
    1499,
    '{"description": "Active level benefits"}'::jsonb
),
(
    'driver',
    'Trusted',
    1500,
    2999,
    '{"description": "Trusted level benefits"}'::jsonb
),
    'customer',
    'TEN_RIDES',
    '10 Rides Milestone',
    'RIDE_MILESTONE',
    'milestone',
    250,
    10,
    NULL,
    'Reward for completing 10 rides.',
    '{"milestone": "rides", "target": 10}'::jsonb,
    TRUE
),

(
    'customer',
    'SUCCESSFUL_REFERRAL',
    'Successful Referral',
    'REFERRAL_SUCCESS',
    'event',
    200,
    NULL,
    NULL,
    'Reward for a successful customer referral.',
    '{}'::jsonb,
    TRUE
),

(
    'customer',
    'RATING_SUBMITTED',
    'Rating Submitted',
    'RATING_SUBMITTED',
    'event',
    10,
    NULL,
    NULL,
    'Reward for submitting an eligible rating.',
    '{}'::jsonb,
    TRUE
),

(
    'customer',
    'WEEKLY_RETURN',
    'Weekly Return',
    'WEEKLY_RETURN',
    'periodic',
    50,
    NULL,
    'weekly',
    'Reward for qualifying weekly return activity.',
    '{"frequency": "weekly"}'::jsonb,
    TRUE
)

ON CONFLICT (user_type, rule_code) DO NOTHING;


-- ============================================================
-- DRIVER COIN REWARD RULES
-- ============================================================

INSERT INTO coin_rules (
    user_type,
    rule_code,
    name,
    event_type,
    reward_type,
    coin_amount,
    target_count,
    period_type,
    description,
    conditions,
    is_active


ON CONFLICT (user_type, rule_code) DO NOTHING;


-- ============================================================
-- VERIFICATION QUERIES
-- ============================================================

SELECT
    user_type,
    name,
    min_coins,
    max_coins
FROM coin_levels
ORDER BY user_type, min_coins;


SELECT
    user_type,
    rule_code,
    event_type,
    reward_type,
    coin_amount,
    target_count,
    period_type,
    is_active
FROM coin_rules
ORDER BY user_type, id;