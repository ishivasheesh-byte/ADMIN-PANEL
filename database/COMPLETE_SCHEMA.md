# Torkk Admin Panel — Complete Database Schema Reference

> Auto-generated schema reference for `torkk_db`.
> For setup instructions see [DATABASE_SETUP.md](./DATABASE_SETUP.md).
> For design decisions see [DATABASE_DECISIONS.md](./DATABASE_DECISIONS.md).

---

## Mobile-Origin Tables

### `users`
Canonical customer table. Shared with Go mobile backend.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | Integer, used as `customer_id TEXT` in admin tables |
| `phone` | `VARCHAR(20)` | UNIQUE NOT NULL | Natural FK in rides, sos_events, wallets |
| `full_name` | `VARCHAR(100)` | | |
| `email` | `VARCHAR(255)` | | |
| `gender` | `VARCHAR(20)` | | Used for gender-safe ride filtering |
| `dob` | `VARCHAR(50)` | | |
| `aadhaar_number` | `VARCHAR(30)` | | |
| `profile_photo_url` | `TEXT` | | |
| `has_biometric` | `BOOLEAN` | DEFAULT FALSE | |
| `current_latitude` | `DECIMAL(10,8)` | | |
| `current_longitude` | `DECIMAL(11,8)` | | |
| `current_location_address` | `TEXT` | | |
| `is_active` | `BOOLEAN` | DEFAULT TRUE | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | Auto-updated by trigger |

---

### `drivers`
Driver accounts. Shared with Go mobile backend.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | Integer PK |
| `full_name` | `VARCHAR(100)` | | |
| `phone` | `VARCHAR(20)` | UNIQUE NOT NULL | |
| `email` | `VARCHAR(100)` | | |
| `gender` | `VARCHAR(20)` | | |
| `dob` | `VARCHAR(50)` | | |
| `aadhaar_number` | `VARCHAR(30)` | UNIQUE | |
| `driving_licence_number` | `VARCHAR(50)` | UNIQUE | |
| `rc_number` | `VARCHAR(50)` | UNIQUE | |
| `profile_photo_url` | `TEXT` | | |
| `is_verified` | `BOOLEAN` | DEFAULT FALSE | |
| `rating` | `DECIMAL(3,2)` | DEFAULT 5.00 | Running average |
| `is_active` | `BOOLEAN` | DEFAULT TRUE | |
| `vehicle_type` | `VARCHAR(50)` | | |
| `fcm_token` | `TEXT` | | Synced from fcm_tokens by trackingController |
| `is_online` | `BOOLEAN` | DEFAULT FALSE | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | Auto-updated by trigger |

---

