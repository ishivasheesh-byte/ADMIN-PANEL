# Torkk Admin Panel Backend

Admin API + realtime dashboard backend for the Torkk women-only ride-hailing platform.

## Stack

- **Express 5** REST API + **Socket.IO** realtime layer
- **Prisma 5** — admin-only tables
- **pg** (raw SQL) — shared app tables on `torkk_db`
- **Redis (ioredis)** — live driver locations, ride tracking, token blocklist, BullMQ queues, and cross-instance Socket.IO broadcasts (required in production; local development can fall back to memory)
- **Firebase Admin** (push), **Cloudinary** (uploads), **Razorpay** (payments), **Nodemailer** (email)

## Shared Database Contract (`torkk_db`)

`torkk_db` is **shared** with the customer-app Go backend (`trokk-user-BE`). The two backends coexist on one Postgres database:

| Backend | Owns / manages |
|---|---|
| **Go app backend** (`trokk-user-BE`) | App tables: `users`, `drivers`, `vehicles`, `rides`, `driver_wallets`, `sos_events`, `driver_documents`, `driver_locations`, `coupon_redemptions`, `payments`, `auto_recharge_settings`, `driver_ratings`, `driver_subscriptions`, etc. |
| **This admin backend** | Admin-only tables created from the trimmed Prisma schema: `admins`, `roles`, `permissions`, `notifications`, `support_tickets`, `coupons`, `platform_settings`, `driver_telemetry`, `ride_locations`, `device_tokens`, etc. |

The Prisma schema contains **admin tables only**. App tables are accessed with raw SQL through `src/config/pg.js` — never through Prisma.

### ⚠️ CRITICAL: Never run `prisma db push`

`prisma db push` **drops every table that is not in the Prisma schema**. Because the schema is admin-only, running it would delete all real app tables (`users`, `drivers`, `rides`, …). The same applies to `prisma migrate reset` and `prisma db pull` with write access.

- `npm run db:migrate`, `npm run db:reset` are intentionally **no-ops** with a warning.
- Use `npm run db:setup` instead (idempotent, see below).

## Setup

### 1. Install dependencies

