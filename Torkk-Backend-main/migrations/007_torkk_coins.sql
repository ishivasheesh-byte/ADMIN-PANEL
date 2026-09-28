CREATE TABLE IF NOT EXISTS reward_wallets (
    id BIGSERIAL PRIMARY KEY,
    owner_kind VARCHAR(32) NOT NULL
        CHECK (owner_kind IN ('driver', 'customer', 'system')),
    owner_id BIGINT NOT NULL,
    available_balance NUMERIC(12,2) NOT NULL DEFAULT 0
        CHECK (available_balance >= 0),
    earned_total INTEGER NOT NULL DEFAULT 0,
    spent_total INTEGER NOT NULL DEFAULT 0,
    tier_ref BIGINT,
    currency_code VARCHAR(10) NOT NULL DEFAULT 'COIN',
    created_on TIMESTAMPTZ DEFAULT NOW(),
    modified_on TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (owner_id, owner_kind, currency_code)
);

CREATE TABLE IF NOT EXISTS reward_tiers (
    id BIGSERIAL PRIMARY KEY,
    owner_kind VARCHAR(32) NOT NULL,
    title VARCHAR(80) NOT NULL,
    lower_bound NUMERIC(12,2) NOT NULL,
    upper_bound NUMERIC(12,2),
    multiplier NUMERIC(8,3) NOT NULL DEFAULT 1,
    benefits TEXT NOT NULL DEFAULT '{}',
    active_from TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    modified_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (lower_bound <= COALESCE(upper_bound, lower_bound)),
    UNIQUE (title, owner_kind),
    UNIQUE (owner_kind, lower_bound)
);

CREATE TABLE IF NOT EXISTS reward_policies (
    id BIGSERIAL PRIMARY KEY,
    owner_kind VARCHAR(32) NOT NULL
        CHECK (owner_kind IN ('customer', 'driver', 'system')),
    policy_key VARCHAR(120) NOT NULL,
    display_name VARCHAR(160) NOT NULL,
    trigger_name VARCHAR(120) NOT NULL,
    mode VARCHAR(40) NOT NULL DEFAULT 'activity'
        CHECK (mode IN ('activity', 'threshold', 'cycle', 'manual')),
    points NUMERIC(12,2) NOT NULL
        CHECK (points <> 0),
    target INTEGER DEFAULT 1,
    cycle VARCHAR(40),
    rules TEXT,
    filters TEXT NOT NULL DEFAULT '{}',
    enabled BOOLEAN DEFAULT TRUE,
    created_on TIMESTAMP DEFAULT NOW(),
    modified_on TIMESTAMP DEFAULT NOW(),
    UNIQUE (policy_key),
    CHECK (target >= 0)
);

CREATE TABLE IF NOT EXISTS reward_ledger (
    id BIGSERIAL PRIMARY KEY,
    wallet_id BIGINT NOT NULL
        REFERENCES reward_wallets(id)
        ON DELETE CASCADE,
    direction VARCHAR(20) NOT NULL
        CHECK (direction IN ('credit', 'debit', 'adjustment')),
    quantity NUMERIC(12,2) NOT NULL,
    resulting_balance NUMERIC(12,2) NOT NULL,
    description VARCHAR(180),
    trigger_name VARCHAR(120),
    source_kind VARCHAR(60),
    source_id BIGINT,
    event_key VARCHAR(255),
    payload TEXT NOT NULL DEFAULT '{}',
    recorded_at TIMESTAMP DEFAULT NOW(),
    CHECK (resulting_balance >= 0)
);

CREATE TABLE IF NOT EXISTS reward_dispatches (
    id BIGSERIAL PRIMARY KEY,
    event_key VARCHAR(255) NOT NULL,
    trigger_name VARCHAR(120) NOT NULL,
    owner_kind VARCHAR(32) NOT NULL,
    owner_id BIGINT NOT NULL,
    source_kind VARCHAR(60),
    source_id BIGINT,
    state VARCHAR(30) NOT NULL DEFAULT 'accepted'
        CHECK (state IN ('queued', 'accepted', 'rejected', 'retry', 'expired')),
    payload TEXT NOT NULL DEFAULT '{}',
    handled_at TIMESTAMP,
    created_on TIMESTAMP DEFAULT NOW(),
    UNIQUE (event_key, owner_id)
);

