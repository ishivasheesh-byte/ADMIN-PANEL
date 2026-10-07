# TORKK AI Live Ride Tracking & Operations — API & Realtime Specification

## 1. Overview
This document specifies the REST API endpoints, real-time Socket.IO events, data schemas, validation constraints, RBAC permissions, and idempotency guarantees for the **TORKK AI Live Ride Tracking & Operations System**.

All administrative operations conform to the standard TORKK envelope:
```json
{
  "success": true,
  "data": {},
  "message": "Operation description",
  "requestId": "uuid"
}
```

Error responses conform to:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable summary",
    "details": []
  },
  "requestId": "uuid"
}
```

---

## 2. Authentication & Authorization (RBAC)

All endpoints require JWT Bearer authentication header:
`Authorization: Bearer <token>`

| Route | Method | Required Permission / Role | Description |
|---|---|---|---|
| `/api/v1/rides/active` | GET | `rides.read` \| `tracking.read` | View operational active rides |
| `/api/v1/rides/:rideId` | GET | `rides.read` \| `tracking.read` | View full operational ride details |
| `/api/v1/drivers/:driverId/location` | POST | Driver JWT or `tracking.write` | Ingest driver telemetry ping |
| `/api/v1/alerts` | GET | `alerts.read` \| `rides.read` | Query AI safety & operational alerts |
| `/api/v1/alerts/:alertId` | GET | `alerts.read` \| `rides.read` | View single alert with evidence |
| `/api/v1/alerts/:alertId/acknowledge` | POST | `alerts.manage` | Acknowledge alert |
| `/api/v1/alerts/:alertId/assign` | POST | `alerts.manage` | Assign alert to operator |
| `/api/v1/alerts/:alertId/resolve` | POST | `alerts.manage` | Resolve alert with notes |
| `/api/v1/alerts/:alertId/escalate` | POST | `alerts.manage` | Escalate alert to safety supervisor |
| `/api/v1/rides/:rideId/sos` | POST | `sos.manage` \| `rides.manage` | Trigger manual operator SOS |

---

## 3. REST API Endpoints

### 3.1 `GET /api/v1/rides/active`
Returns all active operational rides currently requiring dispatcher monitoring.
*Excludes pre-dispatch states (`requested`, `searching`) which belong in Ride Requests.*

**Operational Active States:**
`driver_assigned`, `driver_arriving`, `arrived_pickup`, `waiting_for_otp`, `accepted`, `in_progress`

- **Query Parameters:**
  - `status` (optional): Filter by exact ride status.
  - `health` (optional): Filter by `Healthy`, `Monitoring`, `Attention Required`, `Critical`.
  - `limit` (optional, default: 100): Maximum records.
  - `offset` (optional, default: 0): Pagination offset.

- **Sample Response:**
```json
{
  "success": true,
  "data": {
    "rides": [
      {
        "id": "c1f7b024-8b61-419b-a0d4-1a3b9071c501",
        "status": "in_progress",
        "driver": {
          "id": "drv-001",
          "name": "Rajesh Kumar",
          "phone": "+919876543210",
          "status": "online"
        },
        "vehicle": {
          "make": "Toyota",
          "model": "Innova",
          "plate": "MH02AB1234",
          "color": "Silver"
        },
        "customer": {
          "id": "usr-101",
          "name": "Priya Sharma",
          "phone": "+919123456780"
        },
        "pickup": {
          "lat": 19.0760,
          "lng": 72.8777,
          "address": "Bandra Kurla Complex, Mumbai"
        },
        "destination": {
          "lat": 19.1136,
          "lng": 72.8697,
          "address": "Terminal 2, CSMI Airport, Mumbai"
        },
        "currentLocation": {
          "lat": 19.0912,
          "lng": 72.8715,
          "accuracy": 7.5,
          "speed": 42.0,
          "heading": 350.0,
          "timestamp": "2026-10-03T06:15:30.000Z"
        },
        "eta": {
          "seconds": 720,
          "distanceMeters": 4300,
          "etaTimestamp": "2026-10-03T06:27:30.000Z"
        },
        "gpsHealth": {
          "status": "fresh",
          "ageSeconds": 4
        },
        "health": {
          "status": "Healthy",
          "severity": "info",
          "summary": "Operating normally along planned route",
          "signals": []
        },
        "activeAlertCount": 0,
        "plannedPolyline": "_p~iF~ps|U_ulLnnqC_mqN..."
      }
    ],
    "total": 1,
    "limit": 100,
    "offset": 0
  },
  "message": "Operational active rides retrieved successfully",
  "requestId": "22ffaa11-8899-4400-bbee-112233445566"
}
```

---

### 3.2 `GET /api/v1/rides/:rideId`
Fetches complete diagnostic view for an operational ride including breadcrumbs, AI health assessment, active & resolved alerts, lifecycle timeline, and operator audit records.

- **Parameters:**
  - `rideId` (UUID, required): The ride unique identifier.

- **Sample Response:**
```json
{
  "success": true,
  "data": {
    "id": "c1f7b024-8b61-419b-a0d4-1a3b9071c501",
    "status": "in_progress",
    "startedAt": "2026-10-03T06:05:00.000Z",
    "driver": {
      "id": "drv-001",
      "name": "Rajesh Kumar",
      "phone": "+919876543210"
    },
    "customer": {
      "id": "usr-101",
      "name": "Priya Sharma",
      "phone": "+919123456780"
    },
    "vehicle": {
      "make": "Toyota",
      "model": "Innova",
      "plate": "MH02AB1234"
    },
    "pickup": {
      "lat": 19.0760,
      "lng": 72.8777,
      "address": "Bandra Kurla Complex, Mumbai"
    },
    "destination": {
      "lat": 19.1136,
      "lng": 72.8697,
      "address": "Terminal 2, CSMI Airport, Mumbai"
    },
    "currentLocation": {
      "lat": 19.0912,
      "lng": 72.8715,
      "accuracy": 8.0,
      "speed": 0.5,
      "heading": 180,
      "timestamp": "2026-10-03T06:18:00.000Z"
    },
    "eta": {
      "seconds": 1200,
      "distanceMeters": 4100
    },
    "gpsHealth": {
      "status": "fresh",
      "ageSeconds": 2
    },
    "health": {
      "status": "Attention Required",
      "severity": "warning",
      "summary": "Attention Required: Vehicle is stationary unexpectedly",
      "signals": [
        {
          "type": "long_stop",
          "severity": "warning",
          "description": "Vehicle stationary for 6 minutes 12 seconds with destination 4.1km away."
        }
      ]
    },
    "alerts": [
      {
        "id": "alert-8871",
        "type": "long_stop",
        "severity": "warning",
        "status": "active",
        "title": "Extended Stop Detected",
        "explanation": "Vehicle speed remained below 2 km/h for 6 minutes while the ride was in progress.",
        "recommendedAction": "Contact driver to verify if stopped in traffic, road closure, or mechanical issue.",
        "confidence": 0.92,
        "evidence": {
          "stopDurationSeconds": 372,
          "distanceToDestinationMeters": 4100
        },
        "createdAt": "2026-10-03T06:17:00.000Z"
      }
    ],
    "breadcrumbs": [
      { "lat": 19.0760, "lng": 72.8777, "timestamp": "2026-10-03T06:05:00.000Z" },
      { "lat": 19.0830, "lng": 72.8740, "timestamp": "2026-10-03T06:11:00.000Z" },
      { "lat": 19.0912, "lng": 72.8715, "timestamp": "2026-10-03T06:18:00.000Z" }
    ],
    "timeline": [
      { "event": "ride_created", "label": "Ride Requested", "timestamp": "2026-10-03T06:01:00.000Z" },
      { "event": "driver_assigned", "label": "Driver Assigned", "timestamp": "2026-10-03T06:02:15.000Z" },
      { "event": "in_progress", "label": "Ride Started", "timestamp": "2026-10-03T06:05:00.000Z" },
      { "event": "alert_triggered", "label": "Extended Stop Detected", "timestamp": "2026-10-03T06:17:00.000Z" }
    ],
    "auditHistory": [
      {
        "id": "audit-12",
        "action": "acknowledge_alert",
        "adminName": "Ops Dispatcher 1",
        "timestamp": "2026-10-03T06:17:45.000Z",
        "details": { "alertId": "alert-8871" }
      }
    ]
  },
  "message": "Ride details retrieved successfully",
  "requestId": "33aabbcc-1122-3344-5566-778899aabbcc"
}
```

---

### 3.3 `POST /api/v1/drivers/:driverId/location`
Ingests real-time driver telemetry pings. Authenticates driver identity, verifies coordinates and timestamp sanity, updates Redis / Postgres tracking, triggers deterministic anomaly analysis, and emits normalized Socket.IO events.

- **Request Headers:**
  - `Authorization: Bearer <driver_jwt>`
  - `X-Idempotency-Key` (optional): Unique string identifier for deduplicating pings.

- **Validation Rules:**
  - `lat`: Number, between `-90.0` and `90.0`
  - `lng`: Number, between `-180.0` and `180.0`
  - `accuracy`: Optional number, `>= 0`
  - `speed`: Optional number, `>= 0` (km/h)
  - `heading`: Optional number, `0` to `360`
  - `timestamp`: ISO-8601 string, within last 24h and no more than 60s in future
  - `rideId`: Optional UUID

- **Request Body:**
```json
{
  "rideId": "c1f7b024-8b61-419b-a0d4-1a3b9071c501",
  "lat": 19.0915,
  "lng": 72.8718,
  "accuracy": 6.5,
  "speed": 38.5,
  "heading": 345.0,
  "timestamp": "2026-10-03T06:20:00.000Z"
}
```

- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "driverId": "drv-001",
    "lat": 19.0915,
    "lng": 72.8718,
    "timestamp": "2026-10-03T06:20:00.000Z",
    "anomalyDetected": false
  },
  "message": "Driver location processed successfully",
  "requestId": "44bbccdd-2233-4455-6677-8899aabbccdd"
}
```

