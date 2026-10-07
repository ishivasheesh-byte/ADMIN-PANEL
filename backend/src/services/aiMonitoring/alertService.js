const { query, q1 } = require('../../config/pg');
const { AppError } = require('../../middleware/errorHandler');
const { logActivity } = require('../../middleware/auth');
const { broadcastRideAlertUpdated, broadcastToAdmins } = require('../../config/socket');
const { ALERT_STATUSES } = require('./constants');

/**
 * Service managing AI safety alerts query, lifecycle transitions, and audit records
 */
class AlertService {
  /**
   * Retrieves paginated alerts with filters
   */
  async getAlerts({
    page = 1,
    limit = 20,
    status,
    severity,
    type,
    rideId,
    driverId,
    sortBy = 'created_at',
    sortOrder = 'desc',
  }) {
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * Math.min(100, Math.max(1, parseInt(limit, 10)));
    const where = ['1=1'];
    const params = [];

    if (status) {
      params.push(status);
      where.push(`a.status = $${params.length}`);
    }
    if (severity) {
      params.push(severity);
      where.push(`a.severity = $${params.length}`);
    }
    if (type) {
      params.push(type);
      where.push(`a.type = $${params.length}`);
    }
    if (rideId) {
      params.push(Number(rideId));
      where.push(`a.ride_id = $${params.length}`);
    }
    if (driverId) {
      params.push(Number(driverId));
      where.push(`a.driver_id = $${params.length}`);
    }

    const orderCol = ['created_at', 'severity', 'status', 'confidence'].includes(sortBy)
      ? `a.${sortBy}`
      : 'a.created_at';
    const orderDir = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const sql = `
      SELECT 
        a.*,
        CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
        r.status AS "rideStatus",
        r.pickup_address AS "pickupAddress",
        r.drop_address AS "dropAddress",
        d.full_name AS "driverName",
        d.phone AS "driverPhone",
        c.full_name AS "customerName",
        c.phone AS "customerPhone"
      FROM ai_safety_alerts a
      LEFT JOIN rides r ON r.id = a.ride_id
      LEFT JOIN drivers d ON d.id = a.driver_id
      LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderCol} ${orderDir}
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    const countSql = `
      SELECT count(*)::int AS total
      FROM ai_safety_alerts a
      WHERE ${where.join(' AND ')}
    `;

    const [rowsRes, countRes] = await Promise.all([
      query(sql, [...params, limit, offset]),
      query(countSql, params),
    ]);

    const total = countRes.rows[0]?.total || 0;

    return {
      alerts: rowsRes.rows.map((row) => ({
        id: row.id,
        rideId: row.ride_id,
        ride_id: row.ride_id,
        rideNumber: row.rideNumber || (row.ride_id ? `RK-${String(row.ride_id).padStart(4, '0')}` : null),
        ride_number: row.rideNumber || (row.ride_id ? `RK-${String(row.ride_id).padStart(4, '0')}` : null),
        driverId: row.driver_id,
        driver_id: row.driver_id,
        driverName: row.driverName,
        driver_name: row.driverName,
        customerName: row.customerName,
        customer_name: row.customerName,
        driver: row.driver_id ? { id: row.driver_id, name: row.driverName, phone: row.driverPhone } : null,
        customer: row.customerName ? { name: row.customerName, phone: row.customerPhone } : null,
        ride: row.ride_id ? {
          id: row.ride_id,
          rideNumber: row.rideNumber,
          status: row.rideStatus,
          pickupAddress: row.pickupAddress,
          dropAddress: row.dropAddress,
        } : null,
        type: row.type,
        severity: row.severity,
        status: row.status,
        title: row.title,
        description: row.description,
        explanation: row.explanation,
        recommendedAction: row.recommended_action,
        recommended_action: row.recommended_action,
        evidence: row.evidence,
        confidence: Number(row.confidence),
        acknowledgedAt: row.acknowledged_at,
        acknowledged_at: row.acknowledged_at,
        acknowledgedBy: row.acknowledged_by,
        acknowledged_by: row.acknowledged_by,
        assignedTo: row.assigned_to,
        assigned_to: row.assigned_to,
        resolvedAt: row.resolved_at,
        resolved_at: row.resolved_at,
        resolvedBy: row.resolved_by,
        resolved_by: row.resolved_by,
        resolutionNotes: row.resolution_notes,
        resolution_notes: row.resolution_notes,
        escalatedAt: row.escalated_at,
        escalated_at: row.escalated_at,
        escalatedBy: row.escalated_by,
        escalated_by: row.escalated_by,
        escalationReason: row.escalation_reason,
        escalation_reason: row.escalation_reason,
        createdAt: row.created_at,
        created_at: row.created_at,
        updatedAt: row.updated_at,
        updated_at: row.updated_at,
      })),
      pagination: {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Retrieves single alert by ID
   */
  async getAlertById(alertId) {
    const row = await q1(`
      SELECT 
        a.*,
        CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
        r.status AS "rideStatus",
        r.pickup_address AS "pickupAddress",
        r.drop_address AS "dropAddress",
        d.full_name AS "driverName",
        d.phone AS "driverPhone",
        c.full_name AS "customerName",
        c.phone AS "customerPhone"
      FROM ai_safety_alerts a
      LEFT JOIN rides r ON r.id = a.ride_id
      LEFT JOIN drivers d ON d.id = a.driver_id
      LEFT JOIN users c ON c.phone = r.customer_phone
      WHERE a.id = $1
    `, [alertId]);

    if (!row) throw new AppError('Alert not found', 404);

    return {
      id: row.id,
      rideId: row.ride_id,
      rideNumber: row.rideNumber || (row.ride_id ? `RK-${String(row.ride_id).padStart(4, '0')}` : null),
      driverId: row.driver_id,
      driver: row.driver_id ? { id: row.driver_id, name: row.driverName, phone: row.driverPhone } : null,
      customer: row.customerName ? { name: row.customerName, phone: row.customerPhone } : null,
      ride: row.ride_id ? {
        id: row.ride_id,
        rideNumber: row.rideNumber,
        status: row.rideStatus,
        pickupAddress: row.pickupAddress,
        dropAddress: row.dropAddress,
      } : null,
      type: row.type,
      severity: row.severity,
      status: row.status,
      title: row.title,
      description: row.description,
      explanation: row.explanation,
      recommendedAction: row.recommended_action,
      evidence: row.evidence,
      confidence: Number(row.confidence),
      acknowledgedAt: row.acknowledged_at,
      acknowledgedBy: row.acknowledged_by,
      assignedTo: row.assigned_to,
      resolvedAt: row.resolved_at,
      resolvedBy: row.resolved_by,
      resolutionNotes: row.resolution_notes,
      escalatedAt: row.escalated_at,
      escalatedBy: row.escalated_by,
      escalationReason: row.escalation_reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId, admin, req) {
    const existing = await q1(`SELECT * FROM ai_safety_alerts WHERE id = $1`, [alertId]);
    if (!existing) throw new AppError('Alert not found', 404);
    if (existing.status === ALERT_STATUSES.RESOLVED) {
      throw new AppError('Cannot acknowledge an already resolved alert', 400);
    }

    const updated = await q1(`
      UPDATE ai_safety_alerts
      SET status = $1, acknowledged_at = NOW(), acknowledged_by = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `, [ALERT_STATUSES.ACKNOWLEDGED, admin.name || admin.email || admin.id, alertId]);

    await logActivity(admin.id, 'acknowledge_alert', 'ai_safety_alerts', String(alertId), req);
    broadcastRideAlertUpdated(updated);

    return updated;
  }

  /**
   * Assign an alert to an operator
   */
  async assignAlert(alertId, admin, assignedTo, req) {
    const existing = await q1(`SELECT * FROM ai_safety_alerts WHERE id = $1`, [alertId]);
    if (!existing) throw new AppError('Alert not found', 404);
    if (existing.status === ALERT_STATUSES.RESOLVED) {
      throw new AppError('Cannot assign a resolved alert', 400);
    }

    const updated = await q1(`
      UPDATE ai_safety_alerts
      SET status = $1, assigned_to = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `, [ALERT_STATUSES.ASSIGNED, assignedTo || admin.name, alertId]);

    await logActivity(admin.id, 'assign_alert', 'ai_safety_alerts', String(alertId), req);
    broadcastRideAlertUpdated(updated);

    return updated;
  }

  /**
   * Resolve an alert
   */
  async resolveAlert(alertId, admin, resolutionNotes, req) {
    const existing = await q1(`SELECT * FROM ai_safety_alerts WHERE id = $1`, [alertId]);
    if (!existing) throw new AppError('Alert not found', 404);
    if (existing.status === ALERT_STATUSES.RESOLVED) {
      throw new AppError('Alert is already resolved', 400);
    }

    const updated = await q1(`
      UPDATE ai_safety_alerts
      SET status = $1, resolved_at = NOW(), resolved_by = $2, resolution_notes = $3, updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [ALERT_STATUSES.RESOLVED, admin.name || admin.email || admin.id, resolutionNotes || 'Resolved by operator', alertId]);

