const { query, q1 } = require('../../config/pg');
const { broadcastRideAlertCreated, broadcastAiAnomalyAlert, broadcastToAdmins } = require('../../config/socket');
const { ALERT_COOLDOWN_MS } = require('./constants');
const { evaluateRouteDeviation } = require('./detectors/routeDeviationDetector');
const { evaluateStop } = require('./detectors/stopDetector');
const { evaluateEtaDelay } = require('./detectors/etaDelayDetector');
const { evaluateDestinationDeviation } = require('./detectors/destinationDeviationDetector');
const { evaluateGpsHealth } = require('./detectors/gpsHealthDetector');
const { evaluateSpeedAnomaly } = require('./detectors/speedAnomalyDetector');
const { interpretSignal } = require('./aiInterpretationService');
const { computeRideHealth } = require('./rideHealthEngine');

// In-memory cooldown cache: `${rideId}:${alertType}` -> timestamp
const alertCooldowns = new Map();

/**
 * Checks if an alert of the same type was recently emitted for this ride
 */
function isCooldownActive(rideId, alertType) {
  const key = `${rideId}:${alertType}`;
  const lastTime = alertCooldowns.get(key);
  if (lastTime && Date.now() - lastTime < ALERT_COOLDOWN_MS) {
    return true;
  }
  return false;
}

function setCooldown(rideId, alertType) {
  const key = `${rideId}:${alertType}`;
  alertCooldowns.set(key, Date.now());
}

/**
 * Persists an anomaly alert to ai_safety_alerts and updates ride risk_score / anomaly_flags
 */
async function recordAndEmitAlert(rideId, driverId, interpreted) {
  try {
    const res = await query(`
      INSERT INTO ai_safety_alerts (
        ride_id, driver_id, type, severity, status, title, description,
        explanation, recommended_action, evidence, confidence, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8, $9, $10, NOW(), NOW())
      RETURNING *
    `, [
      rideId ? Number(rideId) : null,
      driverId ? Number(driverId) : null,
      interpreted.type,
      interpreted.severity,
      interpreted.title,
      interpreted.description,
      interpreted.explanation || null,
      interpreted.recommendedAction || null,
      JSON.stringify(interpreted.evidence || {}),
      interpreted.confidence || 0.90,
    ]);

    const alert = res.rows[0];

    // Update ride risk_score and anomaly_flags in rides table
    if (rideId) {
      await query(`
        UPDATE rides
        SET 
          risk_score = LEAST(100, COALESCE(risk_score, 0) + $1),
          anomaly_flags = COALESCE(anomaly_flags, '[]'::jsonb) || jsonb_build_array($2::text),
          updated_at = NOW()
        WHERE id = $3
      `, [
        alert.severity === 'critical' ? 40 : alert.severity === 'high' ? 25 : 10,
        alert.type,
        Number(rideId),
      ]);
    }

    // Emit realtime alerts
    broadcastRideAlertCreated(alert);
    broadcastAiAnomalyAlert(alert);

    // Also trigger admin notification banner if high or critical
    if (alert.severity === 'high' || alert.severity === 'critical') {
      broadcastToAdmins('notification', {
        type: 'anomaly_alert',
        title: alert.title,
        message: alert.description,
        priority: alert.severity,
        rideId: String(rideId),
        timestamp: Date.now(),
      });
    }

    return alert;
  } catch (err) {
    console.error('[anomalyEngine] Error persisting alert:', err.message);
    return null;
  }
}

/**
 * Process a location update for an active ride through the anomaly detection pipeline
 *
 * @param {Object} params
 * @param {number|string} params.rideId
 * @param {number|string} params.driverId
 * @param {Object} params.location - { lat, lng, speed, heading, accuracy, timestamp }
 */
