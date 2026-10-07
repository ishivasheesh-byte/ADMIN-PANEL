# TORKK — Women-First Urban Mobility & Parcel Logistics Platform
### Complete System Overview & Technical Architecture Reference

---

## 1. Executive Summary

**Torkk** is an enterprise-grade, women-first ride-hailing and on-demand parcel logistics platform. Designed from the ground up for safety, speed, and real-time reliability, Torkk provides secure daily urban commuting for women, operated by verified drivers, alongside high-efficiency city parcel delivery.

The ecosystem integrates three principal software components:
1. **Customer & Driver Mobile Applications (Flutter)**: Real-time booking, navigation, OTP verification, live trip telemetry, and digital wallet.
2. **Go Core Backend (`Torkk-Backend-main`)**: High-performance, low-latency microservice engine managing real-time ride matching, state machines, government identity verification (KYC), and core financial ledgers.
3. **Node.js Admin Backend & Web Panel (`backend/` & `frontend/`)**: Full-featured operations control center handling fleet management, live ride monitoring, SOS emergency escalation, fare configuration, analytics, and role-based access control.

---

## 2. High-Level System Architecture

```
                                      CLIENT APPLICATIONS
                       ┌───────────────────────┴───────────────────────┐
                       ▼                                               ▼
              Customer Mobile App                             Driver Mobile App
               (Flutter / Dart)                                (Flutter / Dart)
                       │                                               │
                       │ HTTPS Public APIs (/api/v1/...)               │ HTTPS Public APIs (/api/v1/...)
                       └───────────────────────┬───────────────────────┘
                                               ▼
                                  ┌─────────────────────────┐
                                  │   NGINX REVERSE PROXY   │
                                  │   (TLS / Rate Limiting) │
                                  └────────────┬────────────┘
                                               │
                       ┌───────────────────────┴───────────────────────┐
                       ▼                                               ▼
            ┌─────────────────────┐                         ┌─────────────────────┐
            │   GO CORE BACKEND   │                         │ NODE.JS ADMIN BACKEND│
            │     (Port 8080)     │                         │     (Port 5000)     │
            │ Single Source Truth │◄─── Internal REST ──────┤ Express & Prisma    │
            │ Mobile APIs / State │    (/internal/v1/admin) │ Socket.io / BullMQ  │
            └──────────┬──────────┘    (Bearer Service Auth)└──────────┬──────────┘
                       │                                               │
                       │             SHARED DATA LAYER                 │
                       └───────────────────────┬───────────────────────┘
                                               ▼
                                  ┌─────────────────────────┐
                                  │  POSTGRESQL 15+ (PostGIS)│
                                  │   Authoritative DB      │
                                  │      `torkk_db`         │
                                  └────────────┬────────────┘
                                               │
                                  ┌────────────┴────────────┐
                                  ▼                         ▼
                       ┌─────────────────────┐   ┌─────────────────────┐
                       │   REDIS 7+ (Memory) │   │ CLOUD INTEGRATIONS  │
                       │ - BullMQ Job Queues │   │ - Surepass (Gov KYC)│
                       │ - Driver Telemetry  │   │ - Razorpay (Pay)    │
                       │ - Token Blocklist   │   │ - Google Maps (Nav) │
                       └─────────────────────┘   │ - Cloudinary (Docs) │
                                                 │ - MSG91 (SMS/OTP)   │
                                                 │ - Firebase (FCM)    │
                                                 └─────────────────────┘
```

---

## 3. Platform Modules & Sections Breakdown

### Section A: Ride Hailing & Real-Time Dispatch Engine
- **Dynamic Trip Estimation:** Calculates real-time distance and estimated duration using Google Maps Distance Matrix. Applies base fares, per-kilometer pricing, per-minute wait time, night multipliers, and dynamic surge.
- **Matchmaking & Dispatch:** Geographically searches nearby active, online drivers within configurable radiuses (default 15 km in Delhi-NCR) using PostGIS spatial indexes (`ST_DWithin`).
- **OTP Verification Flow:** Prevents unauthorized rides and ensures safety. A 4-digit pickup OTP is generated for the customer and must be validated by the driver before trip commencement.
- **Trip State Machine:** Strictly enforced state transitions:
  $$\text{REQUESTED} \longrightarrow \text{MATCHED} \longrightarrow \text{REACHED} \longrightarrow \text{STARTED} \longrightarrow \text{COMPLETED} \longrightarrow \text{PAID}$$
  *Cancellations are governed by admin-configured grace periods and cancellation fee rules.*

