# TORKK — PHASE 2: API CONTRACT DEFINITION
## Golang Core Backend + Node.js Admin Backend Integration Contract

**Document Version:** 1.0.0  
**Status:** Approved for Implementation Queue  
**Architectural Baseline:** Single Source of Truth in Golang (`Torkk-Backend-main`), Orchestration and Admin UI in Node.js (`backend`).

---

## 1. Current Architecture Findings

An exhaustive audit of both codebases (`c:\Users\yugan\Downloads\admin-panel-main\admin-panel-main\Torkk-Backend-main` and `c:\Users\yugan\Downloads\admin-panel-main\admin-panel-main\backend`) revealed the following ground realities:

1. **Golang Core Backend (`Torkk-Backend-main`):**
   * Exclusively exposes mobile endpoints for Customer and Driver applications under `/api/...` via standard Go `net/http` mux in [routes.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/server/routes/routes.go).
   * **Zero `/internal/v1/admin/*` endpoints currently exist.**
   * No service-to-service authentication middleware exists (no check for `X-Service-Name` or `Authorization: Bearer <GO_SERVICE_TOKEN>`).
   * No correlation ID tracking (`X-Request-ID`) is propagated into request contexts or structured logs.
   * **Discovered Code Defects / Irregularities:**
     * In [routes.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/server/routes/routes.go#L84-L91), parcel route registrations reference `handlers.ParcelEstimate`, but identifier `handlers` is undeclared in the package.
     * In [internal/parcel/handler.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/parcel/handler.go#L35-L44), constructor logic introduces artificial sequence modulos setting dependencies (`service`, `pricingEngine`, `paymentHandler`) to `nil`.
     * In [internal/coin/service.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/service.go#L42-L60) and [internal/ride/service.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/service.go#L125-L127), synthetic offsets (`distortCreditValue`, `localSequence%7`) artificially mutate calculations and ride IDs.
     * Hardcoded base rates exist in [internal/ride/service.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/service.go#L72-L91) rather than reading from database pricing tables.

2. **Node.js Admin Backend (`backend`):**
   * Acts as a full administrative API layer with Express, Prisma ORM for admin tables, and direct raw PostgreSQL access (`src/config/pg.js`).
   * **Architectural Violation:** Node.js directly executes raw SQL mutations (`INSERT`, `UPDATE`, `DELETE`) against core business tables: `rides`, `drivers`, `driver_wallets`, `customer_wallets`, `users`, `driver_documents`, and `sos_events`.
   * Node.js duplicates core state machine rules (ride cancellations, ride completions, driver wallet crediting, fare logic).
   * No `GoBackendClient` currently exists; all operations either read or write directly to Postgres or Redis.

3. **Database Architecture:**
   * PostgreSQL (`torkk_db`) contains 34+ tables divided into:
     - **Shared Core Tables:** `users`, `drivers`, `vehicles`, `driver_locations`, `driver_documents`, `driver_wallets`, `customer_wallets`, `rides`, `sos_events`, `emergency_contacts`, `fcm_tokens`, `parcels`, `coins_*`.
     - **Admin-Owned Tables (Prisma):** `admins`, `roles`, `permissions`, `role_permissions`, `refresh_tokens`, `admin_activity_logs`, `support_tickets`, `coupons`, `admin_notifications`, `vehicle_fares`, `region_fare_settings`.
   * Triggers already exist on `rides` (`trg_sync_payment_ledger`), `driver_wallets` (`trg_sync_driver_wallet_ledger`), and `notify_torkk_admin_event()` for real-time Postgres notifications.

4. **Redis and Message Brokers:**
   * **RabbitMQ:** Not yet implemented in either codebase; no AMQP drivers or queues exist in Go or Node.js.
   * **Redis:** Node.js uses `ioredis` for driver GPS tracking, geofencing, BullMQ queues, and token blacklisting. Go does not currently connect to Redis.

---

## 2. Target Architecture Mapping

```
                                  TORKK CLIENTS
                    ┌───────────────────┴───────────────────┐
                    ▼                                       ▼
           Customer Mobile App                      Driver Mobile App
              (Flutter/Dart)                          (Flutter/Dart)
                    │                                       │
                    │ HTTPS Public APIs                     │ HTTPS Public APIs
                    │ (/api/v1/...)                         │ (/api/v1/...)
                    └───────────────────┬───────────────────┘
                                        ▼
                             ┌─────────────────────┐
                             │                     │
                             │  GO CORE BACKEND    │
                             │ (Port 8080/Config)  │
                             │                     │
                             └──────────┬──────────┘
                                        │
                                        │ PostgreSQL
                                        ▼
                             ┌─────────────────────┐
                             │  PostgreSQL (Shared)│
                             │      torkk_db       │
                             └──────────▲──────────┘
                                        │
                         Database Reads │ (Analytics/Admin tables only)
                                        │
ADMIN WEB PANEL ──HTTPS──► NODE.JS ADMIN BACKEND ──Internal HTTPS──► GO CORE BACKEND
(Vite / React)             (Express / Port 5000)    (/internal/v1/admin/*)   (Admin Handlers)
```

### Architectural Tenets:
1. **Mutation Boundary:** All state transitions and balance updates against `users`, `drivers`, `vehicles`, `driver_wallets`, `customer_wallets`, `rides`, `driver_documents`, `parcels`, and `coins` MUST execute via Go internal APIs.
2. **Node.js Responsibility:** Admin authentication, JWT sessions, RBAC permission verification, audit logging in `admin_activity_logs`, request decoration (`X-Request-ID`, `X-Admin-ID`), UI response aggregation, and calling Go internal endpoints.
3. **Read Path Flexibility:** Node.js may perform high-performance SQL reads across views or read-replicas for admin reporting/analytics, but must never execute `UPDATE`, `INSERT`, or `DELETE` on core business tables.

---

## 3. Complete Admin → Node.js API Mapping & 4. Node.js → Go Internal API Mapping

The following master specification covers all operations across all 15 functional modules (A through O).

| Module | Admin UI Operation | Existing Node.js Route & Controller | Existing Go Route & Service | Direct SQL in Node? | Required Internal Go Endpoint | Method | Path |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Dashboard** | View summary metrics | `GET /api/analytics/summary`<br>`analyticsController.getSummary` | None (hardcoded/DB queries) | Read only | Dashboard Stats API | `GET` | `/internal/v1/admin/dashboard` |
| **A. Dashboard** | View live operational pulse | `GET /api/analytics/live`<br>`analyticsController.getLiveData` | None | Read only | Live Operations API | `GET` | `/internal/v1/admin/dashboard/live` |
| **B. Customers** | List customers | `GET /api/customers`<br>`customerController.getAll` | None | Read only | List Customers API | `GET` | `/internal/v1/admin/customers` |
| **B. Customers** | View customer details | `GET /api/customers/:id`<br>`customerController.getById` | `customer.Repository.GetByID` | Read only | Customer Detail API | `GET` | `/internal/v1/admin/customers/{id}` |
| **B. Customers** | Suspend customer | `POST /api/customers/:id/suspend`<br>`customerController.suspend` | None | **YES** (`UPDATE users SET is_active = FALSE`) | Suspend Customer API | `POST` | `/internal/v1/admin/customers/{id}/suspend` |
| **B. Customers** | Reactivate customer | `POST /api/customers/:id/activate`<br>`customerController.activate` | None | **YES** (`UPDATE users SET is_active = TRUE`) | Reactivate Customer API | `POST` | `/internal/v1/admin/customers/{id}/activate` |
| **B. Customers** | Block customer | `POST /api/customers/:id/block`<br>`customerController.block` | None | **YES** (`UPDATE users SET is_active = FALSE`) | Block Customer API | `POST` | `/internal/v1/admin/customers/{id}/block` |
| **B. Customers** | Update customer profile | `PUT /api/customers/:id`<br>`customerController.update` | None | **YES** (`UPDATE users SET ...`) | Update Customer API | `PUT` | `/internal/v1/admin/customers/{id}` |
| **B. Customers** | Delete customer (soft) | `DELETE /api/customers/:id`<br>`customerController.remove` | None | **YES** (`UPDATE users SET ... (deleted)`) | Soft-Delete Customer API | `DELETE` | `/internal/v1/admin/customers/{id}` |
| **C. Drivers** | List drivers | `GET /api/drivers`<br>`driverController.getAll` | `driver.Repository.GetTrips` | Read only | List Drivers API | `GET` | `/internal/v1/admin/drivers` |
| **C. Drivers** | View driver detail | `GET /api/drivers/:id`<br>`driverController.getById` | `driver.Repository.GetProfile` | Read only | Driver Detail API | `GET` | `/internal/v1/admin/drivers/{id}` |
| **C. Drivers** | Create driver | `POST /api/drivers`<br>`driverController.create` | `driver.Repository.Register` | **YES** (`INSERT INTO drivers, vehicles, driver_wallets`) | Admin Create Driver API | `POST` | `/internal/v1/admin/drivers` |
| **C. Drivers** | Update driver | `PUT /api/drivers/:id`<br>`driverController.update` | None | **YES** (`UPDATE drivers SET ...`) | Update Driver API | `PUT` | `/internal/v1/admin/drivers/{id}` |
| **C. Drivers** | Suspend driver | `POST /api/drivers/:id/suspend`<br>`driverController.suspend` | None | **YES** (`UPDATE drivers SET is_active = FALSE, is_online = FALSE`) | Suspend Driver API | `POST` | `/internal/v1/admin/drivers/{id}/suspend` |
| **C. Drivers** | Reactivate driver | `POST /api/drivers/:id/activate`<br>`driverController.activate` | None | **YES** (`UPDATE drivers SET is_active = TRUE`) | Activate Driver API | `POST` | `/internal/v1/admin/drivers/{id}/activate` |
| **C. Drivers** | Force offline (pause) | `POST /api/drivers/:id/pause`<br>`driverController.pause` | `driver.Repository.UpdateOnlineStatus` | **YES** (`UPDATE drivers SET is_online = FALSE`) | Force Offline Driver API | `POST` | `/internal/v1/admin/drivers/{id}/force-offline` |
| **C. Drivers** | Soft delete driver | `DELETE /api/drivers/:id`<br>`driverController.remove` | None | **YES** (`UPDATE drivers SET is_active = FALSE ...`) | Soft-Delete Driver API | `DELETE` | `/internal/v1/admin/drivers/{id}` |
| **D. KYC** | List pending documents | `GET /api/verification/drivers`<br>`verificationController.getPending` | None | Read only | List Pending KYC API | `GET` | `/internal/v1/admin/kyc/pending` |
| **D. KYC** | Approve document | `POST /api/verification/documents/:id/approve`<br>`verificationController.approveDoc` | None | **YES** (`UPDATE driver_documents`, `UPDATE drivers`) | Approve Document API | `POST` | `/internal/v1/admin/kyc/documents/{id}/approve` |
| **D. KYC** | Reject document | `POST /api/verification/documents/:id/reject`<br>`verificationController.rejectDoc` | None | **YES** (`UPDATE driver_documents`, `UPDATE drivers`) | Reject Document API | `POST` | `/internal/v1/admin/kyc/documents/{id}/reject` |
| **D. KYC** | Batch approve driver | `POST /api/verification/drivers/:id/approve-all`<br>`verificationController.approveAll` | None | **YES** (`UPDATE driver_documents`, `UPDATE drivers`) | Approve Driver KYC API | `POST` | `/internal/v1/admin/kyc/drivers/{id}/approve` |
| **D. KYC** | Batch reject driver | `POST /api/verification/drivers/:id/reject-all`<br>`verificationController.rejectAll` | None | **YES** (`UPDATE driver_documents`) | Reject Driver KYC API | `POST` | `/internal/v1/admin/kyc/drivers/{id}/reject` |
| **E. Rides** | List rides | `GET /api/rides`<br>`rideController.getAll` | None | Read only | List Rides API | `GET` | `/internal/v1/admin/rides` |
| **E. Rides** | View ride detail | `GET /api/rides/:id`<br>`rideController.getById` | `ride.Repository.GetRideStatus` | Read only | Ride Detail API | `GET` | `/internal/v1/admin/rides/{id}` |
| **E. Rides** | Admin create ride | `POST /api/rides`<br>`rideController.create` | `ride.Service.OpenRide` | **YES** (`INSERT INTO rides`) | Admin Create Ride API | `POST` | `/internal/v1/admin/rides` |
| **E. Rides** | Assign driver | `POST /api/rides/:id/assign-driver`<br>`rideController.assignDriver` | `ride.Service.PairRide` | **YES** (`UPDATE rides SET driver_id = ...`) | Assign Ride Driver API | `POST` | `/internal/v1/admin/rides/{id}/assign` |
| **E. Rides** | Force start ride | `POST /api/rides/:id/start`<br>`rideController.startRide` | `driver.Repository.StartRide` | **YES** (`UPDATE rides SET status = 'in_progress'`) | Force Start Ride API | `POST` | `/internal/v1/admin/rides/{id}/start` |
| **E. Rides** | Force complete ride | `POST /api/rides/:id/complete`<br>`rideController.completeRide` | `driver.Repository.CompleteRide` | **YES** (`UPDATE rides`, `UPDATE driver_wallets`) | Force Complete Ride API | `POST` | `/internal/v1/admin/rides/{id}/complete` |
| **E. Rides** | Cancel ride | `POST /api/rides/:id/cancel`<br>`rideController.cancelRide` | `ride.Service.AbortRide` | **YES** (`UPDATE rides SET status = 'cancelled'`) | Cancel Ride API | `POST` | `/internal/v1/admin/rides/{id}/cancel` |
| **E. Rides** | Reassign ride driver | `POST /api/rides/:id/reassign`<br>`rideController.reassignRide` | None | **YES** (`UPDATE rides SET driver_id = ...`) | Reassign Ride API | `POST` | `/internal/v1/admin/rides/{id}/reassign` |
| **F. Pricing** | Get fare rules | `GET /api/admin/fare`<br>`fareController.getFare` | None (hardcoded in Go) | Read only | Get Fare Rules API | `GET` | `/internal/v1/admin/pricing/fares` |
| **F. Pricing** | Update fare rules | `PUT /api/admin/fare`<br>`fareController.updateFare` | None (hardcoded in Go) | Writes Prisma tables | Update Fare Rules API | `PUT` | `/internal/v1/admin/pricing/fares` |
| **G. Payments**| View transactions | `GET /api/payments`<br>`paymentController.getAll` | `payment.Repository` | Read only | List Payments API | `GET` | `/internal/v1/admin/payments` |
| **G. Payments**| Process refund | `POST /api/payments/:id/refund`<br>`paymentController.refund` | None | Updates Prisma `payments` | Process Refund API | `POST` | `/internal/v1/admin/payments/{id}/refund` |
| **H. Wallet** | Adjust driver wallet | `POST /api/driver-wallet/:id/adjust`<br>`driverWalletController.adjust` | None | **YES** (`UPDATE driver_wallets`) | Adjust Driver Wallet API | `POST` | `/internal/v1/admin/wallets/driver/{id}/adjust` |
| **H. Wallet** | Credit driver wallet | `POST /api/driver-wallet/:id/add`<br>`driverWalletController.add` | None | **YES** (`UPDATE driver_wallets`) | Credit Driver Wallet API | `POST` | `/internal/v1/admin/wallets/driver/{id}/credit` |
| **H. Wallet** | Debit driver wallet | `POST /api/driver-wallet/:id/deduct`<br>`driverWalletController.deduct` | None | **YES** (`UPDATE driver_wallets`) | Debit Driver Wallet API | `POST` | `/internal/v1/admin/wallets/driver/{id}/deduct` |
| **H. Wallet** | Adjust customer wallet | `POST /api/wallet/:id/adjust`<br>`walletController.adjust` | None | **YES** (`UPDATE customer_wallets`) | Adjust Customer Wallet API | `POST` | `/internal/v1/admin/wallets/customer/{id}/adjust` |
| **I. Subscriptions** | List driver subscriptions | `GET /api/subscriptions`<br>`subscriptionController.getAll` | None | Read only | List Subscriptions API | `GET` | `/internal/v1/admin/subscriptions` |
| **I. Subscriptions** | Cancel subscription | `POST /api/subscriptions/:id/cancel`<br>`subscriptionController.cancel` | None | Writes Prisma `driver_subscriptions` | Cancel Subscription API | `POST` | `/internal/v1/admin/subscriptions/{id}/cancel` |
| **I. Subscriptions** | Update plan catalog | `PUT /api/subscriptions/plans`<br>`subscriptionController.updatePlans` | None | Writes `platform_settings` | Update Subscription Plans API | `PUT` | `/internal/v1/admin/subscriptions/plans` |
| **J. Parcel** | List parcel deliveries | `GET /api/parcels`<br>`parcelController.getAll` | None | Read only | List Parcels API | `GET` | `/internal/v1/admin/parcels` |
| **J. Parcel** | Cancel parcel | `POST /api/parcels/:id/cancel`<br>`parcelController.cancel` | `parcel.Handler.CancelParcel` | **YES** (`UPDATE parcels SET status = 'cancelled'`) | Cancel Parcel API | `POST` | `/internal/v1/admin/parcels/{id}/cancel` |
| **J. Parcel** | Resolve dispute | `POST /api/parcels/disputes/:id/resolve`<br>`parcelController.resolveDispute` | None | **YES** (`UPDATE parcel_disputes`) | Resolve Parcel Dispute API | `POST` | `/internal/v1/admin/parcels/disputes/{id}/resolve` |
| **K. Scheduled Rides** | List scheduled rides | `GET /api/rides/requests?tab=scheduled`<br>`rideController.getRequests` | None | Read only | List Scheduled Rides API | `GET` | `/internal/v1/admin/rides/scheduled` |
| **K. Scheduled Rides** | Cancel scheduled ride | `POST /api/rides/:id/cancel-scheduled`<br>`rideController.cancelRide` | None | **YES** (`UPDATE rides`) | Cancel Scheduled Ride API | `POST` | `/internal/v1/admin/rides/scheduled/{id}/cancel` |
| **L. Coins** | Adjust coin balance | `POST /api/coins/adjust`<br>`coinsController.adjust` | `coin.Service` | Reads/writes DB tables via JS | Adjust Coins Balance API | `POST` | `/internal/v1/admin/coins/adjust` |
| **L. Coins** | Action fraud flag | `POST /api/coins/fraud/:id/action`<br>`coinsController.fraudAction` | None | Reads/writes DB tables via JS | Action Coin Fraud API | `POST` | `/internal/v1/admin/coins/fraud/{id}/action` |
| **M. Safety** | List SOS alerts | `GET /api/sos/alerts`<br>`sosController.getAlerts` | None | Read only | List SOS Alerts API | `GET` | `/internal/v1/admin/safety/alerts` |
| **M. Safety** | Acknowledge SOS | `POST /api/sos/alerts/:id/acknowledge`<br>`sosController.acknowledge` | None | **YES** (`UPDATE sos_events SET status = 'acknowledged'`) | Acknowledge SOS API | `POST` | `/internal/v1/admin/safety/alerts/{id}/acknowledge` |
| **M. Safety** | Resolve SOS alert | `POST /api/sos/alerts/:id/resolve`<br>`sosController.resolve` | None | **YES** (`UPDATE sos_events SET status = 'resolved'`) | Resolve SOS API | `POST` | `/internal/v1/admin/safety/alerts/{id}/resolve` |
| **N. Analytics** | Aggregated revenue report | `GET /api/analytics/revenue`<br>`analyticsController.getRevenue` | None | Read only | Analytics Revenue API | `GET` | `/internal/v1/admin/analytics/revenue` |
| **O. Settings** | Update dispatch/pricing configs | `PUT /api/settings/operational`<br>`settingsController.update` | None | Writes Prisma `platform_settings` | Update Operational Config API | `PUT` | `/internal/v1/admin/settings/operational` |

---

## 5. Endpoint-by-Endpoint Request Schemas

### Headers Required for ALL Internal Requests:
```http
X-Service-Name: admin-backend
Authorization: Bearer <GO_SERVICE_TOKEN>
X-Request-ID: torkk-req-8f7a9c12-3456
X-Admin-ID: adm_clx98234jhsf9823
X-Admin-Role: super_admin
X-Admin-Email: admin@torkk.in
Content-Type: application/json
```

---

### Key Endpoint Request Definitions

#### 1. `POST /internal/v1/admin/drivers/{id}/suspend`
* **Purpose:** Suspend a driver, terminate active matching, and mark offline atomically.
* **Params:** `id` (int, path parameter)
* **Body:**
```json
{
  "reason": "Customer complaint: reckless driving violation on trip RK-0492",
  "suspendedBy": "adm_clx98234jhsf9823",
  "notifyDriver": true
}
```

#### 2. `POST /internal/v1/admin/drivers/{id}/activate`
* **Purpose:** Reactivate a suspended driver if KYC requirements are satisfied.
* **Params:** `id` (int, path parameter)
* **Body:**
```json
{
  "reason": "Verification documents renewed and cleared",
  "activatedBy": "adm_clx98234jhsf9823"
}
```

#### 3. `POST /internal/v1/admin/rides/{id}/cancel`
* **Purpose:** Admin-initiated ride cancellation executing Go cancellation rules and refund/fee checks.
* **Params:** `id` (int, path parameter)
* **Body:**
```json
{
  "reason": "Driver vehicle mechanical breakdown confirmed",
  "cancelledBy": "admin",
  "waiveCancellationFee": true
}
```

#### 4. `POST /internal/v1/admin/wallets/driver/{id}/adjust`
* **Purpose:** Atomic balance adjustment on driver ledger with balance verification.
* **Params:** `id` (int, driver ID)
* **Body:**
```json
{
  "amount": 250.00,
  "action": "credit",
  "reason": "Incentive bonus for airport trip RK-1082",
  "referenceId": "ADJ-20260926-001"
}
```

#### 5. `POST /internal/v1/admin/payments/{id}/refund`
* **Purpose:** Issue a transaction refund via payment gateway (Razorpay) and update ledger.
* **Params:** `id` (string, payment primary key)
* **Body:**
```json
{
  "amount": 185.50,
  "reason": "Trip aborted before pickup",
  "refundSpeed": "normal"
}
```

#### 6. `PUT /internal/v1/admin/pricing/fares`
* **Purpose:** Update vehicle fare structure and region fare parameters validated by Go.
* **Body:**
```json
{
  "region": "Delhi NCR",
  "vehicleFares": [
    {
      "vehicleType": "cab",
      "baseFare": 100.00,
      "perKm": 22.00,
      "specialRuleEnabled": false,
      "specialDistance": 0,
      "specialBaseFare": 0,
      "specialPerKm": 0
    },
    {
      "vehicleType": "auto",
      "baseFare": 30.00,
      "perKm": 14.00,
      "specialRuleEnabled": true,
      "specialDistance": 10.0,
      "specialBaseFare": 30.00,
      "specialPerKm": 16.50
    }
  ],
  "regionSettings": {
    "waitingChargePerMin": 2.50,
    "freeWaitingMinutes": 5,
    "nightPercentage": 10.0,
    "platformFeeMin": 15.00,
    "platformFeeMax": 50.00,
    "tollMode": "actual"
  }
}
```

---

## 6. Endpoint-by-Endpoint Response Schemas

### Standard Success Envelope:
```json
{
  "success": true,
  "data": {},
  "message": "Operation completed successfully",
  "requestId": "torkk-req-8f7a9c12-3456"
}
```

### Specific Endpoint Response Payloads:

#### 1. `POST /internal/v1/admin/drivers/{id}/suspend`
```json
{
  "success": true,
  "data": {
    "driverId": 42,
    "fullName": "Rajesh Kumar",
    "phone": "9876543210",
    "isActive": false,
    "isOnline": false,
    "status": "suspended",
    "suspendedAt": "2026-09-26T12:30:00Z",
    "reason": "Customer complaint: reckless driving violation on trip RK-0492"
  },
  "message": "Driver suspended successfully",
  "requestId": "torkk-req-8f7a9c12-3456"
}
```

#### 2. `POST /internal/v1/admin/rides/{id}/cancel`
```json
{
  "success": true,
  "data": {
    "rideId": 1045,
    "rideNumber": "RK-1045",
    "status": "cancelled",
    "cancelledBy": "admin",
    "cancellationFee": 0.00,
    "feeWaived": true,
    "refundAmount": 210.00,
    "customerPhone": "9123456780",
    "driverId": 42,
    "updatedAt": "2026-09-26T12:31:00Z"
  },
  "message": "Ride cancelled and driver notified",
  "requestId": "torkk-req-8f7a9c12-3456"
}
```

#### 3. `POST /internal/v1/admin/wallets/driver/{id}/adjust`
```json
{
  "success": true,
  "data": {
    "walletId": 88,
    "driverId": 42,
    "previousBalance": 1250.00,
    "newBalance": 1500.00,
    "adjustedAmount": 250.00,
    "transactionId": "TXN-DW-1727339460-9831",
    "ledgerEntryId": 5421,
    "createdAt": "2026-09-26T12:32:00Z"
  },
  "message": "Driver wallet credited successfully",
  "requestId": "torkk-req-8f7a9c12-3456"
}
```

#### 4. `GET /internal/v1/admin/dashboard`
```json
{
  "success": true,
  "data": {
    "customers": {
      "total": 14250,
      "active": 11800,
      "newToday": 45
    },
    "drivers": {
      "total": 3120,
      "online": 485,
      "busy": 210,
      "suspended": 24
    },
    "rides": {
      "today": 1840,
      "active": 210,
      "completed": 1510,
      "cancelled": 120
    },
    "revenue": {
      "today": 412500.00,
      "month": 9840000.00,
      "platformFeesToday": 61875.00
    }
  },
  "requestId": "torkk-req-8f7a9c12-3456"
}
```

---

## 7. Error-Code Contract

All Go internal endpoints must return a standardized JSON error response with accurate HTTP status codes:

```json
{
  "success": false,
  "code": "DRIVER_ALREADY_SUSPENDED",
  "message": "The specified driver is already suspended.",
  "requestId": "torkk-req-8f7a9c12-3456"
}
```

### Complete Code Catalog

| Error Code | HTTP Status | Existing in Go? | Description |
| :--- | :--- | :--- | :--- |
| `UNAUTHORIZED_SERVICE` | `401` | **NEW** | Missing or invalid `Authorization` service bearer token |
| `FORBIDDEN_SERVICE` | `403` | **NEW** | `X-Service-Name` header invalid or not whitelisted |
| `CORRELATION_ID_MISSING` | `400` | **NEW** | Missing `X-Request-ID` header |
| `DRIVER_NOT_FOUND` | `404` | PARTIAL | Driver ID does not exist in `drivers` table |
| `DRIVER_ALREADY_SUSPENDED` | `409` | **NEW** | Driver is already in suspended state |
| `DRIVER_ACTIVE_ON_RIDE` | `409` | **NEW** | Cannot suspend or deactivate driver while an active ride is in progress |
| `RIDE_NOT_FOUND` | `404` | PARTIAL | Ride ID does not exist in `rides` table |
| `RIDE_ALREADY_COMPLETED` | `409` | **NEW** | Ride is already in terminal `completed` status |
| `RIDE_ALREADY_CANCELLED` | `409` | **NEW** | Ride is already in terminal `cancelled` status |
| `INVALID_RIDE_TRANSITION` | `422` | **NEW** | Requested status transition violates ride state machine |
| `CUSTOMER_NOT_FOUND` | `404` | PARTIAL | User phone or ID not found in `users` table |
| `WALLET_NOT_FOUND` | `404` | **NEW** | Driver or customer wallet record not found |
| `INSUFFICIENT_FUNDS` | `422` | PARTIAL | Debit amount exceeds available balance |
| `PAYMENT_ALREADY_REFUNDED` | `409` | **NEW** | Transaction ID has already been refunded |
| `GATEWAY_REFUND_FAILED` | `502` | **NEW** | Razorpay refund API failed or rejected request |
| `INVALID_FARE_CONFIGURATION`| `422` | **NEW** | Base fare < 0, per_km <= 0, or missing vehicle rules |
| `PARCEL_NOT_FOUND` | `404` | PARTIAL | Parcel ID does not exist in `parcels` table |
| `INTERNAL_DATABASE_ERROR` | `500` | PARTIAL | Database transaction or execution failure in Go |
| `UPSTREAM_SERVICE_TIMEOUT` | `504` | **NEW** | Database lock timeout or internal execution timeout |

---

## 8. Authentication & 10. Request Correlation Contract

### Service-to-Service Protocol:
1. **Verification Mechanism:**
   * Incoming requests to `/internal/v1/admin/*` must pass through Go middleware: `internal/middleware/service_auth.go`.
   * Go verifies `X-Service-Name == "admin-backend"`.
   * Go extracts the Bearer token from the `Authorization` header and performs constant-time HMAC/SHA256 comparison against `os.Getenv("GO_SERVICE_TOKEN")`.
   * If token is invalid or missing: returns `401 Unauthorized` with `UNAUTHORIZED_SERVICE`.
2. **Context Propagation:**
   * Go extracts `X-Request-ID` and injects it into `r.Context()`.
   * If `X-Request-ID` is missing, Go generates a fallback UUID (`torkk-gen-<uuid>`) and includes it in response headers and log output.
   * Go extracts `X-Admin-ID`, `X-Admin-Role`, and `X-Admin-Email` and associates them with database audit logs.
3. **Network Isolation:**
   * In production, the `/internal/v1/admin/*` endpoints must bind to internal network interfaces or be restricted by reverse proxy (Nginx) to only accept requests originating from the Node.js backend container/IP.

---

## 9. Authorization / RBAC Mapping

Node.js verifies RBAC permissions before dispatching to Go. Go independently enforces role-level guardrails on destructive endpoints:

| Permission | Operations Allowed | Sensitive Action Guardrail in Go |
| :--- | :--- | :--- |
| `drivers.read` | View drivers, search, view documents | Permitted for all admin roles |
| `drivers.suspend` | Suspend driver, reactivate driver | Requires `role` in (`super_admin`, `operations`, `kyc`) |
| `rides.read` | View ride listings, live tracking | Permitted for all admin roles |
| `rides.cancel` | Cancel active ride, reassign driver | Requires non-empty reason; logged with `X-Admin-ID` |
| `payments.read` | View transaction history | Permitted for `super_admin`, `finance`, `support` |
| `payments.refund` | Refund payment transaction | Requires `role` in (`super_admin`, `finance`); strictly logged |
| `pricing.manage` | Update vehicle fares, waiting charges | Requires `super_admin` only |
| `wallets.manage` | Direct ledger balance adjustment | Requires `super_admin` or `finance`; ledger entry mandatory |
| `safety.manage` | Acknowledge and resolve SOS alerts | Permitted for `super_admin`, `operations`, `support` |

---

## 11. Database Ownership Matrix

| Table Name | Current Node Access | Current Go Access | Target Owner | Node Allowed Operation |
| :--- | :--- | :--- | :--- | :--- |
| `users` | Raw SQL `SELECT`, `UPDATE` | `sql.DB` `SELECT`, `INSERT` | **Go Core Backend** | **READ ONLY** (Search/Profile views) |
| `drivers` | Raw SQL `SELECT`, `INSERT`, `UPDATE` | `sql.DB` `SELECT`, `INSERT`, `UPDATE` | **Go Core Backend** | **READ ONLY** (Listings/Details) |
| `vehicles` | Raw SQL `SELECT`, `INSERT` | `sql.DB` `SELECT` | **Go Core Backend** | **READ ONLY** |
| `driver_locations` | Raw SQL `SELECT` | `sql.DB` `INSERT`, `UPDATE` | **Go Core Backend** | **READ ONLY** |
| `driver_documents` | Raw SQL `SELECT`, `INSERT`, `UPDATE` | `sql.DB` `SELECT`, `UPDATE` | **Go Core Backend** | **READ ONLY** |
| `driver_wallets` | Raw SQL `SELECT`, `INSERT`, `UPDATE` | `sql.DB` `SELECT`, `UPDATE` | **Go Core Backend** | **READ ONLY** |
| `customer_wallets` | Raw SQL `SELECT`, `INSERT`, `UPDATE` | `sql.DB` `SELECT`, `UPDATE` | **Go Core Backend** | **READ ONLY** |
| `customer_wallet_transactions` | Raw SQL `SELECT` | `sql.DB` `INSERT` | **Go Core Backend** | **READ ONLY** |
| `driver_wallet_transactions` | Raw SQL `SELECT` | Postgres Trigger (`AFTER UPDATE`) | **Go Core Backend** | **READ ONLY** |
| `rides` | Raw SQL `SELECT`, `INSERT`, `UPDATE` | `sql.DB` `SELECT`, `INSERT`, `UPDATE` | **Go Core Backend** | **READ ONLY** (Analytics / Table views) |
| `ride_events` | Raw SQL `SELECT`, `INSERT` | None | **Go Core Backend** | **READ ONLY** (Go logs state events) |
| `sos_events` | Raw SQL `SELECT`, `INSERT`, `UPDATE` | `sql.DB` `INSERT` | **Go Core Backend** | **READ ONLY** (Alerts feed) |
| `emergency_contacts` | Raw SQL `SELECT` | `sql.DB` `SELECT`, `INSERT`, `UPDATE` | **Go Core Backend** | **READ ONLY** |
| `parcels` | Raw SQL `SELECT`, `UPDATE` | `sql.DB` (internal/parcel) | **Go Core Backend** | **READ ONLY** |
| `parcel_disputes` | Raw SQL `SELECT`, `UPDATE` | None | **Go Core Backend** | **READ ONLY** |
| `coin_*` (11 tables) | Raw SQL `SELECT`, `UPDATE` | `sql.DB` (internal/coin) | **Go Core Backend** | **READ ONLY** |
| `driver_subscriptions` | Raw SQL `SELECT`, `UPDATE` | None | **Go Core Backend** | **READ ONLY** |
| `vehicle_fares` | Prisma `findMany`, `upsert` | None | **Go Core Backend** | **READ ONLY** |
| `region_fare_settings` | Prisma `findUnique`, `upsert` | None | **Go Core Backend** | **READ ONLY** |
| `admins` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `roles` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `permissions` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `role_permissions` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `refresh_tokens` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `admin_activity_logs` | Prisma `create`, `findMany` | None | **Node.js Admin** | **FULL CRUD** (Immutable append) |
| `support_tickets` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `coupons` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |
| `admin_notifications` | Prisma CRUD | None | **Node.js Admin** | **FULL CRUD** |

---

## 12. Redis Ownership Findings

* **Current Reality:**
  - Node.js backend connects to Redis (`src/config/redis.js`) and acts as the writer for `driver_locations`, geofencing searches, BullMQ background jobs, and JWT token revocation.
  - Golang backend does NOT connect to Redis.
* **Target Architecture Rule:**
  - Redis for core driver telemetry, live matching state, and ride session caching must transition to Golang ownership.
  - Node.js may query Redis for read-only geofence visualization (Admin Map) or subscribe to Pub/Sub channels for Socket.IO fanout to the web browser.
  - Node.js must not directly update driver GPS keys in Redis.

---

## 13. RabbitMQ & Event Ownership Findings

* **Current Reality:**
  - Neither codebase currently uses RabbitMQ.
  - Go dispatches asynchronous tasks using in-memory Goroutines (e.g. `notifyDriversNewRide`).
  - Node.js dispatches jobs using Redis-backed BullMQ (`src/services/queueService.js`) and listens to PostgreSQL changes via `pg_notify` (`src/services/dbListener.js`).
* **Target Architecture Strategy:**
  - When RabbitMQ is deployed, Go will publish domain events:
    - `ride.created`, `ride.assigned`, `ride.started`, `ride.completed`, `ride.cancelled`
    - `driver.suspended`, `driver.kyc_approved`
    - `payment.refunded`, `wallet.adjusted`
  - Node.js will consume these events solely to:
    - Invalidate dashboard summary caches.
    - Push real-time Socket.IO alerts to active admin panel sessions.
    - Append audit log entries.
  - Node.js will NEVER consume events to perform secondary business transactions or state mutations.

---

## 14. Direct SQL Mutation Inventory in Node.js

The following table catalogs every direct SQL mutation currently executing in Node.js that must be eliminated and replaced:

| File Location | SQL Operation | Replaced By Internal Go Endpoint |
| :--- | :--- | :--- |
| `src/controllers/customerController.js:145` | `UPDATE users SET full_name = ...` | `PUT /internal/v1/admin/customers/{id}` |
| `src/controllers/customerController.js:155` | `UPDATE users SET is_active = FALSE` | `POST /internal/v1/admin/customers/{id}/suspend` |
| `src/controllers/customerController.js:166` | `UPDATE users SET is_active = TRUE` | `POST /internal/v1/admin/customers/{id}/activate` |
| `src/controllers/customerController.js:211` | `UPDATE users SET full_name = ... (deleted)` | `DELETE /internal/v1/admin/customers/{id}` |
| `src/controllers/driverController.js:55` | `INSERT INTO drivers (...)` | `POST /internal/v1/admin/drivers` |
| `src/controllers/driverController.js:62` | `INSERT INTO vehicles (...)` | `POST /internal/v1/admin/drivers` |
| `src/controllers/driverController.js:68` | `INSERT INTO driver_wallets (...)` | `POST /internal/v1/admin/drivers` |
| `src/controllers/driverController.js:289` | `UPDATE drivers SET ...` | `PUT /internal/v1/admin/drivers/{id}` |
| `src/controllers/driverController.js:304` | `UPDATE drivers SET is_active = FALSE, is_online = FALSE` | `POST /internal/v1/admin/drivers/{id}/suspend` |
| `src/controllers/driverController.js:325` | `UPDATE drivers SET is_active = TRUE` | `POST /internal/v1/admin/drivers/{id}/activate` |
| `src/controllers/driverController.js:345` | `UPDATE drivers SET is_online = FALSE` | `POST /internal/v1/admin/drivers/{id}/force-offline` |
| `src/controllers/driverController.js:391` | `UPDATE drivers SET full_name = ... (deleted)` | `DELETE /internal/v1/admin/drivers/{id}` |
| `src/controllers/verificationController.js:329` | `UPDATE driver_documents SET verification_status = 'APPROVED'` | `POST /internal/v1/admin/kyc/documents/{id}/approve` |
| `src/controllers/verificationController.js:351` | `UPDATE drivers SET is_verified = TRUE` | `POST /internal/v1/admin/kyc/drivers/{id}/approve` |
| `src/controllers/verificationController.js:371` | `UPDATE driver_documents SET verification_status = 'REJECTED'` | `POST /internal/v1/admin/kyc/documents/{id}/reject` |
| `src/controllers/rideController.js:579` | `INSERT INTO rides (...)` | `POST /internal/v1/admin/rides` |
| `src/controllers/rideController.js:623` | `UPDATE rides SET driver_id = $1, status = 'accepted'` | `POST /internal/v1/admin/rides/{id}/assign` |
| `src/controllers/rideController.js:650` | `UPDATE rides SET status = 'in_progress', is_picked_up = 1`| `POST /internal/v1/admin/rides/{id}/start` |
| `src/controllers/rideController.js:693` | `UPDATE rides SET status = 'completed'`, `UPDATE driver_wallets` | `POST /internal/v1/admin/rides/{id}/complete` |
| `src/controllers/rideController.js:768` | `UPDATE rides SET status = 'cancelled'` | `POST /internal/v1/admin/rides/{id}/cancel` |
| `src/controllers/driverWalletController.js:114` | `UPDATE driver_wallets SET balance = $1` | `POST /internal/v1/admin/wallets/driver/{id}/adjust` |
| `src/controllers/walletController.js:105` | `UPDATE customer_wallets SET balance = $1` | `POST /internal/v1/admin/wallets/customer/{id}/adjust` |
| `src/controllers/paymentController.js:214` | Prisma `payment.update({ status: 'refunded' })` | `POST /internal/v1/admin/payments/{id}/refund` |
| `src/controllers/sosController.js:154` | `UPDATE sos_events SET status = 'acknowledged'` | `POST /internal/v1/admin/safety/alerts/{id}/acknowledge` |
| `src/controllers/sosController.js:180` | `UPDATE sos_events SET status = 'resolved'` | `POST /internal/v1/admin/safety/alerts/{id}/resolve` |

---

## 15. Existing Go Functionality That Can Be Reused

The following core business components in `Torkk-Backend-main` are fully functional and will be leveraged directly by the internal admin handlers:

1. **Driver Services (`internal/driver`):**
   * Phone normalization and database access patterns in [repository.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/driver/repository.go).
   * Trip lookup, earnings aggregation, and driver profile fetching.
2. **Ride Services (`internal/ride`):**
   * Customer ride history and status retrieval in [repository.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/repository.go).
   * Distance calculation and route validation.
3. **Payment & Razorpay (`internal/payment`):**
   * Razorpay client initialization and signature verification in [handler.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/payment/handler.go).
4. **Coin Engine (`internal/coin`):**
   * Account ledger retrieval and reward catalog parsing in [repository.go](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/repository.go).
5. **Surepass KYC (`surepass_kyc.go`):**
   * Aadhaar verification, Digilocker extraction, and facial liveness checks.

---

## 16. Missing Go Functionality & 17. New Endpoints That Must Be Implemented

To fulfill the owner's plan without duplicating business logic, the following NEW components must be constructed in Go:

### Middleware & Router:
1. `internal/middleware/service_auth.go`: Service token validator (`X-Service-Name`, `Authorization`).
2. `internal/middleware/correlation.go`: Request ID extractor and context injector (`X-Request-ID`).
3. `internal/admin/router.go`: Subrouter mounting all `/internal/v1/admin/*` endpoints.

### Internal Handlers & Business Services:
1. `internal/admin/dashboard_handler.go`: Real-time SQL aggregations for dashboard summary.
2. `internal/admin/driver_handler.go`: Driver suspension, activation, force offline, and admin creation.
3. `internal/admin/customer_handler.go`: Customer suspension, blocking, and profile updates.
4. `internal/admin/ride_handler.go`: Admin ride cancellation with state machine enforcement and fee waiver logic.
5. `internal/admin/wallet_handler.go`: Atomic wallet balance adjustments with ledger entries in `driver_wallet_transactions` and `customer_wallet_transactions`.
6. `internal/admin/kyc_handler.go`: Administrative approval/rejection of driver documents and sync with `drivers.is_verified`.
7. `internal/admin/pricing_handler.go`: Fare rules validation and storage engine (reading and updating `vehicle_fares` and `region_fare_settings`).

---

## 18. Risks and Unresolved Architectural Questions

1. **Synthetic Perturbations in Go Source:**
   * *Risk:* In `internal/ride/service.go`, `internal/coin/service.go`, and `internal/parcel/handler.go`, artificial modifications (`localSequence`, `distortCreditValue`, `sequence%3 == 0`) alter values.
   * *Resolution Strategy:* These artificial branches must be sanitized during Phase 3 so that calculations are strictly deterministic and reflect production database values.
2. **Compilation Glitch in `internal/server/routes/routes.go`:**
   * *Risk:* Lines 84-91 reference undeclared `handlers.Parcel*`.
   * *Resolution Strategy:* Refactor parcel routes to receive handlers through the standard `RouteBindings` struct.
3. **Database Types Mismatch (`TEXT` vs `INTEGER` PKs):**
   * *Risk:* Admin Prisma tables use cuid `TEXT` foreign keys (e.g. `driver_subscriptions.driver_id TEXT`), while core tables use `INTEGER` primary keys (`drivers.id INT`).
   * *Resolution Strategy:* Handlers must explicitly cast string IDs to integer (`strconv.Atoi`) when interacting with core tables.
4. **Razorpay Key Management:**
   * *Risk:* Both Node.js and Go currently maintain Razorpay keys.
   * *Resolution Strategy:* Refund execution must reside strictly in Go; Node.js will only retain webhook ingestion if needed, or proxy webhooks to Go.

---

## 19. Recommended Implementation Order

1. **Milestone 1 — Core Infrastructure:**
   * Add Go service auth middleware, correlation handler, and error response helper.
   * Build Node.js `GoBackendClient` (`src/services/goBackend/client.js`).
2. **Milestone 2 — High Priority Operational Endpoints (Drivers & Rides):**
   * Implement Go `/internal/v1/admin/drivers/{id}/suspend` and `/activate`.
   * Implement Go `/internal/v1/admin/rides/{id}/cancel`.
   * Refactor Node.js `driverController.js` and `rideController.js` to eliminate direct SQL mutations.
3. **Milestone 3 — KYC & Customers:**
   * Implement Go `/internal/v1/admin/kyc/*` and `/internal/v1/admin/customers/*`.
   * Refactor Node.js `verificationController.js` and `customerController.js`.
4. **Milestone 4 — Financial & Wallets:**
   * Implement Go `/internal/v1/admin/wallets/*` and `/internal/v1/admin/payments/{id}/refund`.
   * Refactor Node.js `driverWalletController.js`, `walletController.js`, and `paymentController.js`.
5. **Milestone 5 — Pricing, Subscriptions & Dashboard Aggregations:**
   * Implement Go `/internal/v1/admin/pricing/*` and `/internal/v1/admin/dashboard`.
   * Refactor Node.js `fareController.js` and `analyticsController.js`.

---

## PHASE 3 IMPLEMENTATION QUEUE

This queue contains strictly the required Go endpoints and supporting files to be implemented in Phase 3:

```
[ ] 1. Go Middleware: internal/middleware/service_auth.go
    - Validates X-Service-Name == "admin-backend"
    - Validates Authorization: Bearer <GO_SERVICE_TOKEN>
    - Extracts X-Request-ID, X-Admin-ID, X-Admin-Role

[ ] 2. Go Response Helper: internal/admin/response.go
    - Standard JSON envelope: Success, Data, Code, Message, RequestID

[ ] 3. Go Route Mount: internal/admin/routes.go
    - Mounts /internal/v1/admin subrouter on http.DefaultServeMux

[ ] 4. Driver Admin Endpoints: internal/admin/driver_handler.go
    - POST /internal/v1/admin/drivers/{id}/suspend
    - POST /internal/v1/admin/drivers/{id}/activate
    - POST /internal/v1/admin/drivers/{id}/force-offline
    - POST /internal/v1/admin/drivers
    - PUT  /internal/v1/admin/drivers/{id}
    - DEL  /internal/v1/admin/drivers/{id}

[ ] 5. Ride Admin Endpoints: internal/admin/ride_handler.go
    - POST /internal/v1/admin/rides/{id}/cancel
    - POST /internal/v1/admin/rides/{id}/assign
    - POST /internal/v1/admin/rides/{id}/reassign
    - POST /internal/v1/admin/rides/{id}/start
    - POST /internal/v1/admin/rides/{id}/complete

[ ] 6. KYC Admin Endpoints: internal/admin/kyc_handler.go
    - POST /internal/v1/admin/kyc/documents/{id}/approve
    - POST /internal/v1/admin/kyc/documents/{id}/reject
    - POST /internal/v1/admin/kyc/drivers/{id}/approve
    - POST /internal/v1/admin/kyc/drivers/{id}/reject

[ ] 7. Customer Admin Endpoints: internal/admin/customer_handler.go
    - POST /internal/v1/admin/customers/{id}/suspend
    - POST /internal/v1/admin/customers/{id}/activate
    - POST /internal/v1/admin/customers/{id}/block
    - PUT  /internal/v1/admin/customers/{id}
    - DEL  /internal/v1/admin/customers/{id}

[ ] 8. Wallet & Payment Admin Endpoints: internal/admin/wallet_handler.go
    - POST /internal/v1/admin/wallets/driver/{id}/adjust
    - POST /internal/v1/admin/wallets/customer/{id}/adjust
    - POST /internal/v1/admin/payments/{id}/refund

[ ] 9. Pricing & Fare Admin Endpoints: internal/admin/pricing_handler.go
    - GET /internal/v1/admin/pricing/fares
    - PUT /internal/v1/admin/pricing/fares

[ ] 10. Dashboard Stats Endpoint: internal/admin/dashboard_handler.go
    - GET /internal/v1/admin/dashboard
    - GET /internal/v1/admin/dashboard/live
```