### `vehicles`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | |
| `driver_id` | `INTEGER` | FK → drivers(id) CASCADE | |
| `vehicle_type` | `VARCHAR(50)` | NOT NULL | Bike, Auto, Cab, Cab EV, Cab XL |
| `plate_number` | `VARCHAR(30)` | UNIQUE NOT NULL | |
| `model` | `VARCHAR(100)` | | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `driver_locations`
One row per driver, upserted on GPS update.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `driver_id` | `INTEGER` | PK, FK → drivers(id) CASCADE | |
| `latitude` | `DECIMAL(10,8)` | | |
| `longitude` | `DECIMAL(11,8)` | | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `driver_documents`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `doc_id` | `SERIAL` | PK | |
| `driver_id` | `INTEGER` | FK → drivers(id) CASCADE | |
| `doc_type` | `VARCHAR(50)` | | DRIVING_LICENCE, AADHAAR, RC_BOOK, POLICE_CLEARANCE |
| `extracted_data` | `JSONB` | | Raw OCR/extracted data |
| `verification_status` | `VARCHAR(20)` | DEFAULT 'PENDING' | PENDING, APPROVED, REJECTED, RE_UPLOAD |
| `uploaded_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `driver_wallets`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `wallet_id` | `SERIAL` | PK | |
| `driver_id` | `INTEGER` | UNIQUE FK → drivers(id) CASCADE | |
| `balance` | `NUMERIC(12,2)` | DEFAULT 0.00 | Current withdrawable balance |
| `total_earnings` | `NUMERIC(12,2)` | DEFAULT 0.00 | All-time earnings; trigger on UPDATE |
| `last_settled_at` | `TIMESTAMP` | | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | Auto-updated by trigger |

**Trigger:** `trg_sync_driver_wallet_ledger` — fires after UPDATE OF total_earnings, writes to `driver_wallet_transactions`.

---

### `customer_wallets`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | |
| `customer_phone` | `VARCHAR(20)` | UNIQUE FK → users(phone) CASCADE | |
| `balance` | `NUMERIC(12,2)` | DEFAULT 0.00 | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `customer_wallet_transactions`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | |
| `customer_phone` | `VARCHAR(20)` | FK → users(phone) SET NULL | |
| `type` | `VARCHAR(30)` | | topup, withdrawal, payment, refund, bonus |
| `amount` | `NUMERIC(12,2)` | NOT NULL | |
| `balance_after` | `NUMERIC(12,2)` | | |
| `description` | `TEXT` | | |
| `razorpay_payment_id` | `VARCHAR(100)` | | |
| `status` | `VARCHAR(20)` | DEFAULT 'completed' | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `rides`
Core operational table.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | `rideNumber = CONCAT('RK-', LPAD(id::text,4,'0'))` (computed, not stored) |
| `customer_phone` | `VARCHAR(20)` | FK → users(phone) SET NULL | |
| `driver_id` | `INTEGER` | FK → drivers(id) SET NULL | |
| `pickup_lat` | `DECIMAL(10,8)` | | |
| `pickup_lng` | `DECIMAL(11,8)` | | |
| `pickup_address` | `TEXT` | | |
| `drop_lat` | `DECIMAL(10,8)` | | |
| `drop_lng` | `DECIMAL(11,8)` | | |
| `drop_address` | `TEXT` | | |
| `vehicle_type` | `VARCHAR(50)` | | |
| `distance_km` | `DECIMAL(8,3)` | | |
| `estimated_fare` | `NUMERIC(10,2)` | | |
| `driver_earnings` | `NUMERIC(10,2)` | | |
| `status` | `VARCHAR(50)` | DEFAULT 'requested' | requested, searching, driver_assigned, driver_arriving, arrived_pickup, waiting_for_otp, accepted, in_progress, completed, cancelled, expired |
| `transaction_id` | `VARCHAR(100)` | | UPI/payment gateway ref |
| `upi_id` | `VARCHAR(100)` | | |
| `pickup_otp` | `VARCHAR(10)` | | |
| `payment_method` | `VARCHAR(20)` | | cash, wallet, upi, card |
| `is_picked_up` | `INTEGER` | DEFAULT 0 | |
| `is_dropped` | `INTEGER` | DEFAULT 0 | |
| `male_passengers` | `INTEGER` | DEFAULT 0 | |
| `female_passengers` | `INTEGER` | DEFAULT 0 | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | Auto-updated by trigger |

**Trigger:** `trg_sync_payment_ledger` — fires when status → 'completed', writes idempotent record to `payments`.

---

### `sos_events`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | |
| `ride_id` | `INTEGER` | FK → rides(id) SET NULL | Integer FK (raw SQL table) |
| `customer_phone` | `VARCHAR(20)` | FK → users(phone) SET NULL | |
| `lat` | `DECIMAL(10,8)` | | |
| `lng` | `DECIMAL(11,8)` | | |
| `status` | `VARCHAR(30)` | DEFAULT 'active' | active, acknowledged, resolved, false_alarm |
| `reason` | `TEXT` | | Trigger reason description |
| `resolution` | `TEXT` | | Resolution notes |
| `notes` | `TEXT` | | Admin notes |
| `triggered_by` | `VARCHAR(20)` | DEFAULT 'customer' | customer, admin, system |
| `priority` | `VARCHAR(20)` | DEFAULT 'critical' | |
| `acknowledged_at` | `TIMESTAMP` | | |
| `resolved_at` | `TIMESTAMP` | | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `emergency_contacts`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | |
| `customer_phone` | `VARCHAR(20)` | FK → users(phone) CASCADE | |
| `contact_phone` | `VARCHAR(20)` | NOT NULL | |
| `contact_name` | `VARCHAR(100)` | | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |
| — | — | UNIQUE(customer_phone, contact_phone) | |

---

### `otp_storage`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `phone` | `VARCHAR(20)` | PK | One active OTP per phone |
| `otp` | `VARCHAR(10)` | NOT NULL | |
| `created_at` | `TIMESTAMP` | DEFAULT NOW() | |

---

### `fcm_tokens`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `SERIAL` | PK | |
| `phone` | `VARCHAR(20)` | NOT NULL | |
| `user_type` | `VARCHAR(20)` | DEFAULT 'driver' | driver, customer |
| `fcm_token` | `TEXT` | NOT NULL | |
| `updated_at` | `TIMESTAMP` | DEFAULT NOW() | |
| — | — | UNIQUE(phone, user_type) | |

---

## Admin-Owned Prisma Tables

*All use `TEXT` primary keys (cuid format).*

### `roles`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | cuid |
| `name` | `TEXT UNIQUE` | super_admin, operations_manager, etc. |
| `description` | `TEXT` | |
| `is_system` | `BOOLEAN` | TRUE for built-in roles |
| `created_at` | `TIMESTAMP(3)` | |
| `updated_at` | `TIMESTAMP(3)` | Prisma @updatedAt |

### `permissions`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `name` | `TEXT UNIQUE` | e.g. 'rides.read' |
| `module` | `TEXT` | e.g. 'rides' |
| `description` | `TEXT` | |
| `created_at` | `TIMESTAMP(3)` | |

### `role_permissions`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `role_id` | `TEXT FK → roles` | CASCADE |
| `permission_id` | `TEXT FK → permissions` | CASCADE |
| — | UNIQUE(role_id, permission_id) | |

### `admins`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `email` | `TEXT UNIQUE` | |
| `password_hash` | `TEXT` | bcrypt hash |
| `name` | `TEXT` | |
| `role_id` | `TEXT FK → roles` | RESTRICT |
| `phone` | `TEXT` | |
| `avatar_url` | `TEXT` | |
| `last_login_at` | `TIMESTAMP(3)` | |
| `last_login_ip` | `TEXT` | |
| `is_active` | `BOOLEAN` | DEFAULT TRUE |
| `theme` | `TEXT` | DEFAULT 'light' |
| `email_notifications` | `BOOLEAN` | DEFAULT TRUE |
| `push_notifications` | `BOOLEAN` | DEFAULT TRUE |
| `created_at` | `TIMESTAMP(3)` | |
| `updated_at` | `TIMESTAMP(3)` | |

### `refresh_tokens`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `jti` | `TEXT UNIQUE` | JWT ID |
| `admin_id` | `TEXT FK → admins` | CASCADE |
| `ip` | `TEXT` | |
| `user_agent` | `TEXT` | |
| `expires_at` | `TIMESTAMP(3)` | |
| `revoked_at` | `TIMESTAMP(3)` | NULL = active |
| `created_at` | `TIMESTAMP(3)` | |

### `admin_activity_logs`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `admin_id` | `TEXT FK → admins` | CASCADE |
| `action` | `TEXT` | create, update, delete, sos_acknowledge, etc. |
| `resource` | `TEXT` | rides, drivers, customers, etc. |
| `resource_id` | `TEXT` | |
| `details` | `TEXT` | |
| `ip_address` | `TEXT` | |
| `user_agent` | `TEXT` | |
| `created_at` | `TIMESTAMP(3)` | |

### `payments`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `transaction_id` | `TEXT UNIQUE` | Idempotency key for triggers |
| `ride_id` | `TEXT` | Soft ref: rides.id::text |
| `customer_id` | `TEXT` | Soft ref: users.id::text |
| `driver_id` | `TEXT` | Soft ref: drivers.id::text |
| `type` | `TEXT` | ride_payment, wallet_topup, withdrawal, refund, driver_payout |
| `amount` | `NUMERIC(12,2)` | |
| `fee` | `NUMERIC(12,2)` | DEFAULT 0 |
| `net_amount` | `NUMERIC(12,2)` | |
| `method` | `TEXT` | cash, wallet, upi, card, app |
| `status` | `TEXT` | completed, pending, failed, refunded |
| `description` | `TEXT` | |
| `metadata` | `TEXT` | JSON string |
| `created_at` | `TIMESTAMP(3)` | |
| `updated_at` | `TIMESTAMP(3)` | |

### `driver_subscriptions`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `driver_id` | `TEXT` | Soft ref: drivers.id::text |
| `vehicle_type` | `TEXT` | bike, auto, cab, cab_ev, cab_xl |
| `plan_type` | `TEXT` | daily, weekly, monthly |
| `price` | `NUMERIC(10,2)` | |
| `start_date` | `TIMESTAMP(3)` | |
| `expiry_date` | `TIMESTAMP(3)` | |
| `status` | `TEXT` | active, expired, cancelled |
| `payment_method` | `TEXT` | |
| `auto_renew` | `BOOLEAN` | DEFAULT FALSE |
| `created_at` | `TIMESTAMP(3)` | |
| `updated_at` | `TIMESTAMP(3)` | |

### `auto_recharge_settings`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `driver_id` | `TEXT UNIQUE` | Soft ref: drivers.id::text |
| `is_enabled` | `BOOLEAN` | DEFAULT FALSE |
| `threshold` | `NUMERIC(10,2)` | Recharge triggers when balance < threshold |
| `recharge_amount` | `NUMERIC(10,2)` | |
| `razorpay_customer_id` | `TEXT` | |
| `razorpay_payment_method_id` | `TEXT` | |
| `mandate_id` | `TEXT` | |
| `mandate_status` | `TEXT` | inactive, pending, active, cancelled, failed |
| `last_recharged_at` | `TIMESTAMP(3)` | |
| `created_at` | `TIMESTAMP(3)` | |
| `updated_at` | `TIMESTAMP(3)` | |

### `vehicle_fares`

| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | |
| `region` | `TEXT` | e.g. 'Delhi NCR' |
| `vehicle_type` | `TEXT` | |
| `base_fare` | `NUMERIC(10,2)` | |
| `per_km` | `NUMERIC(8,4)` | |
| `special_rule_enabled` | `BOOLEAN` | |
| `special_distance` | `NUMERIC(8,2)` | |
| `special_base_fare` | `NUMERIC(10,2)` | |
| `special_per_km` | `NUMERIC(8,4)` | |
| `is_active` | `BOOLEAN` | DEFAULT TRUE |
| `created_at` | `TIMESTAMP(3)` | |
| `updated_at` | `TIMESTAMP(3)` | |
| — | UNIQUE(region, vehicle_type) | |

---

## Index Summary

| Table | Index | Type | Purpose |
|---|---|---|---|
| users | idx_users_phone | B-tree | Phone lookup (FK join) |
| drivers | idx_drivers_is_online | B-tree | Live tracking query |
| rides | idx_rides_active_status | Partial B-tree | getLive endpoint |
| rides | idx_rides_completed_fare | Partial B-tree | Analytics aggregates |
| ride_events | idx_ride_events_cancel | Partial B-tree | cancelEventMeta subquery |
| driver_subscriptions | idx_driver_subs_driver_int | Functional | `d.id::text = s.driver_id` join |
| auto_recharge_settings | idx_ar_settings_driver_int | Functional | `d.id::text = s.driver_id` join |
| driver_wallet_transactions | idx_dwt_driver_int | Functional | `d.id::text = t.driver_id` join |
| payments | idx_payments_ride_int | Conditional Functional | `rides.id::text = p.ride_id` join |
| payments | idx_payments_customer_int | Conditional Functional | `users.id::text = p.customer_id` join |
| driver_ratings | idx_dr_ratings_driver_int | Functional | Rating aggregate by driver |

---

## Trigger Reference

| Trigger Name | Table | Event | Function |
|---|---|---|---|
| `trg_notify_users` | users | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_drivers` | drivers | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_vehicles` | vehicles | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_driver_docs` | driver_documents | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_driver_locations` | driver_locations | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_driver_wallets` | driver_wallets | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_customer_wallets` | customer_wallets | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_rides` | rides | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_notify_sos_events` | sos_events | AFTER INSERT/UPDATE/DELETE | notify_torkk_admin_event() |
| `trg_sync_payment_ledger` | rides | AFTER INSERT/UPDATE OF status, transaction_id, upi_id, estimated_fare, driver_id | sync_torkk_payment_ledger() |
| `trg_sync_driver_wallet_ledger` | driver_wallets | AFTER UPDATE OF total_earnings | sync_torkk_driver_wallet_ledger() |
| `trg_set_updated_at` | users, drivers, rides, payments, etc. | BEFORE UPDATE | set_updated_at() |