---

### Section B: Driver Fleet Management & Automated KYC
- **Fleet Verification (Surepass Integration):**
  - **Aadhaar Verification:** Sends official UIDAI OTP to the driver's phone; auto-extracts verified name, DOB, gender, and official photograph.
  - **Driving License (DL):** Real-time verification against Ministry of Road Transport & Highways (Parivahan) records.
  - **Vehicle Registration Certificate (RC):** Queries VAHAN registry for vehicle model, fuel type, fitness validity, and insurance status.
  - **Face Liveness / Biometrics:** AI facial analysis on uploaded selfies to prevent impersonation or document spoofing.
- **Admin Document Portal:** Operations staff review submitted high-res documents (stored in Cloudinary) with one-click approve, reject (with custom reason), and re-submission requests.
- **Lifecycle Controls:** Instant driver suspension, reactivation, force-offline (for misbehaving drivers), and profile updates.

---

### Section C: Parcel & Express Courier Logistics
- **Multi-Category Delivery:** Supports documents, small parcels, electronics, clothing, and custom items.
- **Volumetric & Weight Pricing:** Automatic calculation based on weight brackets and dimensions (L x W x H) alongside distance.
- **Pickup & Delivery Validation:** Real-time sender and recipient contact confirmation with secure delivery verification.
- **Dispute & Damage Resolution:** In-dashboard dispute claims with image evidence, refund triggers, and customer credit compensation.

---

### Section D: Women Safety & SOS Emergency Hub
- **Instant SOS Alert Trigger:** Rider or driver can trigger an emergency SOS at any time with current GPS coordinates and trip details.
- **Automated Emergency Dispatch:**
  - Pushes emergency alert to the Admin Panel dashboard with audio alarm.
  - Asynchronously dispatches SMS alerts with live tracking links to user-defined emergency contacts.
  - BullMQ queue prioritizes SOS escalations with 99.99% delivery guarantee.
- **Safety Resolution Console:** Dedicated tracking board for operations leads to log police coordination, contact field teams, and mark incidents resolved with mandatory incident reports.

---

### Section E: Financial Ledger, Wallets & Payments
- **Customer Digital Wallet:** In-app wallet powered by Razorpay. Users can add funds, pay for rides, and receive instant ride refunds.
- **Driver Earnings & Auto-Recharge:**
  - Automated deduction of platform commission upon ride completion.
  - Minimum wallet balance threshold for drivers to receive new rides.
  - Automated Razorpay recharge triggers when driver balance drops below required thresholds.
- **Double-Entry Financial Ledger:** PostgreSQL triggers (`trg_sync_payment_ledger` and `trg_sync_driver_wallet_ledger`) maintain immutable balance audit trails, preventing accounting drift.

---

### Section F: Loyalty, Rewards & Torkk Coins
- **Gamified Rewards:** Driver milestones, trip streak bonuses, and customer referral codes.
- **Torkk Coins:** Reward currency earned on rides and missions, redeemable for trip discounts or wallet balance credit.
- **Admin Economy Controls:** Adjust coin conversion ratios, expiry durations, maximum redeemable percentages per trip, and promotional campaigns.

---

### Section G: Fares, Subscriptions & Geofence Settings
- **Vehicle Category Fares:** Granular pricing rules per vehicle category (Bike, Auto, Economy Mini, Comfort Sedan, Electric Vehicle).
- **Driver Subscriptions:** Zero-commission subscription plans (Daily, Weekly, Monthly passes) enabling predictable earnings for full-time drivers.
- **Delhi-NCR Geofencing:** Bounding-box and polygon boundary coordinates defining active operating zones, preventing out-of-bounds dispatch.

---

### Section H: Security, Governance & Audit Trail
- **Role-Based Access Control (RBAC):** Tiered permissions across Super Admin, Operations Manager, KYC Verifier, Safety Officer, and Finance Accountant.
- **Immutable Activity Logs:** Every single admin action (driver suspension, wallet edit, fare change) logs admin ID, timestamp, IP address, user-agent, and before/after mutation diff.
- **Network Isolation:** Public traffic to `/internal/v1/admin/*` is strictly blocked by Nginx reverse proxy (HTTP 403 Forbidden). Internal communication is authorized exclusively with cryptographic `GO_SERVICE_TOKEN` bearer headers.

