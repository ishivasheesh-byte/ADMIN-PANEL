# Fixes Report

**Date:** 30-10-2026

## Changes made

- Blocked refresh tokens that were revoked during logout.
- Disconnect sockets when access tokens expire; refresh the session and reconnect the admin panel, restoring active live subscriptions.
- Made the production health check report degraded when Redis is unavailable.
- Configured Socket.IO to use WebSocket transport for scaled Render deployments.
- Updated CORS to trust only the exact configured production origins.
- Restricted driver push-token registration to the driver's own account.
- Prevented non-super-admin accounts from creating a super-admin account through the registration API.
- Changed production API and login rate limits to use shared Redis counters across backend instances.
- Removed the misleading default-credential note from the Render configuration.