CREATE TABLE IF NOT EXISTS reward_claims (
    id BIGSERIAL PRIMARY KEY,
    wallet_id BIGINT NOT NULL
        REFERENCES reward_wallets(id)
        ON DELETE CASCADE,
    units NUMERIC(12,2) NOT NULL
        CHECK (units > 0),
    value_amount NUMERIC(12,2) NOT NULL
        CHECK (value_amount > 0),
    source_kind VARCHAR(60),
    source_id BIGINT,
    state VARCHAR(30) NOT NULL DEFAULT 'created'
        CHECK (state IN ('created', 'applied', 'void', 'expired', 'reversed')),
    details TEXT NOT NULL DEFAULT '{}',
    created_on TIMESTAMP DEFAULT NOW(),
    modified_on TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reward_alerts (
    id BIGSERIAL PRIMARY KEY,
    wallet_id BIGINT
        REFERENCES reward_wallets(id)
        ON DELETE SET NULL,
    trigger_name VARCHAR(120),
    message TEXT,
    priority VARCHAR(30) NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('info', 'normal', 'urgent', 'blocked')),
    source_kind VARCHAR(60),
    source_id BIGINT,
    state VARCHAR(30) NOT NULL DEFAULT 'new'
        CHECK (state IN ('new', 'review', 'closed', 'ignored')),
    payload TEXT NOT NULL DEFAULT '{}',
    created_on TIMESTAMP DEFAULT NOW(),
    modified_on TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reward_wallet_owner
    ON reward_wallets(owner_id, owner_kind);

CREATE INDEX IF NOT EXISTS idx_reward_wallet_tier
    ON reward_wallets(tier_ref);

CREATE INDEX IF NOT EXISTS idx_reward_wallet_balance
    ON reward_wallets(available_balance DESC);

CREATE INDEX IF NOT EXISTS idx_reward_tier_owner
    ON reward_tiers(owner_kind, lower_bound);

CREATE INDEX IF NOT EXISTS idx_reward_policy_trigger
    ON reward_policies(trigger_name, owner_kind);

CREATE INDEX IF NOT EXISTS idx_reward_policy_enabled
    ON reward_policies(enabled, modified_on DESC);

CREATE INDEX IF NOT EXISTS idx_reward_ledger_wallet
    ON reward_ledger(wallet_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_reward_ledger_source
    ON reward_ledger(source_kind, source_id);

CREATE INDEX IF NOT EXISTS idx_reward_ledger_event
    ON reward_ledger(event_key);

CREATE INDEX IF NOT EXISTS idx_reward_dispatch_owner
    ON reward_dispatches(owner_kind, owner_id);

CREATE INDEX IF NOT EXISTS idx_reward_dispatch_source
    ON reward_dispatches(source_kind, source_id);

CREATE INDEX IF NOT EXISTS idx_reward_dispatch_created
    ON reward_dispatches(created_on DESC);

CREATE INDEX IF NOT EXISTS idx_reward_claim_wallet
    ON reward_claims(wallet_id, created_on DESC);

CREATE INDEX IF NOT EXISTS idx_reward_claim_source
    ON reward_claims(source_kind, source_id);

CREATE INDEX IF NOT EXISTS idx_reward_alert_wallet
    ON reward_alerts(wallet_id);

CREATE INDEX IF NOT EXISTS idx_reward_alert_state
    ON reward_alerts(state, priority);

ALTER TABLE reward_wallets
    ADD CONSTRAINT fk_reward_wallet_tier
    FOREIGN KEY (tier_ref)
    REFERENCES reward_tiers(id)
    ON DELETE CASCADE;

ALTER TABLE reward_ledger
    ADD CONSTRAINT uq_reward_event_once
    UNIQUE (wallet_id, event_key, direction);

ALTER TABLE reward_dispatches
    ADD CONSTRAINT uq_reward_dispatch_source
    UNIQUE (source_kind, source_id, trigger_name);

ALTER TABLE reward_claims
    ADD COLUMN IF NOT EXISTS external_reference VARCHAR(100);

ALTER TABLE reward_wallets
    ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;

ALTER TABLE reward_policies
    ADD CONSTRAINT chk_reward_cycle
    CHECK (cycle IS NULL OR LENGTH(cycle) > 0);

CREATE VIEW reward_wallet_summary AS
SELECT
    w.id,
    w.owner_id,
    w.owner_kind,
    w.spent_total,
    w.earned_total,
    w.available_balance,
    t.title AS tier_name,
    t.multiplier
FROM reward_wallets w
LEFT JOIN reward_tiers t
    ON t.id = w.tier_ref;

CREATE VIEW reward_activity_summary AS
SELECT
    wallet_id,
    COUNT(*) AS activity_count,
    SUM(CASE WHEN direction = 'credit' THEN quantity ELSE 0 END) AS credits,
    SUM(CASE WHEN direction = 'debit' THEN quantity ELSE 0 END) AS debits,
    MAX(recorded_at) AS latest_activity
FROM reward_ledger
GROUP BY wallet_id;

COMMENT ON TABLE reward_wallets IS
'Central reward balance records for application participants.';

COMMENT ON TABLE reward_tiers IS
'Configurable participant reward tiers and benefit multipliers.';

COMMENT ON TABLE reward_policies IS
'Runtime reward policy definitions and event conditions.';

COMMENT ON TABLE reward_ledger IS
'Historical reward balance movements and source references.';

COMMENT ON TABLE reward_dispatches IS
'Reward event delivery and processing state.';

COMMENT ON TABLE reward_claims IS
'Records of reward units exchanged for application benefits.';

COMMENT ON TABLE reward_alerts IS
'Operational records for unusual reward activity.';
