# Torkk Admin Panel — Database Architecture Decisions

## Decision Log

This document records every significant design decision made during the creation of `torkk_db`, including the evidence used to make each decision and alternatives that were rejected.

---

## DEC-001: No `customers` Table or View

**Decision:** Do not create a `customers` table or `customers` compatibility view.

**Evidence:**
- Zero SQL queries in any controller reference `FROM customers` or `JOIN customers`
- `customerController.js` uses `FROM users u` exclusively
- `paymentController.js` uses `LEFT JOIN users c ON c.id::text = p.customer_id`
- `sosController.js` uses `LEFT JOIN users c ON c.phone = s.customer_phone`
- The word "customers" appears only in JavaScript variable names (`const customers = ...`) and frontend route names (`/customers`) — never as a SQL table reference

**Rejected alternative:** Create a `customers AS SELECT * FROM users` view for compatibility. Rejected because there are no consumers of such a view in active code.

---

## DEC-002: Dual Customer Identifier Architecture

**Decision:** Maintain both `customer_phone VARCHAR(20)` (FK to `users.phone`) and `customer_id TEXT` (= `users.id::text`) as separate FK patterns in separate tables. Do not consolidate.

**Evidence:**
- `rideController.js` line 417: `INSERT INTO rides (customer_phone, driver_id, ...)` — phone is the stored FK for rides
- `paymentController.js` PAYMENT_BASE: `LEFT JOIN users c ON c.id::text = p.customer_id` — id::text is the FK for payments
- `dbListener.js` line 25: `SELECT id::text INTO customer_id_text FROM users WHERE phone = NEW.customer_phone` — this is the production bridge

**Why two patterns exist:** The Go mobile backend (which created the `rides` table schema) uses phone as the natural business key. Prisma (which created `payments`) generates TEXT string IDs. The dbListener bridge function translates between them at runtime.

**Consolidation is impossible** without rewriting the Go mobile backend schema, which is out of scope.

---

## DEC-003: SERIAL Primary Keys for Mobile Tables, TEXT for Prisma Tables

**Decision:**
- `users.id`, `drivers.id`, `rides.id` → `SERIAL` (INTEGER)
- All admin Prisma tables (`admins`, `roles`, `payments`, etc.) → `TEXT` (cuid-compatible)

**Evidence:**
- `driverController.js` line 215: `const id = parseInt(req.params.id, 10)` → confirms INTEGER
- `rideController.js` RIDE_FROM: `LEFT JOIN driver_ratings dr ON dr.ride_id = r.id::text` → confirms INTEGER cast to TEXT for cross-table join
- `schema.prisma` all admin models use `@id @default(cuid())` which maps to `TEXT` in PostgreSQL

---

## DEC-004: No Stored `ride_code` / `rideNumber` Column

**Decision:** Do not add a `ride_code`, `ride_number`, or `rideNumber` column to the `rides` table.

**Evidence:**
- Every controller that shows a ride number computes it inline: `CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber"`
- Zero references to `rides.ride_code` or `rides.ride_number` anywhere in the codebase
- The computed value is deterministic and collision-free — storing it would be redundant

---

## DEC-005: Financial Amounts as NUMERIC(12,2)

**Decision:** All monetary amounts use `NUMERIC(12,2)` in PostgreSQL DDL, even though Prisma schema declares them as `Float`.

**Reasoning:**
- `FLOAT`/`DOUBLE PRECISION` cannot represent many decimal values exactly (e.g. ₹0.10 in binary floating-point)
- Fare calculations, platform fees, and wallet balances require exact arithmetic
- Prisma's `Float` maps to PostgreSQL `float8` — but the physical table DDL overrides this with `NUMERIC`
- PostgreSQL automatically coerces `NUMERIC` results to JavaScript `number` when read by Prisma/pg client — no application code change required

**Affected tables:** `payments`, `driver_wallets`, `customer_wallets`, `rides`, `driver_subscriptions`, `vehicle_fares`, `region_fare_settings`, `toll_routes`, `coupons`, `coupon_redemptions`, `driver_wallet_transactions`, `auto_recharge_settings`, `customer_wallet_transactions`

---

## DEC-006: Functional Indexes on TEXT-Stored Integer FKs

**Decision:** Add functional indexes `(column::int)` on TEXT columns that store integer values and are joined against INTEGER primary keys.

**Evidence of which joins need them:**
- `subscriptionController.js` SUBSCRIPTION_FROM: `LEFT JOIN drivers d ON d.id::text = s.driver_id` → `idx_driver_subs_driver_int`
- `autoRechargeController.js`: `LEFT JOIN drivers d ON d.id::text = s.driver_id` → `idx_ar_settings_driver_int`
- `trackingController.js`: queries like `WHERE d.id = ANY($1::int[])` don't need functional index (opposite direction)
- `paymentController.js` PAYMENT_BASE: `LEFT JOIN users c ON c.id::text = p.customer_id` → `idx_payments_customer_int`

**Rejected for:** `ride_events`, `driver_telemetry` — filtered and ordered by `created_at DESC` and `ride_id` directly; the integer cast index would not be used by most query patterns.

---

## DEC-007: Three Required Triggers

**Decision:** Install exactly three production triggers as defined in `dbListener.js:setupTriggers()`.