```bash
npm install
npm run db:generate   # npx prisma generate (creates the admin Prisma client)
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in:

```env
DATABASE_URL=postgresql://postgres:****@localhost:5432/torkk_db?sslmode=disable
JWT_SECRET=...
PORT=5000
REDIS_URL=redis://localhost:6379        # required in production; optional for local development
GOOGLE_MAPS_API_KEY=...                 # optional
FIREBASE_PROJECT_ID=...                 # optional
CLOUDINARY_URL=...
RAZORPAY_KEY_ID=... / RAZORPAY_KEY_SECRET=...
SUPER_ADMIN_EMAIL=... / SUPER_ADMIN_PASSWORD=...
```

### 3. Create / refresh the database (idempotent)

```bash
npm run db:setup     # node db/createDb.js
```

`db/createDb.js` is safe to re-run any number of times:

1. Creates database `torkk_db` if missing.
2. Applies the app-table DDL from `db/torkk_db_ddl.sql` (declarative `CREATE TABLE`/`CREATE INDEX`).
3. Seeds reference app data from `db/torkk_db_seed.sql`.
4. Applies admin tables from `db/admin_tables.sql` — idempotent:
   - `CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`
   - constraints added only if they don't already exist

It never alters or drops existing app tables, so existing production data is preserved.

> Note: `db/createDb.js` only supports a local PostgreSQL host and reads credentials from `DATABASE_URL` or the `PGHOST` / `PGPORT` / `PGUSER` / `PGPASSWORD` variables in `.env`.

### 4. Start

```bash
npm run dev     # or npm start
```

On boot the server:
- connects to `torkk_db` (Prisma admin client + pg pool)
- bootstraps RBAC (roles/permissions, creates the super admin from `.env`)
- seeds fare configuration
- starts notification + auto-recharge schedulers
- connects Redis (required in production; local development can fall back to in-memory storage), initializes BullMQ queues and the Socket.IO Redis adapter
- listens on `PORT` (default 5000)

## Data Access Rules

- **Integer-string cast convention** for joins between app tables (integer `id`) and admin tables (text `driver_id` / `customer_id`): `drivers.id::text = admin_table.driver_id`.
- `src/config/pg.js` exports `query`, `q1` (single row), `tx` (pg transaction) plus `pool`. Results are auto-camelCased via `mapRow`.
- Node-postgres coerces string params to the column type automatically, so `WHERE id = $1` works with both number and string ids.
- Real ride `status` values (from the Go backend): `requested`, `accepted`, `in_progress`, `completed`, `cancelled`. (Seed data also contains some `ongoing` rows.)
- Driver display status is computed in SQL:
  `CASE WHEN NOT is_active THEN 'suspended' WHEN is_online THEN 'online' ELSE 'offline' END`.
- `drivers` has no `city` column and no password — only the admin tables carry password hashes.

### Contextual location and weather notifications

Saved alert zones are evaluated by the backend scheduler. The scheduler reuses the zone's cached Open-Meteo result for geofence arrivals and rain alerts. A customer entering a zone during rain receives one combined arrival-and-weather push; that customer is excluded from a separate rain push for that zone during the configured zone cooldown. Existing geofence entry tracking and zone cooldowns prevent repeat arrival prompts while a customer remains inside.

Contextual pushes respect the notification controls in the admin Notifications page: automatic location/weather switches, a daily recipient cap, quiet hours, and editable message templates. Manual nearby weather sends are separate from the scheduler and remain available even when automatic weather alerts are paused; they still respect the daily cap and quiet hours. Saved values are stored in `platform_settings`; environment variables provide defaults until an admin saves values. Arrival templates support `{area}` and `{rainLevel}`; weather templates also support `{rainMm}`, `{temperature}`, `{humidity}`, `{wind}`, and `{audienceNote}`. The customer app must continue submitting permitted, fresh location updates and register an FCM token for targeted delivery.

### Known caveats

- **Transaction boundary**: inside `prisma.$transaction`, pg `query`/`q1`/`tx` calls use the pg pool and are **not** part of the Prisma transaction. This affects wallet-balance writes in `autoRechargeScheduler.js` / `paymentGatewayController.js` (functional, but not atomic with the Prisma writes). Review if strict atomicity is required.
- **Dev-only utilities** `src/utils/seed.js` and `src/utils/seedMockLocations.js` still reference the removed Prisma app models. They are not loaded at startup (`app.js` only calls `bootstrap()` + `seedFare()`); do not invoke them against the real schema. Seed via `npm run db:setup` instead.

## Realtime / Schedulers

- `src/config/socket.js` — driver auth via the `drivers` table; city rooms, ride subscriptions, live driver location events.
- `src/config/redis.js` — driver location store, ride tracking, token blocklist, geo search (`findDriversNearby`); in-memory fallback is limited to non-production environments.
- `src/services/notificationScheduler.js` — polls DB for pending notifications every 30s.
- `src/services/autoRechargeScheduler.js` — checks `auto_recharge_settings` every 60s and triggers Razorpay auto-debit top-ups.
- `src/services/queueService.js` — BullMQ queues; direct-execution fallback is limited to local development.

## Useful scripts

| Script | What it does |
|---|---|
| `npm run dev` / `npm start` | Run the API |
| `npm run db:setup` | Idempotent create/refresh of `torkk_db` (app DDL + seed + admin tables) |
| `npm run db:generate` | Regenerate the admin Prisma client |
| `npm run db:migrate` | **No-op** (db is shared with the Go backend — use `db:setup`) |
| `npm run db:reset` | **No-op** (would drop real app tables) |
# Service area availability notifications

The authenticated admin API manages service areas at `/api/admin/service-areas`.
New areas are created inactive; activating an inactive area commits both the
activation and a location-notification outbox row before calling the Go API at
`POST ${GO_BACKEND_URL}/internal/v1/location/areas/{areaID}/notify`.

Set `GO_INTERNAL_API_KEY` to the shared secret expected by Go. Failed calls are
logged and retried with exponential backoff from the durable outbox. Area and
outbox tables are created by backend startup and are also defined in
`db/location_service_areas.sql`.
