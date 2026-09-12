# Phase 1 — Backend & Data Foundation Summary

## 1. Overview & Scope

Phase 1 established critical backend stabilization, security enforcement, and data consistency for the Torkk Admin Panel without altering the shared mobile database schema or implementing premature Phase 2/3 features.

### Core Guarantees Preserved:
- **Zero Destructive DB Changes**: No columns or tables were dropped or migrated on the shared `rides` table. `prisma db push` and `prisma migrate reset` were never executed.
- **Mobile Compatibility Preserved**: The Go mobile backend (`trokk-user-BE`) and driver mobile app continue to operate seamlessly with existing JWTs and socket connections.
- **Working Functionality Maintained**: Existing Redis presence, Socket.IO channels, and admin features remain intact.

---

## 2. Issues Fixed in Phase 1

### A. Ride Rating SQL Resolution
- **Files Modified**: `backend/src/controllers/rideHistoryController.js`, `backend/src/controllers/rideController.js`
- **Issue**: `rideHistoryController.js` and `rideController.js` previously queried `r.driver_rating` and `r.ride_feedback`. These columns do not exist on `rides`, as ratings and feedback are stored in the separate `driver_ratings` table.
- **Fix**:
  - Joined `LEFT JOIN driver_ratings dr ON dr.ride_id = r.id::text`.
  - Selected `COALESCE(dr.rating, 0)::float8 AS "rating"` and `dr.feedback AS "rideFeedback"`.
  - Updated `buildWhere` rating filter to use `dr.rating`.
  - Updated sorting to use `dr.rating`.

### B. Razorpay Webhook Raw-Body & Signature Verification
- **Files Modified**: `backend/src/app.js`, `backend/src/controllers/paymentGatewayController.js`
- **Issue**:
  - `express.json()` was previously mounted before the webhook route, parsing incoming JSON into an object before signature verification. Re-serializing parsed JSON into a string with `JSON.stringify` altered byte ordering and whitespace, breaking HMAC-SHA256 signature verification.
  - Furthermore, `handleWebhook` exited prematurely if `getRazorpay()` was null, bypassing signature validation entirely.
- **Fix**:
  - Mounted `/api/razorpay/webhook` with `express.raw({ type: '*/*' })` **before** `express.json()`.
  - Added a `verify` hook inside `express.json` to capture `req.rawBody` as a fallback.
  - In `handleWebhook`:
    - Extracted raw `Buffer` directly from `req.body` or `req.rawBody`.
    - Computed HMAC SHA-256 over raw payload bytes using `RAZORPAY_WEBHOOK_SECRET` (or `RAZORPAY_KEY_SECRET`).
    - Enforced timing-safe equality comparison using `crypto.timingSafeEqual`.
    - Removed premature exit so signature verification always executes regardless of SDK client state.

### C. Mobile SOS Forwarding in Real-Time
- **File Modified**: `backend/src/services/dbListener.js`
- **Issue**: When a mobile rider or driver inserted an SOS event into `sos_events`, PostgreSQL `LISTEN/NOTIFY` fired on `torkk_admin_events`. `dbListener.js` caught the event but only broadcast a generic `db:change` event, failing to emit `sos:alert` to the admin room.
- **Fix**:
  - In `dbListener.js`, detected `event.table === 'sos_events'` and `event.op === 'INSERT'`.
  - Implemented `forwardMobileSosAlert(row)`:
    - Queries ride context, customer phone/name, driver details, and coordinates.
    - Emits `sos:alert` directly to the `admins` room with full emergency payload (triggering admin sound alert and modal).
    - Emits live notification banner event (`notification`).
    - Persists an alert record in `admin_notifications` for active admins.

### D. Driver Tracking Endpoints Security & Ownership Validation
- **Files Created / Modified**: `backend/src/middleware/trackingAuth.js`, `backend/src/routes/tracking.js`, `backend/src/controllers/trackingController.js`
- **Issue**:
  - `POST /api/tracking/driver-location`, `/telemetry`, and `/device-token` were unauthenticated. Anyone could submit arbitrary coordinates, telemetry, or device tokens for any driver ID.
  - Admin `authenticate` middleware could not be reused directly because mobile driver JWTs lack admin-specific issuer/audience claims.