| Trigger | Idempotent | Notes |
|---|---|---|
| `sync_torkk_payment_ledger` | ✅ Yes (ON CONFLICT transaction_id DO UPDATE) | Safe for concurrent app writes |
| `sync_torkk_driver_wallet_ledger` | ⚠️ Partial (random ID) | Known: two concurrent `total_earnings` updates = two ledger rows |
| `notify_torkk_admin_event` (9 sub-triggers) | ✅ Yes (notify only, no writes) | Safe always |

The partial idempotency of the wallet ledger trigger is an **accepted known behavior** matching existing production code. Fixing it would require adding a `ride_id` column to `driver_wallets` to use as an idempotency key, which is beyond scope.

---

## DEC-008: No ENUM Types

**Decision:** All status/category fields use `VARCHAR` or `TEXT`, not PostgreSQL custom `ENUM` types.

**Reasoning:**
1. Prisma `String` fields cannot reference PostgreSQL ENUMs without a custom `@db.Enum()` annotation
2. Adding new statuses to an ENUM requires `ALTER TYPE ... ADD VALUE` which cannot run inside a transaction
3. The codebase defines status values only in JavaScript constants (`constants.js`) and string literals — no ENUM type awareness anywhere

**Status values are documented** in column comments in `004_create_tables.sql`.

---

## DEC-009: Subscription Plans in `platform_settings` (Not a Separate Table)

**Decision:** Subscription plan catalog is stored as a JSON blob in `platform_settings` under `key = 'subscription_plans'`. No separate `subscription_plans` table is created.

**Evidence:**
- `subscriptionController.js` lines 27-43: `prisma.platformSetting.findUnique({ where: { key: 'subscription_plans' } })` with `JSON.parse(setting.value)`
- `subscriptionController.js` lines 376-386: `prisma.platformSetting.upsert({ where: { key: 'subscription_plans' }, update: { value: JSON.stringify(updatedCatalog) } })`
- Zero references to any table named `subscription_plans`

---

## DEC-010: SOS `ride_id` as INTEGER FK

**Decision:** `sos_events.ride_id` is `INTEGER REFERENCES rides(id)`, not TEXT.

**Evidence:**
- `sosController.js` SOS_FROM line 30: `LEFT JOIN rides r ON r.id = s.ride_id` — integer equality, not text cast
- `sosController.js` triggerSos line 68: `INSERT INTO sos_events (ride_id, ...)` with `rideId` from `req.params.id` (integer)
- This is a raw pg query (not Prisma), so it follows the mobile-origin table pattern (INTEGER FK)

---

## DEC-011: `admin_notifications` Uses Mixed Column Naming

**Decision:** The `admin_notifications` table uses `"isRead"` and `"targetUrl"` (camelCase quoted identifiers) to match the Prisma model mapping.

**Evidence:**
- `schema.prisma` AdminNotification model uses `isRead Boolean @default(false)` and `targetUrl String?` without `@map()` annotations
- This means Prisma expects `isRead` and `targetUrl` as the actual column names in PostgreSQL (not snake_case)
- The physical DDL must use quoted camelCase to match Prisma's queries

---

## DEC-012: 7th Role (`safety_team`) Not in ROLES Enum

**Observation:** `constants.js` ROLES enum has 6 entries (`super_admin`, `operations_manager`, `support_executive`, `kyc_verifier`, `finance`, `analytics_viewer`). The `DEFAULT_ROLES` object has 7 entries — it includes `safety_team` which is missing from the enum.

**Decision:** Seed all 7 roles including `safety_team`. This matches what `bootstrap.js` does at runtime (it iterates `DEFAULT_ROLES`, not `ROLES`).

The missing entry in `ROLES` enum is a minor constants.js bug — `safety_team` is fully functional in production.

---

## DEC-013: `drivers.fcm_token` Synced via Application, Not Trigger

**Decision:** Do not create a trigger to sync `fcm_tokens ↔ drivers.fcm_token`. Use the application-layer sync in `trackingController.js` instead.

**Evidence:**
- `trackingController.js` lines 462-468: On driver device token registration, manually calls:
  ```sql
  INSERT INTO fcm_tokens (phone, user_type, fcm_token) VALUES ... ON CONFLICT DO UPDATE SET fcm_token = ...
  UPDATE drivers SET fcm_token = $1 WHERE id = $2
  ```
- Creating a trigger would duplicate this logic and could cause infinite trigger loops

---

## DEC-014: Partial Indexes for Active Rides

**Decision:** Create partial indexes on `rides(status, created_at DESC) WHERE status IN ('requested', 'searching', ...)` and `rides(status, estimated_fare, created_at DESC) WHERE status = 'completed'`.

**Reasoning:**
- `rideController.getLive()` queries only active ride statuses — partial index avoids scanning completed/cancelled rows (which are the majority at scale)
- `analyticsController.getSummary()` aggregates only `status = 'completed'` rides — partial index dramatically reduces I/O on large datasets

---

## DEC-015: `otp_storage` Primary Key is `phone`

**Decision:** `otp_storage` uses `phone VARCHAR(20) PRIMARY KEY` (not SERIAL), because there is only one active OTP per phone number at a time.

**Evidence:**
- Mobile Go backend upserts OTPs by phone: `INSERT INTO otp_storage (phone, otp) ... ON CONFLICT (phone) DO UPDATE SET otp = ...`
- The admin panel does not directly interact with this table (it's mobile-only), but must not drop or alter it
