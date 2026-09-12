-- =============================================================
-- 005_create_indexes.sql
-- Torkk Admin Panel — Performance Indexes
-- =============================================================
-- Idempotent: CREATE INDEX IF NOT EXISTS everywhere.
--
-- Index strategy:
--   • PK/UNIQUE indexes created automatically by PostgreSQL.
--   • FK columns always indexed for JOIN performance.
--   • Columns used in WHERE / ORDER BY / ILIKE filters indexed.
--   • Functional indexes (col::int) for TEXT-stored integer FKs.
--   • No partial indexes beyond is_active/status where useful.
-- =============================================================

-- ─── users ───────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_users_phone        ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_email        ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_is_active    ON users(is_active);
CREATE INDEX IF NOT EXISTS idx_users_created_at   ON users(created_at DESC);

-- ─── drivers ─────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_drivers_phone       ON drivers(phone);
CREATE INDEX IF NOT EXISTS idx_drivers_is_online   ON drivers(is_online);
CREATE INDEX IF NOT EXISTS idx_drivers_is_active   ON drivers(is_active);
CREATE INDEX IF NOT EXISTS idx_drivers_is_verified ON drivers(is_verified);
CREATE INDEX IF NOT EXISTS idx_drivers_created_at  ON drivers(created_at DESC);

-- ─── vehicles ────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_vehicles_driver_id  ON vehicles(driver_id);