- **Fix**:
  - Created `authenticateDriverOrAdmin` middleware in `trackingAuth.js`:
    - Verifies token with `process.env.JWT_SECRET`.
    - Resolves candidate identity against actual database records: first checks active driver in `drivers`, then checks active admin in `admins`.
    - Rejects invalid or inactive accounts with `401 Unauthorized`.
  - Created `enforceDriverOwnership` middleware:
    - For drivers, strictly enforces `String(req.auth.driver.id) === String(req.body.driverId)`.
    - Cross-driver spoofing is rejected with `403 Forbidden`.
    - Admins are permitted to submit for dispatch/testing.
  - Created `enforceDeviceTokenOwnership` middleware:
    - Enforces that if `userType === 'driver'`, the authenticated driver owns `userId`.
  - Added strict input validation:
    - Latitude: `-90` to `90`
    - Longitude: `-180` to `180`
    - Speed: `>= 0`
    - Heading: `0` to `360`
    - Accuracy: `>= 0`
    - Battery: `0` to `100` (integer)
    - Device token: non-empty string `<= 512` characters
  - Synchronized driver device token registration to mobile `fcm_tokens` and `drivers.fcm_token` for push delivery compatibility.

### E. Secure `/api/debug/env`
- **File Modified**: `backend/src/app.js`
- **Issue**: `/api/debug/env` was completely unauthenticated and exposed the Super Admin email address, database ID, and account status.
- **Fix**:
  - In production (`NODE_ENV === 'production'`), disabled the route entirely (returns `404 Not Found`).
  - In non-production, secured with `authenticate` and `authorize('super_admin')`.
  - Removed all exposure of admin email, database ID, and name. Returns only sanitized boolean indicators.

---

## 3. Regression Test Results

An automated regression test suite was created in `backend/test_phase1.js` and registered under `npm test`.

### Test Suite Execution:
```bash
npm test
```
```
==================================================
Phase 1 Regression Test Runner
==================================================

[PASS] Test 1: Unauthenticated request rejected (401)
[PASS] Test 2: Authenticated driver submits own coordinates (200)
[PASS] Test 3: Cross-driver spoofing rejected with 403
[PASS] Test 4: Admin permitted to submit tracking data (200)
[PASS] Test 5: Out-of-bounds coordinates rejected with 400
[PASS] Test 6: Out-of-bounds telemetry rejected with 400
[PASS] Test 7: Empty device token rejected with 400
[PASS] Test 8: Razorpay Webhook valid raw buffer signature verified (200)
[PASS] Test 9: Razorpay Webhook tampered payload rejected with 400
[PASS] Test 10: Razorpay Webhook missing signature header rejected with 400
[PASS] Test 11: /api/debug/env unauthenticated request rejected with 401
[PASS] Test 12: Ride History SQL with driver_ratings LEFT JOIN executes cleanly
[PASS] Test 13: dbListener module loads with forwardMobileSosAlert handler

==================================================
Test Results: 13 PASSED, 0 FAILED
==================================================
```

### Frontend Build Verification:
```bash
cd frontend && npm run build
```
- Transformed 154 modules cleanly.
- Vite build completed with **0 errors**.

---

## 4. Deferred to Phase 2

The following items are intentionally deferred to Phase 2:
1. `started_at`, `completed_at`, `cancelled_at` schema additions on `rides`.
2. `planned_polyline`, `risk_score`, `anomaly_flags`, `ai_safety_alerts` schemas.
3. AI anomaly detection and monitoring modules.
4. Ride auto-expiry / background reaper.
5. Major `ACTIVE_STATUSES` state-machine restructuring.
6. Timezone architecture migrations.
7. Analytics query bundling and performance restructuring.
8. Driver online/offline state-machine changes beyond Phase 1 fixes.
