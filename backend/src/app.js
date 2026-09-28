const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

// Docker Compose uses `db`; local PostgreSQL is exposed on localhost.
// Admin backend server entry point
if (process.env.DATABASE_URL) {
  let rawDatabaseUrl = process.env.DATABASE_URL.trim();
  if (rawDatabaseUrl.startsWith("DATABASE_URL=")) {
    rawDatabaseUrl = rawDatabaseUrl.slice("DATABASE_URL=".length).trim();
  }
  if ((rawDatabaseUrl.startsWith('"') && rawDatabaseUrl.endsWith('"')) || (rawDatabaseUrl.startsWith("'") && rawDatabaseUrl.endsWith("'"))) {
    rawDatabaseUrl = rawDatabaseUrl.slice(1, -1).trim();
  }
  try {
    const databaseUrl = new URL(rawDatabaseUrl);
    if (process.env.NODE_ENV !== "production" && databaseUrl.hostname === "db") {
      databaseUrl.hostname = "localhost";
      process.env.DATABASE_URL = databaseUrl.toString();
      console.warn(
        "Local development: DATABASE_URL host normalized from db to localhost",
      );
    } else {
      process.env.DATABASE_URL = databaseUrl.toString();
    }
  } catch (urlErr) {
    process.env.DATABASE_URL = rawDatabaseUrl;
  }
}

// ─── Validate Critical Env Vars ──────────────────────────────────
const REQUIRED_ENV = [
  "JWT_SECRET",
  "JWT_REFRESH_SECRET",
  "SUPER_ADMIN_EMAIL",
  "SUPER_ADMIN_PASSWORD",
];
const MISSING = REQUIRED_ENV.filter(
  (k) => !process.env[k] || !process.env[k].trim(),
);
if (MISSING.length) {
  console.warn(`WARNING: Missing required env vars: ${MISSING.join(", ")}`);
}
console.log(
  `SUPER_ADMIN_EMAIL: ${process.env.SUPER_ADMIN_EMAIL ? "SET" : "NOT SET"}`,
);
console.log(
  `SUPER_ADMIN_PASSWORD: ${process.env.SUPER_ADMIN_PASSWORD ? "SET" : "NOT SET"}`,
);
console.log(`JWT_SECRET: ${process.env.JWT_SECRET ? "SET" : "NOT SET"}`);

const http = require("http");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const hpp = require("hpp");

const prisma = require("./config/database");
const redis = require("./config/redis");
const { initSocketIO, broadcastToAdmins } = require("./config/socket");
const { errorHandler } = require("./middleware/errorHandler");
const { authenticate, authorize } = require("./middleware/auth");

// Route imports
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const customerRoutes = require("./routes/customers");
const driverRoutes = require("./routes/drivers");
const verificationRoutes = require("./routes/verification");
const rideRoutes = require("./routes/rides");
const rideHistoryRoutes = require("./routes/rideHistory");
const paymentRoutes = require("./routes/payments");
const walletRoutes = require("./routes/wallet");
const driverWalletRoutes = require("./routes/driverWallet");
const couponRoutes = require("./routes/coupons");
const notificationRoutes = require("./routes/notifications");
const analyticsRoutes = require("./routes/analytics");
const supportRoutes = require("./routes/support");
const trackingRoutes = require("./routes/tracking");
const settingsRoutes = require("./routes/settings");
const sosRoutes = require("./routes/sos");
const searchRoutes = require("./routes/search");
const driverRatingRoutes = require("./routes/driverRatings");
const subscriptionRoutes = require("./routes/subscriptions");
const autoRechargeRoutes = require("./routes/autoRecharge");
const fareRoutes = require("./routes/fare");
const adminNotificationRoutes = require("./routes/adminNotifications");
const parcelRoutes = require("./routes/parcels");
const coinsRoutes = require("./routes/coins");
const bootstrap = require("./utils/bootstrap");
const { ensureDbTables } = require("./utils/ensureDbTables");
const { seedFare } = require("./utils/seedFare");
const { seedMockLocations } = require("./utils/seedMockLocations");
const { initSettings } = require("./controllers/settingsController");
const { initQueueService, startWorkers } = require("./services/queueService");
const { startDbListener } = require("./services/dbListener");
const { initFirebase } = require("./services/pushService");
const { initCloudinary } = require("./services/uploadService");
const { initEmailService } = require("./services/emailService");
const {
  startNotificationScheduler,
  stopNotificationScheduler,
} = require("./services/notificationScheduler");
const {
  startAutoRechargeScheduler,
  stopAutoRechargeScheduler,
} = require("./services/autoRechargeScheduler");

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// ─── Initialize Socket.IO ───────────────────────────────────────
const io = initSocketIO(server);

