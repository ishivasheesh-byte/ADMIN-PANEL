# TORKK — AI Live Ride Tracking & Operations Audit

**Generated:** 2026-10-03  
**Auditor:** Antigravity AI Engineering  
**Scope:** TORKK Admin Panel (`frontend/`), Admin Backend (`backend/`), PostgreSQL (`database/`), and Core Go Backend (`Torkk-Backend-main/`).

---

## 1. Executive Summary

This codebase audit evaluates existing systems against the requirements for the **AI Live Ride Tracking & Operations MVP**. The audit adheres strictly to the rule: **DO NOT rebuild from scratch**. We identify existing components, partial implementations, and missing features across database, backend services, realtime communication, and frontend interfaces.

---

## 2. Requirement Comparison Matrix

| Requirement | Existing | Partial | Missing | Existing File / API | Required Change |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Live Operations View** | | ⚠️ | | `backend/src/controllers/rideController.js`<br>`frontend/src/pages/LiveRides.jsx` | Disambiguate pre-dispatch requests (`requested`, `searching`) from active operational rides (`driver_assigned`, `driver_arriving`, `arrived_pickup`, `waiting_for_otp`, `accepted`, `in_progress`). Standardize `GET /api/v1/rides/active`. Add operational filters & health badges. |
| **GPS Ingestion** | | ⚠️ | | `POST /api/tracking/driver-location`<br>`backend/src/middleware/trackingAuth.js` | Expose standardized `POST /api/v1/drivers/:driverId/location` with token verification, stale timestamp rejection, accuracy/speed/heading validation, idempotency, and pipe GPS pings into the Anomaly Engine. |
| **Realtime Events** | | ⚠️ | | `backend/src/config/socket.js`<br>`backend/src/services/dbListener.js` | Existing emits `driver:location_update`, `ride:update`, `sos:alert`. Add normalized events: `ride.created`, `ride.updated`, `ride.status_changed`, `driver.location_updated`, `ride.eta_updated`, `ride.alert_created`, `ride.alert_updated`, `ride.sos_triggered`, `ride.sos_resolved` + internal `ai:anomaly_alert`. Retain legacy aliases for backwards compatibility. |
| **Route & Polyline Storage** | | ⚠️ | | `backend/src/services/mapsService.js`<br>`frontend/src/components/MapView.jsx` | `mapsService.getRoute()` works, but `rides` table lacks `planned_polyline` column. Store planned route polyline once on ride creation/start to avoid expensive re-computation on every GPS update. |
| **ETA & Delay Detection** | | ⚠️ | | `backend/src/services/mapsService.js`<br>`backend/src/utils/locationFreshness.js` | Add deterministic ETA delay detector (threshold: `delayPercentage >= 30%` or `delayMinutes >= threshold`), expose remaining distance and ETA seconds, emit `ride.eta_updated`. |
| **Location History & Breadcrumbs**| | ⚠️ | | `driver_locations`, `ride_locations`, `driver_telemetry` tables | Tables exist. Ensure queryable breadcrumbs for active rides via `GET /api/v1/rides/:rideId` and render traveled breadcrumbs on `MapView`. |
| **Stale GPS Detection** | | ⚠️ | | `backend/src/utils/locationFreshness.js` | Align with operational thresholds: fresh (<15s), aging (15–30s), stale (>30s), critical (>60s) using configurable constants (`GPS_FRESH_THRESHOLD_SECONDS`, etc.). Surface in UI and telemetry. |
| **Route Deviation** | | | ❌ | None | Implement `routeDeviationDetector.js` calculating cross-track distance from planned polyline (>350m threshold across >=3 consecutive GPS updates). Suppress false positives. |
| **Long Stop** | | | ❌ | None | Implement `stopDetector.js`: triggers `long_stop` if vehicle speed < 2 km/h for > 5 min while ride is in progress and destination distance > 200m. Deduplicate with cooldown. |
| **ETA Delay** | | | ❌ | None | Implement `etaDelayDetector.js`: triggers `eta_delay` when actual progress is delayed by >= 30% or configurable minutes. |
| **Destination Deviation** | | | ❌ | None | Implement `destinationDeviationDetector.js`: senses when the vehicle unexpectedly moves away from destination coordinates. |
| **GPS Issues** | | | ❌ | None | Implement `gpsHealthDetector.js`: detects stale GPS, impossible speed/teleportation jumps (>150 km/h), low GPS accuracy (>100m), and missing telemetry. |
| **Speed Anomaly** | | | ❌ | None | Implement `speedAnomalyDetector.js`: triggers factual, non-accusatory alert (`"Speed threshold exceeded"`) when telemetry speed exceeds operational limit. |
| **SOS Emergency** | | ⚠️ | | `backend/src/controllers/sosController.js`<br>`backend/src/services/dbListener.js`<br>`frontend/src/pages/SosAlerts.jsx` | Add standardized `POST /api/v1/rides/:rideId/sos`. Ensure mobile-originated SOS in `dbListener.js` forwards `ride.sos_triggered` and `sos:alert` to admins. Retain audio alarm. |
| **Ride Health Engine** | | | ❌ | None | Implement `rideHealthEngine.js` returning objective states: `Healthy`, `Monitoring`, `Attention Required`, `Critical` with contributing signals array. |
| **AI Safety Alerts Table** | | | ❌ | None | Create `ai_safety_alerts` table in PostgreSQL with columns for ride_id, driver_id, type, severity, status, title, description, explanation, recommended_action, evidence JSONB, confidence, timestamps, and audit columns. |
| **AI Interpretation Layer** | | | ❌ | None | Implement `aiInterpretationService.js` that converts factual detector signals into summary, explanation, and recommended action. Uses deterministic rule-based explanations by default (MVP works without external AI API key). AI never takes independent disciplinary action. |
| **Alert Lifecycle & Actions** | | | ❌ | None | Implement `GET /api/v1/alerts`, `GET /api/v1/alerts/:alertId`, `POST /api/v1/alerts/:alertId/acknowledge`, `/assign`, `/resolve`, `/escalate` with state validation, audit logging, and realtime notifications. |
| **Ride Details & Operations** | | ⚠️ | | `backend/src/controllers/rideController.js`<br>`frontend/src/pages/LiveRides.jsx` | Implement standardized `GET /api/v1/rides/:rideId`. Provide comprehensive operational view in frontend with live map, polyline, breadcrumbs, ride health, active alerts, timeline, and operator actions. |
| **Ride Timeline & Audit Trail** | | ⚠️ | | `ride_events` table, `admin_activity_logs` | Combine state machine transitions (`ride_events`), anomaly detections (`ai_safety_alerts`), and operator responses (`admin_activity_logs`) into unified chronological timeline. |
| **API Standardization (`/api/v1`)** | | | ❌ | None (Existing is `/api/...`) | Mount `/api/v1` router with consistent envelope (`{ success, data, message, requestId }`), standard error codes, pagination, and request ID correlation. |
| **Role-Based Access Control (RBAC)**| | ⚠️ | | `backend/src/middleware/auth.js` | Enforce existing permissions (`rides.read`, `tracking.read`, `alerts.read`, `alerts.manage`, `sos.manage`) across all `/api/v1` endpoints. |

