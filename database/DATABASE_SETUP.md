# Torkk Admin Panel — Database Setup Guide

## Prerequisites

- PostgreSQL 14 or higher installed
- `psql` CLI available in PATH
- Node.js 18+ (for setup/validate scripts)
- Admin panel backend repository cloned

---

## Step 1 — Create the Database

Connect to PostgreSQL as a superuser and create the database:

```bash
psql -U postgres
```

```sql
CREATE DATABASE torkk_db
  ENCODING 'UTF8'
  LC_COLLATE 'en_US.UTF-8'
  LC_CTYPE 'en_US.UTF-8'
  TEMPLATE template0;

GRANT ALL PRIVILEGES ON DATABASE torkk_db TO postgres;
\q
```

> **Windows users**: If you get a locale error, use `LC_COLLATE 'C' LC_CTYPE 'C'` instead.

---

## Step 2 — Configure Environment

Create or update your `.env` file in the `backend/` directory:

```env
# Database
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/torkk_db

# JWT
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_REFRESH_SECRET=your-super-secret-refresh-key-min-32-chars
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Admin credentials (optional — fallback torkk@admin.in is always seeded)
SUPER_ADMIN_EMAIL=admin@yourdomain.com
SUPER_ADMIN_PASSWORD=YourStrongPassword123!
SUPER_ADMIN_NAME=System Admin

# Redis (optional — app works without it)
REDIS_URL=redis://localhost:6379

# Node
NODE_ENV=development
PORT=5000
```

---

## Step 3 — Run the Automated Setup

From the repository root (admin-panel-main):

```bash
# Install dependencies first (if not done)
cd backend && npm install && cd ..

# Check environment and files without executing
node database/setup_database.js --check

# Run the full setup
node database/setup_database.js

# Optional: verbose output
node database/setup_database.js --verbose
```

The setup script runs SQL files in this order:
1. `002_create_extensions.sql` — pgcrypto, uuid-ossp
2. `003_create_types.sql` — helper functions
3. `004_create_tables.sql` — all 43 tables
4. `005_create_indexes.sql` — all indexes
5. `006_create_constraints.sql` — triggers and functions
6. `007_seed_admin.sql` — RBAC roles, permissions, admin account
7. `008_seed_reference_data.sql` — platform settings, fares, regions

---

## Step 4 — Start the Backend

```bash
cd backend
npm run dev
```

On startup, `bootstrap.js` automatically:
- Syncs all 53 permissions (adds any missing)
- Syncs all 7 roles and their permission assignments
- Sets the correct bcrypt password hash for admin accounts

This means the admin panel is self-healing — even if `007_seed_admin.sql` seeded a placeholder password hash, the app will correct it on first boot.

---

## Step 5 — Validate the Setup

```bash
node database/validate_database.js
```

This runs 15 validation checks and reports:
- ✅ All 43 tables exist
- ✅ All 53 permissions seeded
- ✅ All 7 roles seeded
- ✅ Triggers installed
- ✅ Financial columns are NUMERIC
- ✅ Admin account exists
- ✅ Platform settings seeded
- etc.

---

## Step 6 — Log In

Open the admin panel frontend (default: `http://localhost:3000`).

**Default credentials:**
```
Email:    torkk@admin.in
Password: Torkkwomen@2026#
```

> ⚠️ Change these credentials immediately in production. Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` environment variables.

---

## Development Data (Optional)

To seed sample users, drivers, rides, and coupons for local development:

```bash
psql -d torkk_db -f database/009_seed_development_data.sql
```

> ⚠️ **NEVER run `009_seed_development_data.sql` in production.**

---

## Manual Setup (Without the Script)

If you prefer to run SQL files manually:

```bash
# Connect to torkk_db
psql -U postgres -d torkk_db

# Run each file in order
\i database/002_create_extensions.sql
\i database/003_create_types.sql
\i database/004_create_tables.sql
\i database/005_create_indexes.sql
\i database/006_create_constraints.sql
\i database/007_seed_admin.sql
\i database/008_seed_reference_data.sql
```

---

## Resetting the Database (Development Only)

If you need a completely clean slate during development:

```sql
-- Connect as postgres superuser
DROP DATABASE IF EXISTS torkk_db;
CREATE DATABASE torkk_db ENCODING 'UTF8' TEMPLATE template0;
```

Then re-run the setup script.

> ⚠️ This destroys all data. Never do this in production.

---

## Updating an Existing Database

The setup script is **idempotent** — running it again on an existing database is safe. All SQL uses:
- `CREATE TABLE IF NOT EXISTS`
- `CREATE INDEX IF NOT EXISTS`
- `CREATE OR REPLACE FUNCTION`
- `INSERT ... ON CONFLICT DO NOTHING`

For schema changes to existing columns (e.g. adding a column), write a new migration file and add it to the `SQL_FILES` list in `setup_database.js`.

---

## Production Checklist

- [ ] `DATABASE_URL` set in production environment
- [ ] `JWT_SECRET` is random, ≥32 characters, never committed to Git
- [ ] `JWT_REFRESH_SECRET` is a different random value from `JWT_SECRET`
- [ ] Default admin password changed after first login
- [ ] `NODE_ENV=production` set
- [ ] `009_seed_development_data.sql` never executed in production
- [ ] Database backups configured (daily minimum)
- [ ] PostgreSQL connection pool size tuned for production load
- [ ] Indexes verified with `node database/validate_database.js`

---

## Troubleshooting

### `psql: command not found`
Install PostgreSQL client tools:
- Windows: install from https://www.postgresql.org/download/windows/
- Add `C:\Program Files\PostgreSQL\16\bin` to PATH

### `Error: role "postgres" does not exist`
Use your actual PostgreSQL username: `psql -U <username>`

### `connection refused` error
PostgreSQL service is not running:
- Windows: `Start-Service postgresql*` (PowerShell as admin)
- Linux/Mac: `sudo service postgresql start`

### `gen_cuid() does not exist`
Run `003_create_types.sql` before `007_seed_admin.sql`.

### `database "torkk_db" does not exist`
Run Step 1 first (create the database manually — it cannot be auto-created inside a transaction).

### Prisma migration conflicts
This schema is intentionally NOT managed by `prisma migrate`. Do NOT run `prisma db push` or `prisma migrate dev` — these would try to alter mobile-backend-owned tables. Use the SQL files in this directory instead.