---

## 4. Technology Stack Summary

| Layer | Component | Technologies |
| :--- | :--- | :--- |
| **Frontend Web** | Admin Panel SPA | React 18, Vite, Tailwind CSS, Lucide Icons, Socket.io-client |
| **Admin API** | Operational Backend | Node.js (v20+), Express 5, Prisma ORM, BullMQ, ioredis |
| **Core Service** | High-Speed Backend | Golang (v1.22+), standard `net/http`, PostGIS drivers |
| **Database** | Primary Relational DB | PostgreSQL 15+ with PostGIS geospatial extension |
| **Cache & Queues**| Telemetry & Tasks | Redis 7+ (Upstash / Render / ElastiCache) + BullMQ |
| **Reverse Proxy** | Edge Gateway | Nginx (HTTP/2, TLS 1.3, SSL termination, rate limits) |

---

## 5. Third-Party Integrations & External Services

| Service | Provider | Purpose |
| :--- | :--- | :--- |
| **Identity & KYC** | **Surepass.io** | Aadhaar OTP, DL lookup, Vehicle RC check, Face Liveness |
| **Payment Gateway** | **Razorpay** | Ride payments, customer wallet top-ups, driver auto-recharge |
| **Mapping & Routing** | **Google Maps API** | Geocoding, Places Autocomplete, Distance Matrix, Directions |
| **Media Storage** | **Cloudinary** | Driver KYC documents, vehicle photos, and dispute evidence |
| **SMS & OTP** | **MSG91** | User authentication OTPs, driver notifications, SOS alerts |
| **Push Alerts** | **Firebase (FCM)** | Real-time push notifications to Android & iOS mobile apps |
| **Transactional Email** | **Brevo (Sendinblue)** | Admin notifications, password resets, financial statements |

---

## 6. Directory Structure

```
admin-panel-main/
│
├── frontend/                     # React + Vite Admin Panel UI
│   ├── src/pages/                # 30+ Management Pages (KYC, Fares, SOS, etc.)
│   ├── src/components/           # Reusable UI component library
│   └── package.json
│
├── backend/                      # Node.js Admin Backend & API Gateway
│   ├── src/controllers/          # Admin business logic & Go proxying
│   ├── src/services/goBackend/   # Internal Go client (Bearer service token)
│   ├── src/services/queueService # BullMQ workers (GPS, SOS, Notifications)
│   ├── prisma/schema.prisma      # Admin database schema & models
│   └── package.json
│
├── Torkk-Backend-main/           # Golang Core Engine & Mobile API Server
│   ├── internal/admin/           # /internal/v1/admin/* route handlers
│   ├── internal/driver/          # Driver registration, trip matching
│   ├── internal/ride/            # Ride state machine & fare engine
│   ├── internal/auth/            # Phone normalization, OTP auth
│   ├── surepass_kyc.go           # Surepass Aadhaar, DL, RC verification
│   ├── main.go                   # Go HTTP server entry point
│   └── go.mod
│
├── database/                     # PostgreSQL Migrations & Seeding Scripts
│   ├── 001_create_database.sql   # Extensions, core types, initial setup
│   ├── 004_create_tables.sql     # 34+ relational tables (rides, users, wallets)
│   └── 012_fix_coin_transactions # Final schema stabilization updates
│
└── deploy/                       # Production Deployment Assets
    └── nginx/
        └── torkk-production.conf # Production Nginx reverse proxy configuration
```

---

## 7. Quick Start & Local Development

### 1. Database Setup
```bash
# Ensure PostgreSQL (with PostGIS) is running locally
createdb torkk_db
cd database
node setup_database.js
```

### 2. Node.js Admin Backend
```bash
cd backend
npm install
npm run db:generate
npm run dev
# Running on http://localhost:5000
```

### 3. Go Core Backend
```bash
cd Torkk-Backend-main
go run main.go
# Running on http://localhost:8080
```

### 4. Admin Frontend
```bash
cd frontend
npm install
npm run dev
# Running on http://localhost:5173
```

---

## 8. License & Confidentiality

**Confidential & Proprietary.**  
Copyright © 2026 BlackOriginX / Torkk Technologies. All rights reserved.  
Unauthorized copying, reverse engineering, or distribution of this software and documentation is strictly prohibited.
