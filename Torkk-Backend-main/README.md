# Torkk Backend

Torkk Backend powers the Torkk customer and driver apps. It provides APIs for authentication, ride booking and tracking, payments, wallets, KYC, notifications, and driver operations.

Built with Go, PostgreSQL, and Swagger, with integrations for OTP, payments, KYC, and push notifications.

Torkk is currently under active development and will launch soon.

## Run locally

1. Copy `.env.example` to `.env` and configure PostgreSQL plus any required provider credentials.
2. Start the server:

```bash
go run .
```

The API runs on `http://localhost:8080` by default. Swagger UI is available at `http://localhost:8080/swagger/index.html`.

## Project layout

- `internal/auth` — customer authentication layers
- `internal/config` — environment configuration
- `internal/database` — PostgreSQL setup
- `internal/server/routes` — HTTP route registration
- `docs` — generated Swagger documentation

## Driver payout account submission

The driver app can submit or replace a payout account with `POST` or `PUT /api/driver/bank-details`.
This endpoint uses the authenticated driver's bearer token to identify the driver and accepts
`account_holder_name`, `account_number`, `ifsc_code`, `bank_name`, and optional `branch_name` / `account_type`.
The legacy `PUT /api/driver/bank-account` endpoint remains available for OTP-verified submissions;
that legacy request requires the driver's phone number and a fresh OTP, which is consumed atomically.
Both endpoints encrypt the account number with AES-256-GCM before it is stored. Configure
`BANK_ACCOUNT_ENCRYPTION_KEY` on the Go backend (generate one with
`openssl rand -hex 32` and store it in the secret manager).
The admin driver's detail response exposes only the masked account number and the account's
`pending` verification status.

## Notify Me location availability

Customers can register or refresh a device location with `POST /api/location/notify-me`:

```json
{"latitude":28.6139,"longitude":77.2090,"fcmToken":"<device-fcm-token>"}
```

After an admin activates a service area, the Node admin backend calls
`POST /internal/v1/location/areas/{areaID}/notify` with no body and the
`X-Internal-API-Key` header. Configure `GO_INTERNAL_API_KEY` to the same secret
in both services. Go matches pending subscriptions against the area's center
and radius, sends the availability notification, and retries transient FCM
failures in its background worker. The service area record is created by the
Node admin backend in the shared database.

Example JSON body:

```json
{
  "phone": "+919876543210",
  "otp": "123456",
  "account_holder_name": "Lakshmi Devi",
  "account_number": "123456789012",
  "ifsc_code": "HDFC0001234",
  "bank_name": "HDFC Bank",
  "account_type": "savings"
}
```
