# Torkk Architecture Decision Records (ADR)

## ADR-001: Standardization on Redis + BullMQ for Asynchronous Queues

### Status
Accepted & Implemented

### Context
The original target architecture specification mentioned RabbitMQ under event/message processing alongside Redis for caching. During the integration and audit phase, the actual backend codebase was analyzed to identify message and queue requirements.

### Analysis & Findings
1. **Existing Queue Implementation:** The Node Admin Backend already utilizes **BullMQ** on top of **Redis** (`src/services/queueService.js`) with dedicated workers and concurrency controls:
   - `notificationQueue`: Handles asynchronous dispatch of FCM push notifications and SMS alerts.
   - `gpsQueue`: Handles batch processing and persistence of driver telemetry and location coordinates.
   - `sosQueue`: Handles emergency SOS alert escalation, dispatching, and audit logging.
2. **Client Compatibility:** Neither the Flutter mobile applications nor the Go Core Backend interface with RabbitMQ. All real-time pub/sub and state updates are delivered via Socket.io / WebSocket and Redis key-value caching.
3. **Operational Overhead:** Deploying and maintaining a separate RabbitMQ cluster alongside Redis would introduce redundant broker infrastructure, duplicated connection pooling, increased deployment complexity, and unnecessary cloud costs without providing additional functional benefit.

### Decision
- Standardize on **Redis + BullMQ** as the sole asynchronous message queue and caching layer for Torkk.
- Do **not** deploy RabbitMQ.
- The Go Core Backend includes native RESP socket integration for Redis with non-blocking graceful fallback when Redis is offline.

### Consequences
- **Positive:** Single, unified caching and queue technology stack; zero duplicate infrastructure; simplified Docker/Kubernetes deployment.
- **Negative:** Workloads requiring AMQP-specific features (such as complex topic exchange routing) are not natively available, but are not needed by current or planned ride-hailing/parcel workflows.
