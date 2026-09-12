# Torkk Admin Panel — Database Requirements

## Overview

This document specifies the complete database requirements for the Torkk Admin Panel backend, derived from direct analysis of every controller, service, middleware, and Prisma schema in the repository.

- **Database**: PostgreSQL 14+
- **Database Name**: `torkk_db`
- **Character Set**: UTF-8
- **Schema**: `public`
- **ORM**: Prisma (admin tables) + raw `pg` client (shared mobile tables)

---

## Dual-Backend Architecture

The Torkk platform uses two backends against the same PostgreSQL database:

| Backend | Purpose | ORM / Client | Tables It Owns |
|---|---|---|---|
| **Go Mobile Backend** | Customer app, driver app | Raw SQL | `users`, `drivers`, `vehicles`, `rides`, `driver_locations`, `driver_wallets`, `customer_wallets`, etc. |
| **Node.js Admin Panel** | Admin dashboard | Prisma + raw `pg` | `admins`, `roles`, `payments`, `coupons`, `support_tickets`, etc. |

The admin panel reads and writes mobile-origin tables via raw `pg` (the `pg` npm package). It writes to admin-owned tables via Prisma. The `dbListener.js` service bridges the two via PostgreSQL `pg_notify` triggers.

---

## Table Inventory (43 Tables)

### Mobile-Origin Tables (13)

These tables are primarily written by the Go mobile backend. The admin panel reads them and may update specific fields.

| Table | Description | PKType |
|---|---|---|
| `users` | Customer/rider accounts | `SERIAL` (INT) |
| `drivers` | Driver accounts | `SERIAL` (INT) |
| `vehicles` | Driver vehicles | `SERIAL` (INT) |
| `driver_locations` | Live driver GPS (one row per driver) | `driver_id` (INT FK) |
| `driver_documents` | KYC documents | `SERIAL` (INT) |
| `driver_wallets` | Driver balance & earnings | `SERIAL` (INT) |
| `customer_wallets` | Customer wallet balance | `SERIAL` (INT) |
| `customer_wallet_transactions` | Customer wallet history | `SERIAL` (INT) |
| `rides` | Core ride records | `SERIAL` (INT) |
| `sos_events` | Emergency events | `SERIAL` (INT) |
| `emergency_contacts` | Customer emergency contacts | `SERIAL` (INT) |
| `otp_storage` | Mobile auth OTPs | `phone` (VARCHAR) |
| `fcm_tokens` | Mobile FCM push tokens | `SERIAL` (INT) |

### Admin-Owned Prisma Tables (30)

These tables are created and managed by Prisma. Primary keys are `TEXT` (cuid format).

| Table | Description | Used By |
|---|---|---|
| `roles` | RBAC role definitions | auth, adminController |
| `permissions` | 53 named permissions | auth, bootstrap |
| `role_permissions` | Role ↔ Permission join | auth, bootstrap |
| `admins` | Admin user accounts | authController |
| `refresh_tokens` | JWT refresh session | authController |
| `admin_activity_logs` | All API action audit trail | auth middleware |
| `coupons` | Coupon campaigns | couponController |
| `coupon_redemptions` | Coupon usage log | couponController |
| `notifications` | Broadcast campaigns | notificationController |
| `notification_recipients` | Per-campaign recipient list | notificationController |
| `notification_logs` | Push/SMS dispatch audit | pushService, queueService |
| `admin_notifications` | In-app admin alerts | adminNotificationHelper |
| `admin_notification_reads` | Admin read receipts | notificationController |
| `support_tickets` | Customer/driver help tickets | supportController |
| `ticket_responses` | Ticket thread messages | supportController |
| `platform_settings` | Dynamic config key/value | settingsController |
| `ride_events` | Ride state machine audit | rideController |
| `surge_zones` | Surge pricing zones | Prisma schema only |
| `audit_logs` | Fare management history | fareController |
| `driver_ratings` | Post-ride ratings | driverRatingController |
| `driver_subscriptions` | Driver plan subscriptions | subscriptionController |
| `auto_recharge_settings` | Auto-recharge mandate config | autoRechargeController |
| `vehicle_fares` | Per-region fare matrix | fareController |
| `region_fare_settings` | Regional fare rules | fareController |
| `toll_routes` | Toll route config | tollRouteController |
| `device_tokens` | Admin-side FCM registry | pushService, trackingController |
| `driver_telemetry` | Driver telemetry log | trackingController |
| `ride_locations` | GPS breadcrumb log | queueService, trackingController |
| `driver_wallet_transactions` | Driver earnings ledger | driverWalletController, trigger |
| `payments` | Finance payment ledger | paymentController, trigger |

---

## Customer/Driver ID Architecture

### Customer Identification

The codebase uses **two FK patterns** for customers, both active in production:

| Pattern | Used In | Reason |
|---|---|---|
| `customer_phone VARCHAR(20)` | `rides`, `sos_events`, `customer_wallets`, `customer_wallet_transactions`, `emergency_contacts` | Mobile Go backend writes using phone as the natural key |
| `customer_id TEXT` (= `users.id::text`) | `payments`, `coupon_redemptions`, `driver_ratings`, `support_tickets` | Admin Prisma tables store integer PKs as TEXT strings |

The bridge is in `dbListener.js`:
```sql
SELECT id::text INTO customer_id_text FROM users WHERE phone = NEW.customer_phone;
```

**There is no `customers` table or view.** All customer queries target `users`.

### Driver Identification

| Pattern | Used In | Reason |
|---|---|---|
| `driver_id INTEGER` | `vehicles`, `driver_documents`, `driver_wallets`, `driver_locations` | Mobile Go backend standard |
| `driver_id TEXT` (= `drivers.id::text`) | `driver_subscriptions`, `auto_recharge_settings`, `driver_wallet_transactions`, `driver_ratings`, `driver_telemetry` | Admin Prisma String fields |

