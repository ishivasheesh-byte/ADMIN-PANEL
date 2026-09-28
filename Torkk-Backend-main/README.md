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
