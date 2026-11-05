-- Scratch card campaigns share the Go coin account and transaction ledger.
CREATE TABLE IF NOT EXISTS admin_scratch_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(128) NOT NULL,
  description TEXT,
  coin_amount INTEGER NOT NULL CHECK (coin_amount > 0),
  target_type VARCHAR(32) NOT NULL DEFAULT 'all_users'
    CHECK (target_type IN ('all_users', 'new_users', 'custom_segment')),
  target_user_type VARCHAR(16) NOT NULL DEFAULT 'both'
    CHECK (target_user_type IN ('customer', 'driver', 'both')),
  target_user_ids INTEGER[] NOT NULL DEFAULT '{}',
  valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (valid_until IS NULL OR valid_until > valid_from),
  CHECK (target_type <> 'custom_segment' OR cardinality(target_user_ids) > 0)
);

CREATE TABLE IF NOT EXISTS user_scratch_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_type VARCHAR(16) NOT NULL CHECK (user_type IN ('customer', 'driver')),
  user_id INTEGER NOT NULL,
  scratch_card_id UUID NOT NULL REFERENCES admin_scratch_cards(id) ON DELETE CASCADE,
  is_scratched BOOLEAN NOT NULL DEFAULT FALSE,
  scratched_at TIMESTAMPTZ,
  coins_awarded INTEGER NOT NULL CHECK (coins_awarded > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_user_scratch_card UNIQUE (user_type, user_id, scratch_card_id)
);

CREATE INDEX IF NOT EXISTS idx_scratch_campaign_active_validity
  ON admin_scratch_cards(is_active, valid_from, valid_until);
CREATE INDEX IF NOT EXISTS idx_user_scratch_unclaimed
  ON user_scratch_cards(user_type, user_id, is_scratched, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_scratch_campaign
  ON user_scratch_cards(scratch_card_id, is_scratched);