---

### 3.4 `GET /api/v1/alerts`
Returns safety and operational anomaly alerts with multi-dimensional filtering and pagination.

- **Query Parameters:**
  - `status`: `active`, `acknowledged`, `assigned`, `resolved`, `escalated`
  - `severity`: `info`, `warning`, `high`, `critical`
  - `type`: `route_deviation`, `long_stop`, `eta_delay`, `destination_deviation`, `gps_issue`, `speed_anomaly`, `sos`
  - `rideId`: UUID filter
  - `driverId`: String filter
  - `limit`: Default `50`
  - `offset`: Default `0`

- **Sample Response:**
```json
{
  "success": true,
  "data": {
    "alerts": [
      {
        "id": "alert-8871",
        "rideId": "c1f7b024-8b61-419b-a0d4-1a3b9071c501",
        "driverId": "drv-001",
        "type": "route_deviation",
        "severity": "warning",
        "status": "active",
        "title": "Route Deviation Detected",
        "description": "Vehicle deviated 480m from planned route for 3 consecutive GPS updates.",
        "explanation": "Vehicle distance from the planned polyline exceeded the 350m threshold across 3 consecutive GPS pings.",
        "recommendedAction": "Monitor vehicle heading to see if rerouting around construction or traffic.",
        "confidence": 0.88,
        "evidence": {
          "distanceFromRouteMeters": 480.2,
          "consecutiveDeviations": 3,
          "thresholdMeters": 350
        },
        "createdAt": "2026-10-03T06:14:10.000Z",
        "acknowledgedAt": null,
        "assignedTo": null,
        "resolvedAt": null
      }
    ],
    "total": 1,
    "limit": 50,
    "offset": 0
  },
  "message": "Alerts retrieved successfully",
  "requestId": "55ccdde0-3344-5566-7788-99aabbccddee"
}
```

