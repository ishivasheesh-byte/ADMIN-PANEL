const axios = require('axios');
const crypto = require('crypto');

class GoBackendError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR', details = null, requestId = null) {
    super(message);
    this.name = 'GoBackendError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.isGoBackendError = true;
  }
}

/**
 * Creates an Axios client configured for service-to-service communication
 * between Node.js Admin Backend and Go Core Backend.
 */
function createGoBackendClient(customConfig = {}) {
  const baseURL = (
    customConfig.baseURL ||
    process.env.GO_BACKEND_URL ||
    'http://localhost:8080'
  ).replace(/\/+$/, '');

  const serviceToken =
    customConfig.serviceToken ||
    process.env.GO_SERVICE_TOKEN ||
    'dev-torkk-go-service-token-secret';

  const timeout = customConfig.timeout || 10000;

  const instance = axios.create({
    baseURL,
    timeout,
    headers: {
      'Content-Type': 'application/json',
      'X-Service-Name': 'admin-backend',
    },
  });

  // Request interceptor: attach bearer token and correlation headers
  instance.interceptors.request.use((config) => {
    // Service Bearer Auth
    if (!config.headers.Authorization && serviceToken) {
      config.headers.Authorization = `Bearer ${serviceToken}`;
    }

    // Request ID correlation
    if (!config.headers['X-Request-ID']) {
      config.headers['X-Request-ID'] = `torkk-req-${crypto.randomUUID()}`;
    }

    // Admin context propagation if passed in custom options
    if (config.adminContext) {
      if (config.adminContext.id) {
        config.headers['X-Admin-ID'] = String(config.adminContext.id);
      }
      if (config.adminContext.role) {
        config.headers['X-Admin-Role'] = String(config.adminContext.role);
      }
      if (config.adminContext.email) {
        config.headers['X-Admin-Email'] = String(config.adminContext.email);
      }
    }

    return config;
  });

  // Response interceptor: normalize responses and error structures
  instance.interceptors.response.use(
    (response) => {
      // Go returns standard envelope { success: true, data: ..., message: ..., requestId: ... }
      return response.data;
    },
    (error) => {
      if (error.response) {
        // Upstream Go server responded with HTTP status >= 400
        const status = error.response.status;
        const data = error.response.data || {};
        const code = data.code || `HTTP_${status}`;
        const message = data.message || error.message || 'Go core backend request failed';
        const requestId = data.requestId || error.config?.headers?.['X-Request-ID'];

        return Promise.reject(new GoBackendError(message, status, code, data, requestId));
      }

      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        return Promise.reject(
          new GoBackendError(
            `Go core backend request timed out after ${timeout}ms`,
            504,
            'UPSTREAM_SERVICE_TIMEOUT',
            null,
            error.config?.headers?.['X-Request-ID']
          )
        );
      }

      // Network unreachable / ECONNREFUSED
      return Promise.reject(
        new GoBackendError(
          `Go core backend unreachable at ${baseURL}: ${error.message}`,
          503,
          'UPSTREAM_UNAVAILABLE',
          null,
          error.config?.headers?.['X-Request-ID']
        )
      );
    }
  );

  return {
    instance,
    baseURL,

    async get(path, options = {}) {
      return instance.get(path, options);
    },

    async post(path, body = {}, options = {}) {
      return instance.post(path, body, options);
    },

    async put(path, body = {}, options = {}) {
      return instance.put(path, body, options);
    },

    async delete(path, options = {}) {
      return instance.delete(path, options);
    },

    async healthCheck(options = {}) {
      return instance.get('/internal/v1/admin/health', options);
    },

    // Phase 2: Driver Lifecycle methods
    async suspendDriver(driverId, { reason, suspendedBy, notifyDriver = true } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/drivers/${driverId}/suspend`,
        { reason, suspendedBy, notifyDriver },
        options
      );
    },

    async activateDriver(driverId, { reason, activatedBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/drivers/${driverId}/activate`,
        { reason, activatedBy },
        options
      );
    },

    async forceOfflineDriver(driverId, { reason, forcedBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/drivers/${driverId}/force-offline`,
        { reason, forcedBy },
        options
      );
    },

    // Phase 3: Driver Soft-Delete & Updates
    async deleteDriver(driverId, options = {}) {
      return instance.delete(
        `/internal/v1/admin/drivers/${driverId}`,
        options
      );
    },

    async updateDriver(driverId, { name, email, phone, city } = {}, options = {}) {
      return instance.put(
        `/internal/v1/admin/drivers/${driverId}`,
        { name, email, phone, city },
        options
      );
    },

    // Phase 3: Ride Lifecycle methods
    async cancelRide(rideId, { reason, cancelledBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/rides/${rideId}/cancel`,
        { reason, cancelledBy },
        options
      );
    },

    async assignRide(rideId, { driverId } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/rides/${rideId}/assign`,
        { driverId },
        options
      );
    },

    async reassignRide(rideId, { driverId } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/rides/${rideId}/reassign`,
        { driverId },
        options
      );
    },

    async startRide(rideId, options = {}) {
      return instance.post(
        `/internal/v1/admin/rides/${rideId}/start`,
        {},
        options
      );
    },

    async completeRide(rideId, { fareFinal } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/rides/${rideId}/complete`,
        { fareFinal },
        options
      );
    },

    // Customer Management
    async suspendCustomer(customerId, { reason, actionBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/customers/${customerId}/suspend`,
        { reason, actionBy },
        options
      );
    },

    async activateCustomer(customerId, { reason, actionBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/customers/${customerId}/activate`,
        { reason, actionBy },
        options
      );
    },

    async blockCustomer(customerId, options = {}) {
      return instance.post(
        `/internal/v1/admin/customers/${customerId}/block`,
        {},
        options
      );
    },

    async updateCustomer(customerId, payload = {}, options = {}) {
      return instance.put(
        `/internal/v1/admin/customers/${customerId}`,
        payload,
        options
      );
    },

    async deleteCustomer(customerId, options = {}) {
      return instance.delete(
        `/internal/v1/admin/customers/${customerId}`,
        options
      );
    },

    // Driver KYC Verification
    async approveDriverKyc(driverId, { docId, all = false, approvedBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/drivers/${driverId}/kyc/approve`,
        { docId, all, approvedBy },
        options
      );
    },

    async rejectDriverKyc(driverId, { docId, all = false, reason, rejectedBy } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/drivers/${driverId}/kyc/reject`,
        { docId, all, reason, rejectedBy },
        options
      );
    },

    // Wallet & Financial Ledger
    async creditCustomerWallet(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/wallet/customer/credit',
        payload,
        options
      );
    },

    async debitCustomerWallet(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/wallet/customer/debit',
        payload,
        options
      );
    },

    async creditDriverWallet(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/wallet/driver/credit',
        payload,
        options
      );
    },

    async debitDriverWallet(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/wallet/driver/debit',
        payload,
        options
      );
    },

    async refundWallet(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/wallet/refund',
        payload,
        options
      );
    },

    // Pricing & Fare Rules
    async getPricing(params = {}, options = {}) {
      return instance.get('/internal/v1/admin/pricing', { ...options, params });
    },

    async updatePricing(payload = {}, options = {}) {
      return instance.put('/internal/v1/admin/pricing', payload, options);
    },

    // Subscriptions
    async assignSubscription(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/subscriptions/assign',
        payload,
        options
      );
    },

    async cancelSubscription(payload = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/subscriptions/cancel',
        payload,
        options
      );
    },

    // Parcels
    async cancelParcel(parcelId, { reason, actorId } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/parcels/${parcelId}/cancel`,
        { reason, actorId },
        options
      );
    },

    async updateParcelCategory(categoryId, payload = {}, options = {}) {
      return instance.put(
        `/internal/v1/admin/parcel-categories/${categoryId}`,
        payload,
        options
      );
    },

    async updateParcelPricing(ruleId, payload = {}, options = {}) {
      return instance.put(
        `/internal/v1/admin/parcel-pricing/${ruleId}`,
        payload,
        options
      );
    },

    // Dashboard KPIs
    async getDashboardStats(options = {}) {
      return instance.get('/internal/v1/admin/dashboard', options);
    },

    // SOS Event Status & Trigger
    async triggerSos({ rideId, customerPhone, lat, lng, reason } = {}, options = {}) {
      return instance.post(
        '/internal/v1/admin/sos/trigger',
        { rideId, customerPhone, lat, lng, reason },
        options
      );
    },

    async updateSosStatus(sosId, { status, reason, notes, adminId } = {}, options = {}) {
      return instance.post(
        `/internal/v1/admin/sos/${sosId}/status`,
        {
          status,
          reason: reason || '',
          notes: notes || '',
          adminId: adminId != null ? String(adminId) : '',
        },
        options
      );
    },

    // Proxy calls to the existing Go AI chat handoff endpoints.
    async getChatConversations(options = {}) {
      return instance.get('/admin/chat/conversations', options);
    },

    async getChatHistory(conversationId, options = {}) {
      return instance.get(`/admin/chat/${encodeURIComponent(conversationId)}/history`, options);
    },

    async assignChatConversation(conversationId, options = {}) {
      return instance.post(`/admin/chat/${encodeURIComponent(conversationId)}/assign`, {}, options);
    },

    async sendChatMessage(conversationId, message, options = {}) {
      return instance.post(
        `/admin/chat/${encodeURIComponent(conversationId)}/message`,
        { message },
        options
      );
    },

    async closeChatConversation(conversationId, options = {}) {
      return instance.post(`/admin/chat/${encodeURIComponent(conversationId)}/close`, {}, options);
    },

    async creditCoins(payload = {}, options = {}) {
      return instance.post('/internal/v1/admin/coins/credit', payload, options);
    },

    async adjustCoins(payload = {}, options = {}) {
      return instance.post('/internal/v1/admin/coins/adjustments', payload, options);
    },

    async getCoinAccounts(params = {}, options = {}) {
      return instance.get('/internal/v1/admin/coins/accounts', { ...options, params });
    },

    async getCoinAccount(accountId, options = {}) {
      return instance.get(`/internal/v1/admin/coins/accounts/${encodeURIComponent(accountId)}`, options);
    },

    async getCoinAccountLedger(accountId, params = {}, options = {}) {
      return instance.get(`/internal/v1/admin/coins/accounts/${encodeURIComponent(accountId)}/ledger`, { ...options, params });
    },

    async getCoinLedger(params = {}, options = {}) {
      return instance.get('/internal/v1/admin/coins/ledger', { ...options, params });
    },

    async getCoinAdjustments(params = {}, options = {}) {
      return instance.get('/internal/v1/admin/coins/adjustments/history', { ...options, params });
    },

    async getCoinDashboard(options = {}) {
      return instance.get('/internal/v1/admin/coins/dashboard', options);
    },
  };
}


// Default singleton client instance using environment configuration
const goBackendClient = createGoBackendClient();

// Attach named properties to singleton so both import styles work:
// 1) const goBackendClient = require('./client')
// 2) const { goBackendClient } = require('./client')
goBackendClient.goBackendClient = goBackendClient;
goBackendClient.createGoBackendClient = createGoBackendClient;
goBackendClient.GoBackendError = GoBackendError;

module.exports = goBackendClient;