---

## 3. Database Schema Verification

1. **`rides` table**:
   - Existing columns: `id`, `customer_phone`, `driver_id`, `pickup_lat`, `pickup_lng`, `pickup_address`, `drop_lat`, `drop_lng`, `drop_address`, `vehicle_type`, `distance_km`, `estimated_fare`, `driver_earnings`, `status`, `pickup_otp`, `created_at`, `updated_at`.
   - **Missing columns to safely add via idempotent DDL**:
     - `started_at TIMESTAMP`
     - `completed_at TIMESTAMP`
     - `cancelled_at TIMESTAMP`
     - `planned_polyline TEXT`
     - `eta_seconds INTEGER`
     - `risk_score INTEGER DEFAULT 0`
     - `anomaly_flags JSONB DEFAULT '[]'::jsonb`

2. **Existing Tables Reused**:
   - `driver_locations` (latest coordinates upserted per driver)
   - `ride_locations` (breadcrumb history log)
   - `driver_telemetry` (battery, network, speed, accuracy, heading log)
   - `sos_events` (canonical SOS records)
   - `ride_events` (state transitions)
   - `admin_activity_logs` (audit history)
   - `admin_notifications` (in-app admin alerts)

3. **New Table Required**:
   - `ai_safety_alerts` (stores anomaly alerts, AI explanations, evidence JSONB, lifecycle status, assignments, and resolution notes).

---

## 4. Key Architectural Safeguards

1. **Authoritative State**: Go core backend and PostgreSQL remain the source of truth. Business states and GPS coordinates are never altered by AI.
2. **AI Boundary**: AI only detects, explains, and recommends. It NEVER performs disciplinary actions (no automated suspensions, deactivations, or ride cancellations).
3. **Fault Tolerance**: The system operates with full deterministic capability when external AI APIs or Google Maps APIs are unconfigured or throttled.
4. **Performance**: Polylines are stored upon ride initialization; expensive route recalculations are NOT triggered on every GPS update. Anomaly checks execute asynchronously or during ingest buffer flushes with strict deduplication cooldowns.
