/**
 * AI Interpretation Layer
 *
 * Converts raw factual anomaly signals into:
 * - Summary
 * - Objective Explanation
 * - Actionable Recommendations for human operations staff
 * - Confidence Score
 *
 * STRICT GUARDRAILS:
 * - AI must NEVER independently suspend, deactivate, penalize, or accuse drivers.
 * - AI must NEVER cancel rides automatically.
 * - GPS data and authoritative database state remain the source of truth.
 * - Operates with full deterministic templates if no external LLM API is available.
 */

const { ALERT_TYPES } = require('./constants');

/**
 * Deterministic explanation generator
 */
function interpretDeterministically(signal, rideContext = {}) {
  const { type, severity, evidence = {} } = signal;

  switch (type) {
    case ALERT_TYPES.ROUTE_DEVIATION: {
      const dist = evidence.distanceFromRouteMeters || 350;
      const count = evidence.consecutiveCount || 3;
      return {
        summary: `Vehicle is ${dist}m away from the planned route.`,
        explanation: `GPS coordinates indicate the vehicle has diverged ${dist}m from the planned polyline across ${count} consecutive location pings.`,
        recommendedAction: 'Contact driver via dispatch to verify whether a road detour, roadblock, or traffic navigation is in effect.',
        confidence: signal.confidence || 0.91,
      };
    }

    case ALERT_TYPES.LONG_STOP: {
      const mins = evidence.stoppedDurationMinutes || 5;
      const speed = evidence.speed || 0;
      return {
        summary: `Vehicle has remained stationary for ${mins} minutes.`,
        explanation: `Telemetry speed remained at or below ${speed} km/h for ${mins} minutes while the ride was marked in-progress and destination has not been reached.`,
        recommendedAction: 'Call driver to confirm passenger safety and verify if the vehicle is stalled, in a traffic bottleneck, or awaiting passenger return.',
        confidence: signal.confidence || 0.92,
      };
    }

    case ALERT_TYPES.ETA_DELAY: {
      const mins = evidence.delayMinutes || 15;
      const pct = evidence.delayPercentage || 30;
      return {
        summary: `Trip ETA delayed by ${mins} minutes (+${pct}% of planned trip time).`,
        explanation: `Estimated time of arrival has exceeded original schedule by ${mins} minutes due to route conditions or delays.`,
        recommendedAction: 'Monitor trip progress on the live map and consider notifying the customer of extended travel time.',
        confidence: signal.confidence || 0.88,
      };
    }

    case ALERT_TYPES.DESTINATION_DEVIATION: {
      const incKm = evidence.netIncreaseMeters ? (evidence.netIncreaseMeters / 1000).toFixed(2) : '0.6';
      const curKm = evidence.currentDistanceKm || 'unknown';
      return {
        summary: `Vehicle moving away from destination (+${incKm} km).`,
        explanation: `Consecutive GPS telemetry shows the distance to dropoff has increased by ${incKm} km rather than decreasing towards destination (${curKm} km remaining).`,
        recommendedAction: 'Review live telemetry route immediately and initiate an operator check-in call with the driver and rider.',
        confidence: signal.confidence || 0.89,
      };
    }

    case ALERT_TYPES.GPS_ISSUE: {
      if (evidence.issueSubtype === 'stale_gps') {
        const secs = evidence.ageSeconds || 60;
        return {
          summary: `GPS telemetry silent for ${secs} seconds.`,
          explanation: `Driver app has not transmitted valid GPS pings for ${secs} seconds. Could indicate app crash, battery death, or subterranean/tunnel signal loss.`,
          recommendedAction: 'Trigger telemetry refresh request or place phone call to driver to ensure driver app remains active.',
          confidence: 0.95,
        };
      }
      if (evidence.issueSubtype === 'coordinate_jump') {
        const jumpM = evidence.distanceMeters || 1000;
        const spd = evidence.impliedSpeedKmh || 180;
        return {
          summary: `Abnormal coordinate shift of ${jumpM}m.`,
          explanation: `GPS coordinates jumped ${jumpM}m with an implied velocity of ${spd} km/h, which is physically implausible for urban transit. Likely GPS drift or cell tower triangulation handoff.`,
          recommendedAction: 'Wait for next high-accuracy GPS fix before dispatching intervention; review device accuracy metrics.',
          confidence: 0.92,
        };
      }
      return {
        summary: 'Degraded GPS telemetry quality.',
        explanation: `GPS accuracy radius expanded to ${evidence.accuracyMeters || 100}m.`,
        recommendedAction: 'Continue monitoring location until precision returns to standard urban tolerance (< 25m).',
        confidence: 0.85,
      };
    }

    case ALERT_TYPES.SPEED_ANOMALY: {
      const spd = evidence.recordedSpeedKmh || 85;
      const limit = evidence.thresholdKmh || 80;
      return {
        summary: `Speed threshold exceeded: ${spd} km/h.`,
        explanation: `Telemetry recorded vehicle velocity at ${spd} km/h, exceeding the configured operational safety threshold of ${limit} km/h.`,
        recommendedAction: 'Log observation for fleet review. If sustained, send in-app advisory to driver regarding speed adherence.',
        confidence: 0.94,
      };
    }

    case ALERT_TYPES.SOS: {
      return {
        summary: 'CRITICAL: Passenger or driver triggered emergency SOS alert.',
        explanation: evidence.reason || 'Emergency button activated. Incident response workflow initiated.',
        recommendedAction: 'PRIORITY 1: Open SOS console immediately, verify vehicle location, attempt contact with rider and emergency contacts, and escalate to field response team / local authorities.',
        confidence: 1.0,
      };
    }

    default:
      return {
        summary: signal.title || 'Operational safety signal detected.',
        explanation: signal.description || 'System detected operational deviation.',
        recommendedAction: 'Review ride details and monitor ongoing telemetry.',
        confidence: signal.confidence || 0.80,
      };
  }
}

/**
 * Main interpretation function
 */
async function interpretSignal(signal, rideContext = {}) {
  // Always produce deterministic baseline interpretation
  const baseline = interpretDeterministically(signal, rideContext);

  // Future / optional enhancement: If GEMINI_API_KEY is configured in environment,
  // we could optionally query Gemini for rich context, but the deterministic engine
  // provides 100% reliable, zero-latency explanations with guaranteed guardrails.
  return {
    ...signal,
    summary: baseline.summary,
    explanation: baseline.explanation,
    recommendedAction: baseline.recommendedAction,
    confidence: baseline.confidence,
  };
}

module.exports = {
  interpretSignal,
  interpretDeterministically,
};