async function processLocationUpdate({ rideId, driverId, location }) {
  if (!location || location.lat == null || location.lng == null) return [];

  const detectedAlerts = [];

  try {
    // 1. Check GPS Health
    const gpsSignal = evaluateGpsHealth({ driverId, currentPoint: location });
    if (gpsSignal && !isCooldownActive(rideId || driverId, gpsSignal.type)) {
      setCooldown(rideId || driverId, gpsSignal.type);
      const interpreted = await interpretSignal(gpsSignal);
      const created = await recordAndEmitAlert(rideId, driverId, interpreted);
      if (created) detectedAlerts.push(created);
    }

    // 2. Check Speed Anomaly
    const speedSignal = evaluateSpeedAnomaly({ speed: location.speed, location });
    if (speedSignal && !isCooldownActive(rideId || driverId, speedSignal.type)) {
      setCooldown(rideId || driverId, speedSignal.type);
      const interpreted = await interpretSignal(speedSignal);
      const created = await recordAndEmitAlert(rideId, driverId, interpreted);
      if (created) detectedAlerts.push(created);
    }

    // If rideId is present, evaluate ride-specific anomaly detectors
    if (rideId) {
      const ride = await q1(`
        SELECT id, status, pickup_lat AS "originLat", pickup_lng AS "originLng",
          drop_lat AS "destLat", drop_lng AS "destLng", planned_polyline AS "plannedPolyline",
          eta_seconds AS "etaSeconds", started_at AS "startedAt"
        FROM rides WHERE id = $1
      `, [rideId]);

      if (ride && ['in_progress', 'driver_arriving', 'accepted'].includes(ride.status)) {
        const destination = { lat: ride.destLat, lng: ride.destLng };

        // 3. Route Deviation Detector
        if (ride.plannedPolyline) {
          const routeSignal = evaluateRouteDeviation({
            rideId,
            currentPoint: location,
            plannedPolyline: ride.plannedPolyline,
          });
          if (routeSignal && !isCooldownActive(rideId, routeSignal.type)) {
            setCooldown(rideId, routeSignal.type);
            const interpreted = await interpretSignal(routeSignal);
            const created = await recordAndEmitAlert(rideId, driverId, interpreted);
            if (created) detectedAlerts.push(created);
          }
        }

        // 4. Long Stop Detector
        const stopSignal = evaluateStop({
          rideId,
          status: ride.status,
          currentPoint: location,
          destination,
        });
        if (stopSignal && !isCooldownActive(rideId, stopSignal.type)) {
          setCooldown(rideId, stopSignal.type);
          const interpreted = await interpretSignal(stopSignal);
          const created = await recordAndEmitAlert(rideId, driverId, interpreted);
          if (created) detectedAlerts.push(created);
        }

        // 5. Destination Deviation Detector
        const destSignal = evaluateDestinationDeviation({
          rideId,
          status: ride.status,
          currentPoint: location,
          destination,
        });
        if (destSignal && !isCooldownActive(rideId, destSignal.type)) {
          setCooldown(rideId, destSignal.type);
          const interpreted = await interpretSignal(destSignal);
          const created = await recordAndEmitAlert(rideId, driverId, interpreted);
          if (created) detectedAlerts.push(created);
        }
      }
    }
  } catch (err) {
    console.error('[anomalyEngine] Error in processLocationUpdate:', err.message);
  }

  return detectedAlerts;
}

/**
 * Evaluates ETA progress and detects delays
 */
async function processEtaCheck({ rideId, currentEtaSeconds }) {
  if (!rideId || !currentEtaSeconds) return null;

  try {
    const ride = await q1(`SELECT id, eta_seconds AS "etaSeconds", started_at AS "startedAt", driver_id AS "driverId" FROM rides WHERE id = $1`, [rideId]);
    if (!ride) return null;

    const expectedEtaSeconds = ride.etaSeconds || currentEtaSeconds;
    const etaSignal = evaluateEtaDelay({
      rideId,
      expectedEtaSeconds,
      currentEtaSeconds,
      startedAt: ride.startedAt,
    });

    if (etaSignal && !isCooldownActive(rideId, etaSignal.type)) {
      setCooldown(rideId, etaSignal.type);
      const interpreted = await interpretSignal(etaSignal);
      return await recordAndEmitAlert(rideId, ride.driverId, interpreted);
    }
  } catch (err) {
    console.error('[anomalyEngine] Error in processEtaCheck:', err.message);
  }

  return null;
}

module.exports = {
  processLocationUpdate,
  processEtaCheck,
  recordAndEmitAlert,
  isCooldownActive,
};