// Make io accessible to routes via req.app.get('io')
app.set("io", io);

// ─── Global Middleware ───────────────────────────────────────────
app.set("trust proxy", 1);
app.use(helmet());

// Request ID for log correlation (consumed by the error handler)
app.use((req, res, next) => {
  req.id = crypto.randomUUID().slice(0, 8);
  res.setHeader("X-Request-Id", req.id);
  next();
});

// CORS: configurable via CORS_ORIGINS (comma-separated). Production defaults to
// the real admin panel origin (admin.torkk.in). Rejected origins are logged in dev.
const rawCors = (process.env.CORS_ORIGINS || "").replace(/^["']|["']$/g, "");
const corsOrigins = rawCors
  ? rawCors
      .split(",")
      .map((s) => s.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, ""))
      .filter(Boolean)
  : process.env.NODE_ENV === "production"
    ? ["https://admin.torkk.in"]
    : [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:5174",
      ];

// Always ensure production domain is in allowed origins
if (!corsOrigins.includes("https://admin.torkk.in")) {
  corsOrigins.push("https://admin.torkk.in");
}

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser clients (curl, server-to-server) and same-origin requests
      if (!origin || corsOrigins.includes(origin) || corsOrigins.includes("*")) {
        return callback(null, true);
      }
      const cleanOrigin = origin.replace(/\/+$/, "");
      if (corsOrigins.includes(cleanOrigin)) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[cors] Rejected origin: ${origin}`);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

const { handleWebhook } = require("./controllers/paymentGatewayController");

app.use(compression());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// ─── Razorpay Webhook (mounted BEFORE express.json to capture raw Buffer) ─────
app.post("/api/razorpay/webhook", express.raw({ type: "*/*" }), handleWebhook);

app.use(
  express.json({
    limit: "2mb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(hpp());
app.use('/uploads', express.static(path.resolve(__dirname, '../public/uploads')));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "development" ? 50000 : 5000,
  skip: (req) => {
    const ip = req.ip || req.connection?.remoteAddress || "";
    if (
      process.env.NODE_ENV !== "production" ||
      ip.includes("127.0.0.1") ||
      ip.includes("::1") ||
      ip.includes("::ffff:127.0.0.1")
    ) {
      return true;
    }
    if (req.path === "/health" || req.path.startsWith("/health") || req.path.startsWith("/auth")) {
      return true;
    }
    return false;
  },
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});
app.use("/api", limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: "Too many auth attempts. Please try again later.",
  },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    message: "Too many refresh attempts. Please try again later.",
  },
});

// ─── Health Check ────────────────────────────────────────────────
app.get("/api/health", async (req, res) => {
  const dbOk = await prisma.$queryRaw`SELECT 1`
    .then(() => true)
    .catch(() => false);
  const redisOk = redis.isRedisConnected();
  const socketConnections = io.engine ? io.engine.clientsCount : 0;

  res.json({
    success: true,
    status: dbOk ? "healthy" : "degraded",
    database: dbOk ? "connected" : "disconnected",
    redis: redisOk ? "connected" : "in-memory fallback",
    websocket: { status: "active", connections: socketConnections },
    timestamp: new Date().toISOString(),
  });
});

// ─── Debug: Check env var status & admin in DB (Secured) ─────────
app.get(
  "/api/debug/env",
  authenticate,
  authorize("super_admin"),
  async (req, res) => {
    if (process.env.NODE_ENV === "production") {
      return res
        .status(404)
        .json({ success: false, message: "Endpoint not available." });
    }

    const admin = await prisma.admin.findFirst({
      where: { email: process.env.SUPER_ADMIN_EMAIL },
    });
    res.json({
      success: true,
      env: {
        NODE_ENV: process.env.NODE_ENV,
        SUPER_ADMIN_EMAIL_SET: !!process.env.SUPER_ADMIN_EMAIL,
        SUPER_ADMIN_PASSWORD_SET: !!process.env.SUPER_ADMIN_PASSWORD,
      },
      adminInDb: admin ? { exists: true, isActive: admin.isActive } : null,
    });
  },
);

// ─── API Routes ──────────────────────────────────────────────────
const razorpayRoutes = require("./routes/razorpay");
app.use("/api/razorpay", razorpayRoutes);
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/drivers", driverRoutes);
app.use("/api/verification", verificationRoutes);
app.use("/api/rides", rideRoutes);
app.use("/api/ride-history", rideHistoryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/driver-wallet", driverWalletRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/tracking", trackingRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/sos", sosRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/ratings", driverRatingRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/subscriptions/drivers", subscriptionRoutes);
app.use("/api/auto-recharge", autoRechargeRoutes);
app.use("/api/admin/fare", fareRoutes);
app.use("/api/admin/notifications", adminNotificationRoutes);
app.use("/api/admin-notifications", adminNotificationRoutes);
app.use("/api/parcels", parcelRoutes);
app.use("/api/admin/parcels", parcelRoutes);
app.use("/api/coins", coinsRoutes);
app.use("/api/admin/coins", coinsRoutes);

// ─── API Documentation ──────────────────────────────────────────
app.get("/api", (req, res) => {
  res.json({
    success: true,
    message: "Torkk Admin Panel API",
    version: "1.1.0",
    endpoints: {
      auth: {
        "POST /api/auth/login": "Admin login",
        "POST /api/auth/register": "Register new admin (super_admin only)",
        "POST /api/auth/refresh": "Refresh access token",
        "GET /api/auth/me": "Get current admin profile",
        "POST /api/auth/logout": "Logout",
      },
      customers: {
        "GET /api/customers": "List all customers (paginated, searchable)",
        "GET /api/customers/stats": "Customer statistics",
        "GET /api/customers/:id":
          "Customer detail (with wallet, recent rides, payments)",
        "PUT /api/customers/:id": "Update customer",
        "POST /api/customers/:id/suspend": "Suspend customer",
        "POST /api/customers/:id/activate": "Reactivate customer",
        "DELETE /api/customers/:id": "Delete customer",
      },
      drivers: {
        "GET /api/drivers": "List all drivers",
        "GET /api/drivers/stats": "Driver statistics",
        "GET /api/drivers/pending-verification": "Drivers pending verification",
        "GET /api/drivers/:id": "Driver detail",
        "PUT /api/drivers/:id": "Update driver",
        "POST /api/drivers/:id/suspend": "Suspend driver",
        "POST /api/drivers/:id/activate": "Activate driver",
        "DELETE /api/drivers/:id": "Delete driver",
      },
      verification: {
        "GET /api/verification": "Verification queue",
        "GET /api/verification/stats": "Verification stats",
        "GET /api/verification/:driverId": "Driver documents",
        "POST /api/verification/:driverId/documents": "Upload document",
        "PUT /api/verification/:documentId/approve": "Approve document",
        "PUT /api/verification/:documentId/reject": "Reject document",
        "PUT /api/verification/:documentId/re-upload": "Request re-upload",
        "POST /api/verification/:driverId/approve-all":
          "Approve all driver docs",
        "POST /api/verification/:driverId/reject-all": "Reject all driver docs",
      },
      rides: {
        "GET /api/rides": "List all rides",
        "GET /api/rides/stats": "Ride statistics",
        "GET /api/rides/live": "Live active rides",
        "GET /api/rides/requests": "Ride requests queue",
        "GET /api/rides/:id": "Ride detail",
        "POST /api/rides": "Create ride",
        "POST /api/rides/:id/assign-driver": "Assign driver to ride",
        "POST /api/rides/:id/start": "Start ride",
        "POST /api/rides/:id/complete": "Complete ride",
        "POST /api/rides/:id/cancel": "Cancel ride",
      },
      payments: {
        "GET /api/payments": "List transactions",
        "GET /api/payments/stats": "Payment statistics",
        "GET /api/payments/export": "Export transactions",
        "GET /api/payments/:id": "Transaction detail",
        "POST /api/payments/refund/:id": "Refund transaction",
      },
      wallet: {
        "GET /api/wallet": "List wallet transactions",
        "GET /api/wallet/stats": "Wallet statistics",
        "GET /api/wallet/:customerId": "Customer wallet detail",
        "POST /api/wallet/topup": "Top up wallet",
        "POST /api/wallet/withdraw": "Withdraw from wallet",
      },
      coupons: {
        "GET /api/coupons": "List coupons (search, sort, filter)",
        "GET /api/coupons/stats": "Coupon statistics",
        "GET /api/coupons/export": "Export coupons as CSV",
        "GET /api/coupons/analytics/:id": "Coupon analytics & redemptions",
        "GET /api/coupons/:id": "Coupon detail",
        "POST /api/coupons": "Create coupon",
        "POST /api/coupons/validate": "Validate coupon code",
        "PUT /api/coupons/:id": "Update coupon",
        "PATCH /api/coupons/:id/status": "Toggle coupon status",
        "DELETE /api/coupons/:id": "Delete coupon",
      },
      notifications: {
        "GET /api/notifications": "List notifications",
        "GET /api/notifications/stats": "Notification stats",
        "GET /api/notifications/:id": "Notification detail",
        "POST /api/notifications": "Create notification",
        "POST /api/notifications/:id/send": "Send notification",
        "PUT /api/notifications/:id": "Update notification",
        "DELETE /api/notifications/:id": "Delete notification",
      },
      analytics: {
        "GET /api/analytics/dashboard": "Full dashboard data",
        "GET /api/analytics/revenue": "Revenue analytics",
        "GET /api/analytics/rides": "Ride analytics",
        "GET /api/analytics/users": "User growth data",
        "GET /api/analytics/top-routes": "Top routes",
        "GET /api/analytics/peak-hours": "Peak hours heatmap",
        "GET /api/analytics/city-breakdown": "City-wise breakdown",
      },
      support: {
        "GET /api/support": "List support tickets",
        "GET /api/support/stats": "Support stats",
        "GET /api/support/:id": "Ticket detail with responses",
        "POST /api/support": "Create ticket",
        "PUT /api/support/:id/assign": "Assign ticket to admin",
        "PUT /api/support/:id/status": "Update ticket status",
        "POST /api/support/:id/respond": "Add response to ticket",
      },
      tracking: {
        "POST /api/tracking/driver-location":
          "Driver sends location update (no auth)",
        "GET /api/tracking/driver/:driverId": "Get driver live location",
        "GET /api/tracking/drivers/online": "Get all online driver locations",
        "GET /api/tracking/drivers/nearby?lat=&lng=&radiusKm=":
          "Find nearby drivers",
        "POST /api/tracking/ride/:rideId/start": "Start ride tracking",
        "POST /api/tracking/ride/:rideId/stop": "Stop ride tracking",
        "GET /api/tracking/ride/:rideId": "Get ride tracking state",
        "GET /api/tracking/geocode?address=": "Geocode address to lat/lng",
        "GET /api/tracking/reverse-geocode?lat=&lng=":
          "Reverse geocode to address",
        "GET /api/tracking/places?input=": "Google Places autocomplete",
        "GET /api/tracking/route?originLat=&originLng=&destLat=&destLng=":
          "Get route/directions",
        "POST /api/tracking/simulate": "Simulate driver movement (testing)",
      },
      websocket: {
        Connection: "ws://localhost:5000 with auth token",
        "Events: driver:location_update": "Real-time driver location broadcast",
        "Events: ride:update": "Ride status/location updates",
        "Events: ride:emergency_alert": "Emergency alerts",
        "Emit: ride:subscribe": "Subscribe to a ride updates",
        "Emit: drivers:locations": "Get all online driver locations",
        "Emit: drivers:nearby": "Find nearby drivers",
      },
    },
  });
});

// ─── 404 Handler ─────────────────────────────────────────────────
app.use((req, res) => {
  res
    .status(404)
    .json({
      success: false,
      message: `Route ${req.method} ${req.originalUrl} not found`,
    });
});

// ─── Error Handler ───────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ────────────────────────────────────────────────
const DB_RETRY_ATTEMPTS = 5;
const DB_RETRY_DELAY_MS = 5000;

const start = async () => {
  for (let attempt = 1; attempt <= DB_RETRY_ATTEMPTS; attempt++) {
    try {
      await prisma.$connect();
      console.log("Database connected");
      break;
    } catch (error) {
      console.error(
        `Database connection attempt ${attempt}/${DB_RETRY_ATTEMPTS} failed: ${error.message}`,
      );
      if (attempt === DB_RETRY_ATTEMPTS) {
        console.error("All database connection attempts exhausted. Exiting.");
        process.exit(1);
      }
      console.log(`Retrying in ${DB_RETRY_DELAY_MS / 1000}s...`);
      await new Promise((r) => setTimeout(r, DB_RETRY_DELAY_MS));
    }
  }

  // NOTE: Never run `prisma db push` here. The database (torkk_db) is shared
  // with the customer-app Go backend, and `prisma db push` DROPS tables that
  // are not present in the (admin-only) Prisma schema — destroying real app
  // data. Admin tables are created idempotently by `npm run db:setup`
  // (see db/createDb.js + db/admin_tables.sql).

  try {
    await ensureDbTables();
    await bootstrap();
    await seedFare();
    await initSettings();
    initFirebase();
    initCloudinary();
    initEmailService();
    startNotificationScheduler();
    startAutoRechargeScheduler();

    await redis.connectRedis();
    await initQueueService();
    startWorkers(prisma);
    startDbListener();

    server.listen(PORT, () => {
      console.log(`Torkk Admin API running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
      console.log(`API Docs: http://localhost:${PORT}/api`);
      console.log(`WebSocket: ws://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

start();

process.on("SIGTERM", async () => {
  stopNotificationScheduler();
  stopAutoRechargeScheduler();
  await redis.disconnect();
  await prisma.$disconnect();
  process.exit(0);
});

module.exports = app;
