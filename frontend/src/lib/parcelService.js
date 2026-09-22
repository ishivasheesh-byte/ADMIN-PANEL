import api from './api';

/**
 * Parcel Service — Centralized API Client for Torkk Parcel Management.
 * All functions interact directly with backend Phase 2 endpoints.
 * State transitions and business logic remain strictly authoritative on the backend.
 */
export const parcelService = {
  /**
   * List parcels with server-side pagination, search, sorting and filtering.
   * @param {Object} params Query parameters
   */
  async listParcels(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        cleanParams[key] = val;
      }
    });
    const res = await api.get('/parcels', { params: cleanParams });
    return res.data;
  },

  /**
   * Aggregated Parcel KPI statistics.
   */
  async getStats() {
    const res = await api.get('/parcels/stats');
    return res.data;
  },

  /**
   * Aggregated Parcel Reporting & Telemetry.
   * @param {Object} params Query parameters (dateRange, categoryId, etc.)
   */
  async getReports(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        cleanParams[key] = val;
      }
    });
    const res = await api.get('/parcels/reports', { params: cleanParams });
    return res.data;
  },

  /**
   * Fetch complete parcel details by ID.
   * Includes status history, driver assignments, proofs, and disputes.
   */
  async getParcel(id) {
    const res = await api.get(`/parcels/${id}`);
    return res.data;
  },

  /**
   * Fetch reference parcel categories.
   */
  async getCategories() {
    const res = await api.get('/parcels/categories');
    return res.data;
  },

  /**
   * Update category attributes (max weight, vehicle types, OTP rules, active status).
   */
  async updateCategory(id, data) {
    const res = await api.put(`/parcels/categories/${id}`, data);
    return res.data;
  },

  /**
   * Fetch regional pricing rules.
   */
  async getPricingRules() {
    const res = await api.get('/parcels/pricing-rules');
    return res.data;
  },

  /**
   * Update regional pricing rule parameters.
   */
  async updatePricingRule(id, data) {
    const res = await api.put(`/parcels/pricing-rules/${id}`, data);
    return res.data;
  },

  /**
   * Fetch prohibited and restricted items.
   */
  async getRestrictions() {
    const res = await api.get('/parcels/restrictions');
    return res.data;
  },

  /**
   * Transition parcel status via the backend state machine.
   */
  async changeStatus(id, { toStatus, remarks, cancellationReason, failureReason }) {
    const res = await api.post(`/parcels/${id}/status`, {
      toStatus,
      remarks,
      cancellationReason,
      failureReason,
    });
    return res.data;
  },

  /**
   * Cancel a parcel order.
   */
  async cancelParcel(id, reason) {
    const res = await api.post(`/parcels/${id}/cancel`, { reason });
    return res.data;
  },

  /**
   * Mark delivery as failed.
   */
  async markFailed(id, reason) {
    const res = await api.post(`/parcels/${id}/fail`, { reason });
    return res.data;
  },

  /**
   * Initiate return for undelivered package.
   */
  async initiateReturn(id, reason) {
    const res = await api.post(`/parcels/${id}/return`, { reason });
    return res.data;
  },

  /**
   * Trigger transactional financial settlement for completed parcel.
   */
  async settleParcel(id) {
    const res = await api.post(`/parcels/${id}/settle`);
    return res.data;
  },

  /**
   * Retry failed settlement.
   */
  async retrySettlement(id) {
    const res = await api.post(`/parcels/${id}/retry-settlement`);
    return res.data;
  },

  /**
   * Fetch eligible drivers for assignment.
   */
  async getEligibleDrivers(id) {
    const res = await api.get(`/parcels/${id}/eligible-drivers`);
    return res.data;
  },

  /**
   * Assign driver to parcel.
   */
  async assignDriver(id, driverId, remarks) {
    const res = await api.post(`/parcels/${id}/assign`, { driverId, remarks });
    return res.data;
  },

  /**
   * Reassign driver to parcel.
   */
  async reassignDriver(id, driverId, reason) {
    const res = await api.post(`/parcels/${id}/reassign`, { driverId, reason });
    return res.data;
  },

  /**
   * Fetch live GPS tracking data for active delivery.
   */
  async getTracking(id) {
    const res = await api.get(`/parcels/${id}/tracking`);
    return res.data;
  },

  /**
   * List disputes with optional filters.
   */
  async listDisputes(params = {}) {
    const res = await api.get('/parcels/disputes', { params });
    return res.data;
  },

  /**
   * Create a dispute on a parcel.
   */
  async createDispute(parcelId, data) {
    const res = await api.post(`/parcels/${parcelId}/disputes`, data);
    return res.data;
  },

  /**
   * Update dispute status / resolution.
   */
  async updateDispute(disputeId, data) {
    const res = await api.put(`/parcels/disputes/${disputeId}`, data);
    return res.data;
  },

  /**
   * Verify Pickup OTP.
   */
  async verifyPickup(id, { otp, latitude, longitude }) {
    const res = await api.post(`/parcels/${id}/verify-pickup`, { otp, latitude, longitude });
    return res.data;
  },

  /**
   * Verify Delivery OTP.
   */
  async verifyDelivery(id, { otp, latitude, longitude }) {
    const res = await api.post(`/parcels/${id}/verify-delivery`, { otp, latitude, longitude });
    return res.data;
  },

  /**
   * Upload proof of delivery file/signature.
   */
  async addProof(id, formData) {
    const res = await api.post(`/parcels/${id}/proofs`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
};

export default parcelService;
