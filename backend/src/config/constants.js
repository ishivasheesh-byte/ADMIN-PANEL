module.exports = {
  ROLES: {
    SUPER_ADMIN: 'super_admin',
    OPERATIONS_MANAGER: 'operations_manager',
    SUPPORT_EXECUTIVE: 'support_executive',
    KYC_VERIFIER: 'kyc_verifier',
    FINANCE: 'finance',
    ANALYTICS_VIEWER: 'analytics_viewer',
  },

  PERMISSIONS: {
    // Auth
    AUTH_LOGIN: 'auth.login',

    // Customers
    CUSTOMERS_READ: 'customers.read',
    CUSTOMERS_UPDATE: 'customers.update',
    CUSTOMERS_DELETE: 'customers.delete',
    CUSTOMERS_SUSPEND: 'customers.suspend',

    // Drivers
    DRIVERS_READ: 'drivers.read',
    DRIVERS_CREATE: 'drivers.create',
    DRIVERS_UPDATE: 'drivers.update',
    DRIVERS_DELETE: 'drivers.delete',
    DRIVERS_SUSPEND: 'drivers.suspend',

    // KYC / Verification
    KYC_READ: 'kyc.read',
    KYC_VERIFY: 'kyc.verify',
    KYC_REJECT: 'kyc.reject',

    // Rides
    RIDES_READ: 'rides.read',
    RIDES_CREATE: 'rides.create',
    RIDES_UPDATE: 'rides.update',
    RIDES_CANCEL: 'rides.cancel',

    // Payments
    PAYMENTS_READ: 'payments.read',
    PAYMENTS_REFUND: 'payments.refund',

    // Wallet
    WALLET_READ: 'wallet.read',
    WALLET_TOPUP: 'wallet.topup',
    WALLET_WITHDRAW: 'wallet.withdraw',

    // Coins administration
    COINS_READ: 'coins.read',
    COINS_LEVELS: 'coins.levels',
    COINS_RULES: 'coins.rules',
    COINS_REWARDS: 'coins.rewards',
    COINS_REDEMPTIONS: 'coins.redemptions',
    COINS_ADJUST: 'coins.adjust',
    COINS_FRAUD: 'coins.fraud',

    // Parcels
    PARCELS_READ: 'parcels.read',
    PARCELS_CREATE: 'parcels.create',
    PARCELS_UPDATE: 'parcels.update',
    PARCELS_CANCEL: 'parcels.cancel',
    PARCELS_PRICING: 'parcels.pricing',
    PARCELS_CATEGORIES: 'parcels.categories',
    PARCELS_DISPUTES: 'parcels.disputes',
    PARCELS_REPORTS: 'parcels.reports',

    // Coupons
    COUPONS_READ: 'coupons.read',
    COUPONS_CREATE: 'coupons.create',
    COUPONS_UPDATE: 'coupons.update',
    COUPONS_DELETE: 'coupons.delete',

    // Notifications
    NOTIFICATIONS_READ: 'notifications.read',
    NOTIFICATIONS_CREATE: 'notifications.create',
    NOTIFICATIONS_UPDATE: 'notifications.update',
    NOTIFICATIONS_TOKENS: 'notifications.tokens',
    NOTIFICATIONS_SEND: 'notifications.send',

    // Analytics
    ANALYTICS_READ: 'analytics.read',

    // Support
    SUPPORT_READ: 'support.read',
    SUPPORT_CREATE: 'support.create',
    SUPPORT_UPDATE: 'support.update',
    SUPPORT_REPLY: 'support.reply',
    SUPPORT_CLOSE: 'support.close',
    SUPPORT_CLAIM: 'support.claim',
    SUPPORT_ASSIGN: 'support.assign',
    SUPPORT_MANAGE_FLOWS: 'support.manage_flows',

    // Tracking
    TRACKING_READ: 'tracking.read',
    TRACKING_SIMULATE: 'tracking.simulate',

    // Admins (user management)
    ADMINS_READ: 'admins.read',
    ADMINS_CREATE: 'admins.create',
    ADMINS_UPDATE: 'admins.update',
    ADMINS_DELETE: 'admins.delete',

    // Roles & Permissions
    ROLES_READ: 'roles.read',
    ROLES_MANAGE: 'roles.manage',

    // Activity Logs
    LOGS_READ: 'logs.read',

    // Fare Management
    FARE_READ: 'fare.read',
    FARE_UPDATE: 'fare.update',

    // Settings
    SETTINGS_READ: 'settings.read',
    SETTINGS_UPDATE: 'settings.update',

    // Service Areas
    SERVICE_AREAS_READ: 'service_areas.read',
    SERVICE_AREAS_MANAGE: 'service_areas.manage',

    // Subscriptions
    SUBSCRIPTIONS_READ: 'subscriptions.read',
    SUBSCRIPTIONS_CREATE: 'subscriptions.create',
    SUBSCRIPTIONS_UPDATE: 'subscriptions.update',

    // SOS / Emergency
    SOS_TRIGGER: 'sos.trigger',
    SOS_MANAGE: 'sos.manage',
  },

  DEFAULT_ROLES: {
    super_admin: {
      description: 'Full access to everything. Can manage admins and system settings.',
      isSystem: true,
      permissions: '*',
    },
    operations_manager: {
      description: 'Day-to-day operations. Manages rides, drivers, customers, and support.',
      isSystem: true,
      permissions: [
        'customers.read', 'customers.update', 'customers.suspend',
        'drivers.read', 'drivers.create', 'drivers.update', 'drivers.suspend',
        'rides.read', 'rides.create', 'rides.update', 'rides.cancel',
        'kyc.read',
        'tracking.read',
        'support.read', 'support.create', 'support.update', 'support.reply',
        'support.close', 'support.assign', 'support.manage_flows',
        'payments.read',
        'notifications.read', 'notifications.create', 'notifications.send', 'notifications.tokens',
        'analytics.read',
        'coins.read',
        'coins.levels',
        'coins.rules',
        'coins.rewards',
        'coins.redemptions',
        'coins.adjust',
        'coins.fraud',
        'coupons.read',
        'fare.read', 'fare.update',
        'service_areas.read', 'service_areas.manage',
        'sos.manage',
        'subscriptions.read', 'subscriptions.create', 'subscriptions.update',
        'parcels.read', 'parcels.create', 'parcels.update', 'parcels.cancel',
        'parcels.pricing', 'parcels.categories', 'parcels.disputes', 'parcels.reports',
      ],
    },
    support_executive: {
      description: 'Handles assigned customer support tickets and claims unassigned tickets.',
      isSystem: true,
      permissions: [
        'support.read', 'support.create', 'support.update', 'support.reply',
        'support.close', 'support.claim',
      ],
    },
    kyc_verifier: {
      description: 'Onboarding team. Reviews and verifies driver documents.',
      isSystem: true,
      permissions: [
        'drivers.read',
        'kyc.read', 'kyc.verify', 'kyc.reject',
      ],
    },
    finance: {
      description: 'Manages payments, refunds, wallet, and coupons.',
      isSystem: true,
      permissions: [
        'payments.read', 'payments.refund',
        'wallet.read', 'wallet.topup', 'wallet.withdraw',
        'coupons.read', 'coupons.create', 'coupons.update',
        'analytics.read',
        'coins.read',
        'rides.read',
      ],
    },
    analytics_viewer: {
      description: 'Read-only access to analytics and dashboards.',
      isSystem: true,
      permissions: [
        'analytics.read',
        'coins.read',
        'fare.read',
      ],
    },
    safety_team: {
      description: 'Focused access to SOS events, live tracking, and emergency actions.',
      isSystem: true,
      permissions: [
        'rides.read',
        'tracking.read',
        'drivers.read', 'drivers.update',
        'customers.read',
        'sos.manage',
        'notifications.read',
        'support.read', 'support.create', 'support.update', 'support.reply',
        'support.close', 'support.assign',
      ],
    },
  },

  CUSTOMER_STATUS: { ACTIVE: 'active', SUSPENDED: 'suspended', INACTIVE: 'inactive' },
  DRIVER_STATUS: { ONLINE: 'online', OFFLINE: 'offline', SUSPENDED: 'suspended' },

  RIDE_STATUS: {
    REQUESTED: 'requested',
    SEARCHING: 'searching',
    DRIVER_ASSIGNED: 'driver_assigned',
    IN_PROGRESS: 'in_progress',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
  },

  DOCUMENT_STATUS: { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected', RE_UPLOAD: 're_upload' },
  DOCUMENT_TYPES: {
    LICENSE: 'license',
    AADHAAR: 'aadhaar',
    RC_BOOK: 'rc_book',
    PAN_CARD: 'pan_card',
    VEHICLE_INSURANCE: 'vehicle_insurance',
    VEHICLE_PHOTOS: 'vehicle_photos',
  },

  PAYMENT_TYPE: { RIDE: 'ride_payment', TOPUP: 'wallet_topup', WITHDRAWAL: 'withdrawal', REFUND: 'refund', PAYOUT: 'driver_payout' },
  PAYMENT_STATUS: { COMPLETED: 'completed', PENDING: 'pending', FAILED: 'failed', REFUNDED: 'refunded' },

  WALLET_TX_TYPE: { TOPUP: 'topup', WITHDRAWAL: 'withdrawal', PAYMENT: 'payment', REFUND: 'refund', BONUS: 'bonus' },

  COUPON_STATUS: { ACTIVE: 'active', EXPIRED: 'expired', DISABLED: 'disabled' },
  COUPON_DISCOUNT_TYPE: { PERCENTAGE: 'percentage', FIXED: 'fixed' },

  NOTIFICATION_STATUS: { DRAFT: 'draft', SCHEDULED: 'scheduled', SENT: 'sent', FAILED: 'failed' },
  NOTIFICATION_CHANNEL: { PUSH: 'push', SMS: 'sms', EMAIL: 'email', IN_APP: 'in_app' },

  TICKET_STATUS: { OPEN: 'open', IN_PROGRESS: 'in_progress', RESOLVED: 'resolved', CLOSED: 'closed' },
  TICKET_PRIORITY: { HIGH: 'high', MEDIUM: 'medium', LOW: 'low' },
  TICKET_CATEGORY: { APP_CRASH: 'app_crash', PAYMENT: 'payment_issue', RIDE: 'ride_issue', SAFETY: 'safety', ACCOUNT: 'account', OTHER: 'other' },

  SUPPORT_CUSTOMER_TYPE: { CUSTOMER: 'customer', DRIVER: 'driver' },

  CITIES: ['Mumbai', 'Bengaluru', 'Delhi', 'Hyderabad', 'Pune', 'Chennai', 'Kochi', 'Kolkata', 'Jaipur', 'Lucknow'],

  PAGINATION: { DEFAULT_PAGE: 1, DEFAULT_LIMIT: 20, MAX_LIMIT: 100 },

  PLATFORM_FEE_PERCENT: 20,

  DEFAULT_OPERATIONAL_REGION: {
    city: 'Delhi NCR',
    address: 'Connaught Place, New Delhi, Delhi NCR, India',
    latitude: 28.6139,
    longitude: 77.2090,
    radiusKm: 65,
  },
};