---

### 3.5 Alert Lifecycle Management Endpoints

#### `POST /api/v1/alerts/:alertId/acknowledge`
Transitions alert to `acknowledged`. Records acknowledging admin ID and writes an audit log.
- **Request Body:** `{}` (optional: `{"note": "Investigating driver route"}`)
- **Idempotency:** Re-acknowledging an already acknowledged alert returns existing state without duplicate audit entries.

#### `POST /api/v1/alerts/:alertId/assign`
Assigns the alert to an operations agent.
- **Request Body:**
```json
{
  "assignedTo": "ops-user-45"
}
```

#### `POST /api/v1/alerts/:alertId/resolve`
Marks alert as resolved with mandatory or optional notes.
- **Request Body:**
```json
{
  "resolutionNote": "Driver confirmed detour due to police checkpoint; now back on route."
}
```

#### `POST /api/v1/alerts/:alertId/escalate`
Escalates alert to safety team supervisor. Increases severity to `critical` if not already critical.
- **Request Body:**
```json
{
  "reason": "Driver unresponsive to call attempts; safety supervisor notified."
}
```

---

### 3.6 `POST /api/v1/rides/:rideId/sos`
Allows an operations admin or dispatcher to trigger an operational SOS event on behalf of a ride.

- **Request Body:**
```json
{
  "reason": "Customer called emergency dispatch line stating emergency",
  "lat": 19.0912,
  "lng": 72.8715
}
```
- **Guarantees:**
  - Persists record in `sos_events` table
  - Creates or updates `ai_safety_alerts` with type `sos` and severity `critical`
  - Broadcasts `ride.sos_triggered` with high-priority audio alarm trigger
  - Generates audit log in `admin_activity_logs`

---

## 4. Real-Time Socket.IO Specifications

All events are transmitted over the existing Socket.IO cluster. Admins authenticate during connection handshake via JWT.

### Normalized Socket Rooms:
- `live_rides`: General room for active fleet tracking
- `ride:{rideId}`: Room scoped to a specific ride's detailed telemetry
- `admins`: Private room for admin-only notifications and safety alerts

### Event Catalogue