-- ─── driver_documents ────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_driver_docs_driver_id ON driver_documents(driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_docs_status    ON driver_documents(verification_status);

-- ─── driver_wallets ──────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_driver_wallets_driver_id ON driver_wallets(driver_id);

-- ─── customer_wallets ────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cust_wallets_phone ON customer_wallets(customer_phone);

-- ─── customer_wallet_transactions ────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cwt_phone      ON customer_wallet_transactions(customer_phone);
CREATE INDEX IF NOT EXISTS idx_cwt_created_at ON customer_wallet_transactions(created_at DESC);

-- ─── rides ───────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_rides_customer_phone ON rides(customer_phone);
CREATE INDEX IF NOT EXISTS idx_rides_driver_id      ON rides(driver_id);
CREATE INDEX IF NOT EXISTS idx_rides_status         ON rides(status);
CREATE INDEX IF NOT EXISTS idx_rides_created_at     ON rides(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rides_updated_at     ON rides(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_rides_payment_method ON rides(payment_method);
-- Compound: active status for getLive endpoint
CREATE INDEX IF NOT EXISTS idx_rides_active_status ON rides(status, created_at DESC)
  WHERE status IN ('requested','searching','driver_assigned','driver_arriving','arrived_pickup','waiting_for_otp','accepted','in_progress');
-- Compound: completed rides for analytics
CREATE INDEX IF NOT EXISTS idx_rides_completed_fare ON rides(status, estimated_fare, created_at DESC)
  WHERE status = 'completed';

-- ─── sos_events ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_sos_ride_id    ON sos_events(ride_id);
CREATE INDEX IF NOT EXISTS idx_sos_status     ON sos_events(status);
CREATE INDEX IF NOT EXISTS idx_sos_created_at ON sos_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_customer   ON sos_events(customer_phone);

-- ─── emergency_contacts ──────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_phone ON emergency_contacts(customer_phone);

-- ─── fcm_tokens ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_phone ON fcm_tokens(phone);

-- ─── admin_activity_logs ─────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_aal_admin_id   ON admin_activity_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_aal_action     ON admin_activity_logs(action);
CREATE INDEX IF NOT EXISTS idx_aal_resource   ON admin_activity_logs(resource);
CREATE INDEX IF NOT EXISTS idx_aal_created_at ON admin_activity_logs(created_at DESC);

-- ─── coupons ─────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_coupons_status     ON coupons(status);
CREATE INDEX IF NOT EXISTS idx_coupons_valid_from ON coupons(valid_from);
CREATE INDEX IF NOT EXISTS idx_coupons_valid_until ON coupons(valid_until);

-- ─── coupon_redemptions ──────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_coupon_red_coupon_id ON coupon_redemptions(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_red_cust_id   ON coupon_redemptions(customer_id);
-- Functional: soft ref join coupon_redemptions.customer_id → users.id::text
-- No functional index needed; customer_id is TEXT so direct equality match.

-- ─── notifications ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_notif_status       ON notifications(status);
CREATE INDEX IF NOT EXISTS idx_notif_created_at   ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_created_by   ON notifications(created_by_id);

-- ─── notification_recipients ─────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_notif_rec_notif_id ON notification_recipients(notification_id);
CREATE INDEX IF NOT EXISTS idx_notif_rec_recip     ON notification_recipients(recipient_type, recipient_id);

-- ─── notification_logs ───────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_notif_log_type      ON notification_logs(type);
CREATE INDEX IF NOT EXISTS idx_notif_log_status    ON notification_logs(status);
CREATE INDEX IF NOT EXISTS idx_notif_log_created   ON notification_logs(created_at DESC);

-- ─── admin_notifications ─────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_admin_notif_admin_id  ON admin_notifications(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_notif_is_read   ON admin_notifications("isRead");
CREATE INDEX IF NOT EXISTS idx_admin_notif_created   ON admin_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_notif_type      ON admin_notifications(type);

-- ─── admin_notification_reads ────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_anr_admin_id    ON admin_notification_reads(admin_id);
CREATE INDEX IF NOT EXISTS idx_anr_notif_id    ON admin_notification_reads(notification_id);

-- ─── support_tickets ─────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_tickets_status       ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority     ON support_tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to  ON support_tickets(assigned_to_id);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at   ON support_tickets(created_at DESC);

-- ─── ticket_responses ────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ticket_resp_ticket ON ticket_responses(ticket_id);

-- ─── platform_settings ───────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_platform_settings_category ON platform_settings(category);

-- ─── ride_events ─────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ride_events_ride_id    ON ride_events(ride_id);
CREATE INDEX IF NOT EXISTS idx_ride_events_to_status  ON ride_events(to_status);
CREATE INDEX IF NOT EXISTS idx_ride_events_created_at ON ride_events(created_at DESC);
-- Functional: for the cancelEventMeta subquery in RIDE_SELECT
CREATE INDEX IF NOT EXISTS idx_ride_events_cancel
  ON ride_events(ride_id, created_at DESC)
  WHERE to_status = 'cancelled';

-- ─── surge_zones ─────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_surge_zones_city      ON surge_zones(city);
CREATE INDEX IF NOT EXISTS idx_surge_zones_is_active ON surge_zones(is_active);

-- ─── audit_logs ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_audit_logs_admin    ON audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created  ON audit_logs(created_at DESC);

-- ─── driver_ratings ──────────────────────────────────────────
-- ride_id UNIQUE index created by table DDL
CREATE INDEX IF NOT EXISTS idx_dr_ratings_driver_id   ON driver_ratings(driver_id);
CREATE INDEX IF NOT EXISTS idx_dr_ratings_customer_id ON driver_ratings(customer_id);
CREATE INDEX IF NOT EXISTS idx_dr_ratings_created_at  ON driver_ratings(created_at DESC);
-- Functional: join driver_ratings.driver_id → drivers.id::text for aggregates
CREATE INDEX IF NOT EXISTS idx_dr_ratings_driver_int
  ON driver_ratings((driver_id::int));

-- ─── driver_subscriptions ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_driver_subs_driver_id  ON driver_subscriptions(driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_subs_status     ON driver_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_driver_subs_expiry     ON driver_subscriptions(expiry_date);
-- Functional: join d.id::text = s.driver_id
CREATE INDEX IF NOT EXISTS idx_driver_subs_driver_int
  ON driver_subscriptions((driver_id::int));

-- ─── auto_recharge_settings ──────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ar_settings_is_enabled    ON auto_recharge_settings(is_enabled);
CREATE INDEX IF NOT EXISTS idx_ar_settings_mandate_status ON auto_recharge_settings(mandate_status);
-- Functional: join d.id::text = s.driver_id
CREATE INDEX IF NOT EXISTS idx_ar_settings_driver_int
  ON auto_recharge_settings((driver_id::int));

-- ─── vehicle_fares ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_vfares_region  ON vehicle_fares(region);
CREATE INDEX IF NOT EXISTS idx_vfares_active  ON vehicle_fares(is_active);

-- ─── region_fare_settings ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_region_fare_region ON region_fare_settings(region);

-- ─── toll_routes ─────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_toll_routes_region ON toll_routes(region);
CREATE INDEX IF NOT EXISTS idx_toll_routes_active ON toll_routes(is_active);

-- ─── device_tokens ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_device_tokens_user   ON device_tokens(user_type, user_id);
CREATE INDEX IF NOT EXISTS idx_device_tokens_active ON device_tokens(is_active);

-- ─── driver_telemetry ────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_telemetry_driver   ON driver_telemetry(driver_id);
CREATE INDEX IF NOT EXISTS idx_telemetry_ride     ON driver_telemetry(ride_id);
CREATE INDEX IF NOT EXISTS idx_telemetry_created  ON driver_telemetry(created_at DESC);
-- Functional: join d.id::text = t.driver_id
CREATE INDEX IF NOT EXISTS idx_telemetry_driver_int
  ON driver_telemetry((driver_id::int));

-- ─── ride_locations ──────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ride_locations_ride_id    ON ride_locations(ride_id);
CREATE INDEX IF NOT EXISTS idx_ride_locations_recorded   ON ride_locations(recorded_at DESC);

-- ─── driver_wallet_transactions ──────────────────────────────
CREATE INDEX IF NOT EXISTS idx_dwt_driver_id  ON driver_wallet_transactions(driver_id);
CREATE INDEX IF NOT EXISTS idx_dwt_wallet_id  ON driver_wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_dwt_type       ON driver_wallet_transactions(type);
CREATE INDEX IF NOT EXISTS idx_dwt_created_at ON driver_wallet_transactions(created_at DESC);
-- Functional: join d.id::text = t.driver_id
CREATE INDEX IF NOT EXISTS idx_dwt_driver_int
  ON driver_wallet_transactions((driver_id::int));

-- ─── payments ────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_payments_ride_id    ON payments(ride_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer   ON payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_driver     ON payments(driver_id);
CREATE INDEX IF NOT EXISTS idx_payments_type       ON payments(type);
CREATE INDEX IF NOT EXISTS idx_payments_status     ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at DESC);
-- Functional: join rides.id::text = payments.ride_id
CREATE INDEX IF NOT EXISTS idx_payments_ride_int
  ON payments((ride_id::int))
  WHERE ride_id IS NOT NULL AND ride_id ~ '^\d+$';
-- Functional: join users.id::text = payments.customer_id
CREATE INDEX IF NOT EXISTS idx_payments_customer_int
  ON payments((customer_id::int))
  WHERE customer_id IS NOT NULL AND customer_id ~ '^\d+$';

DO $$ BEGIN
  RAISE NOTICE '005_create_indexes.sql: indexes created/verified.';
END $$;