### Ride Identification

- `rides.id` is `SERIAL` (INTEGER) — internal primary key
- The human-readable code `RK-0001` is **always derived**: `CONCAT('RK-', LPAD(id::text, 4, '0'))` — never stored
- Admin tables store `ride_id TEXT` (= `rides.id::text`)

---

## RBAC Requirements

### Roles (7)

| Role | Description |
|---|---|
| `super_admin` | Full access to all 53 permissions |
| `operations_manager` | Day-to-day rides/drivers/customers/support |
| `support_executive` | Customer/driver support only |
| `kyc_verifier` | Driver document verification only |
| `finance` | Payments, refunds, wallet, coupons |
| `analytics_viewer` | Read-only analytics and fare view |
| `safety_team` | SOS events, live tracking, emergency response |

### Permissions (53 across 19 modules)

| Module | Permissions |
|---|---|
| auth | login |
| customers | read, update, delete, suspend |
| drivers | read, create, update, delete, suspend |
| kyc | read, verify, reject |
| rides | read, create, update, cancel |
| payments | read, refund |
| wallet | read, topup, withdraw |
| coupons | read, create, update, delete |
| notifications | read, create, update, delete, send |
| analytics | read |
| support | read, create, update, reply, close |
| tracking | read, simulate |
| admins | read, create, update, delete |
| roles | read, manage |
| logs | read |
| fare | read, update |
| settings | read, update |
| subscriptions | read, create, update |
| sos | trigger, manage |

---

## Real-Time Events (pg_notify Triggers)

Three PostgreSQL triggers bridge mobile-backend writes to the admin Socket.IO system:

| Trigger | Table | Function | Purpose |
|---|---|---|---|
| `trg_notify_*` (9 triggers) | users, drivers, vehicles, etc. | `notify_torkk_admin_event()` | pg_notify → dbListener → Socket.IO |
| `trg_sync_payment_ledger` | rides | `sync_torkk_payment_ledger()` | Ride completion → payments ledger (idempotent) |
| `trg_sync_driver_wallet_ledger` | driver_wallets | `sync_torkk_driver_wallet_ledger()` | Earnings update → driver_wallet_transactions |

All triggers use `CREATE OR REPLACE` and are installed idempotently.

---

## Financial Data Requirements

All monetary amounts use `NUMERIC(12,2)` (not `FLOAT`). This prevents floating-point rounding errors in fare calculations, wallet balances, and payment amounts.

| Table | Financial Columns |
|---|---|
| `payments` | `amount`, `fee`, `net_amount` |
| `driver_wallets` | `balance`, `total_earnings` |
| `customer_wallets` | `balance` |
| `rides` | `estimated_fare`, `driver_earnings` |
| `driver_subscriptions` | `price` |
| `vehicle_fares` | `base_fare`, `per_km`, `special_base_fare`, `special_per_km` |
| `region_fare_settings` | `waiting_charge`, `platform_fee_min`, `platform_fee_max`, `fixed_toll_amount` |
| `toll_routes` | `toll_amount` |
| `coupons` | `discount_value`, `max_discount`, `min_fare` |
| `auto_recharge_settings` | `threshold`, `recharge_amount` |

---

## Platform Settings Requirements

The following keys must exist in `platform_settings` for the admin panel to operate:

| Key | Category | Type | Default |
|---|---|---|---|
| `platform_name` | general | string | Torkk |
| `platform_email` | general | string | support@torkk.com |
| `platform_phone` | general | string | +91 80 4567 8900 |
| `platform_city` | general | string | Bengaluru |
| `time_format` | general | string | 12h |
| `date_format` | general | string | dd/mm/yyyy |
| `platform_fee_percent` | rides | number | 20 |
| `min_fare` | rides | number | 50 |
| `max_ride_distance_km` | rides | number | 100 |
| `auto_assign_drivers` | rides | boolean | true |
| `surge_pricing_enabled` | rides | boolean | false |
| `driver_withdrawal_min` | wallet | number | 500 |
| `wallet_topup_max` | wallet | number | 10000 |
| `driver_payout_schedule` | wallet | string | weekly |
| `maintenance_mode` | system | boolean | false |
| `maintenance_message` | system | string | (maintenance text) |
| `force_update_version` | system | string | (empty) |
| `driver_approval_required` | system | boolean | true |
| `subscription_plans` | subscriptions | json | (15 plan objects) |

---

## Subscription Architecture

Driver subscription plans are **not stored as database rows** — they are stored as a single JSON blob in `platform_settings` under `key = 'subscription_plans'`.

The format is:
```json
[
  {"vehicleType": "bike", "planType": "daily", "price": 35, "label": "Bike - Daily", "status": "active"},
  ...15 total entries for bike/auto/cab/cab_ev/cab_xl × daily/weekly/monthly
]
```

Admin UI can create new vehicle categories or modify prices; these operations upsert this JSON blob in `platform_settings`.

Individual driver subscriptions are stored in `driver_subscriptions` (one row per active/historical subscription per driver).

---

## Minimum Seeded Reference Data

Before the admin panel can operate, the following minimum data must exist:

| Data | Minimum Count |
|---|---|
| Permissions | 53 |
| Roles | 7 |
| Role-permission assignments | 53+ (super_admin gets all 53) |
| Admin accounts | 1 (super_admin) |
| Platform settings | 18 |
| Subscription plans JSON | 1 (JSON blob with ≥15 entries) |
| Vehicle fares (any region) | 1+ |
| Region fare settings | 1+ |