    // Recompute ride risk score if needed
    if (existing.ride_id) {
      await query(`
        UPDATE rides
        SET risk_score = GREATEST(0, COALESCE(risk_score, 0) - 15)
        WHERE id = $1
      `, [existing.ride_id]);
    }

    await logActivity(admin.id, 'resolve_alert', 'ai_safety_alerts', String(alertId), req);
    broadcastRideAlertUpdated(updated);

    return updated;
  }

  /**
   * Escalate an alert
   */
  async escalateAlert(alertId, admin, escalationReason, req) {
    const existing = await q1(`SELECT * FROM ai_safety_alerts WHERE id = $1`, [alertId]);
    if (!existing) throw new AppError('Alert not found', 404);
    if (existing.status === ALERT_STATUSES.RESOLVED) {
      throw new AppError('Cannot escalate an already resolved alert', 400);
    }

    const updated = await q1(`
      UPDATE ai_safety_alerts
      SET status = $1, severity = 'critical', escalated_at = NOW(), escalated_by = $2, escalation_reason = $3, updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [ALERT_STATUSES.ESCALATED, admin.name || admin.email || admin.id, escalationReason || 'Escalated for immediate senior intervention', alertId]);

    await logActivity(admin.id, 'escalate_alert', 'ai_safety_alerts', String(alertId), req);
    broadcastRideAlertUpdated(updated);

    broadcastToAdmins('notification', {
      type: 'alert_escalation',
      title: 'CRITICAL ALERT ESCALATED',
      message: `Alert #${alertId} escalated by ${admin.name}: ${escalationReason || 'Immediate review requested'}`,
      priority: 'critical',
      timestamp: Date.now(),
    });

    return updated;
  }
}

module.exports = new AlertService();