| Event Name | Room | Producer | Consumer | Payload Highlights |
|---|---|---|---|---|
| `ride.created` | `live_rides`, `admins` | Node API / Go Core | Admin Live Rides | `{ ride: { id, status, pickup, destination, customer } }` |
| `ride.updated` | `live_rides`, `ride:{id}` | Node API | Admin Live Rides, Ride Details | `{ rideId, updates, timestamp }` |
| `ride.status_changed` | `live_rides`, `ride:{id}` | Ride Service | Live Rides, Timeline | `{ rideId, oldStatus, newStatus, timestamp }` |
| `driver.location_updated` | `live_rides`, `ride:{id}` | Tracking Ingestion | Live Map, Fleet Markers | `{ driverId, rideId, lat, lng, speed, heading, timestamp, gpsAge }` |
| `ride.eta_updated` | `live_rides`, `ride:{id}` | ETA Detector / Routing | Live Rides, Driver Panel | `{ rideId, etaSeconds, distanceMeters, formattedEta }` |
| `ride.alert_created` | `admins`, `ride:{id}` | Anomaly Engine | AI Safety Alerts, Live Rides | `{ alert: { id, rideId, type, severity, title, explanation, recommendedAction, confidence } }` |
| `ride.alert_updated` | `admins`, `ride:{id}` | Alert Service | AI Safety Alerts | `{ alertId, status, updatedBy, assignedTo, resolvedAt }` |
| `ride.sos_triggered` | `admins`, `live_rides`, `ride:{id}` | SOS Service / Mobile Ingestion | Audio Alarm, Modal Banner | `{ rideId, driverId, lat, lng, reason, triggerSource, timestamp }` |
| `ride.sos_resolved` | `admins`, `ride:{id}` | SOS Service | SOS UI, Audio Muter | `{ rideId, resolvedBy, resolutionNotes, timestamp }` |
| `ai:anomaly_alert` | `admins` | Anomaly Engine | Realtime Toast Notification | Compatibility payload mirroring `ride.alert_created` |

---

## 5. Core Data Models

### 5.1 AI Safety Alert (`ai_safety_alerts`)
```sql
CREATE TABLE IF NOT EXISTS ai_safety_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id UUID REFERENCES rides(id) ON DELETE CASCADE,
  driver_id VARCHAR(100),
  type VARCHAR(50) NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'warning',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  title VARCHAR(255) NOT NULL,
  description TEXT,
  explanation TEXT,
  recommended_action TEXT,
  evidence JSONB DEFAULT '{}',
  confidence NUMERIC(3,2) DEFAULT 0.85,
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by VARCHAR(100),
  assigned_to VARCHAR(100),
  resolved_at TIMESTAMPTZ,
  resolved_by VARCHAR(100),
  resolution_notes TEXT,
  escalated_at TIMESTAMPTZ,
  escalated_by VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 5.2 Ride Health State Contract
Objective calculation based on active signals and telemetry staleness:
```typescript
interface RideHealth {
  status: 'Healthy' | 'Monitoring' | 'Attention Required' | 'Critical';
  severity: 'info' | 'warning' | 'high' | 'critical';
  summary: string;
  signals: Array<{
    type: string;
    severity: 'info' | 'warning' | 'high' | 'critical';
    description: string;
  }>;
}
```

---

## 6. Deterministic Thresholds

| Detector | Threshold | Cooldown | Rule |
|---|---|---|---|
| **GPS Freshness** | Fresh < 15s, Aging 15–30s, Stale > 30s, Critical > 60s | N/A | Calculated on every query |
| **Route Deviation** | Distance from route > 350 meters | 2 minutes | Requires 3 consecutive anomalous GPS pings |
| **Long Stop** | Speed < 2 km/h for > 5 minutes | 5 minutes | Suppressed if within 100m of destination |
| **ETA Delay** | Delay >= 30% or >= 15 minutes beyond initial ETA | 5 minutes | Compares current projected ETA vs original |
| **Destination Deviation** | Distance increase > 1.5 km moving away from destination | 3 minutes | Validated against trip trajectory |
| **Speed Anomaly** | Speed > 80 km/h (operational city limit) | 2 minutes | Factual statement, no disciplinary accusation |
| **SOS** | Any mobile or operator emergency trigger | Instantaneous | Immediate critical escalation and audio alert |

---

## 7. Security & Non-Disciplinary AI Principle
1. **Advisory Role Only:** The AI layer produces `summary`, `explanation`, and `recommended_action`. It has zero permissions to deactivate drivers, assess penalties, cancel trips, or accuse personnel.
2. **Deterministic Fallback:** All explanations and recommendations have built-in deterministic templates and do not depend on external LLM availability.
3. **Audit Trail:** Every alert lifecycle change (`acknowledge`, `assign`, `resolve`, `escalate`, `sos`) writes an immutable record to `admin_activity_logs`.
