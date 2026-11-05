const { getWeather, geocodeArea } = require('../services/weatherService');
const { query, q1 } = require('../config/pg');
const { dispatchNearbyWeatherNotification, getContextRules, invalidateContextRulesCache } = require('../services/weatherNotificationService');
const prisma = require('../config/database');
const { isFirebaseReady } = require('../services/pushService');

exports.getCurrent = async (req, res, next) => {
  try {
    const data = await getWeather(req.query.latitude, req.query.longitude);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

exports.getStatus = async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM users WHERE COALESCE(is_active, TRUE) = TRUE AND current_location_updated_at >= NOW() - INTERVAL '15 minutes') AS "customersWithFreshLocation",
        (SELECT COUNT(*)::int FROM drivers d JOIN driver_locations l ON l.driver_id = d.id WHERE COALESCE(d.is_active, TRUE) = TRUE AND COALESCE(d.is_online, FALSE) = TRUE AND l.updated_at >= NOW() - INTERVAL '15 minutes') AS "onlineDriversWithFreshLocation",
        (SELECT COUNT(DISTINCT u.id)::int FROM users u WHERE COALESCE(u.is_active, TRUE) = TRUE AND u.current_location_updated_at >= NOW() - INTERVAL '15 minutes' AND (
          EXISTS (SELECT 1 FROM device_tokens dt WHERE dt.user_type = 'customer' AND dt.user_id = u.id::text AND COALESCE(dt.is_active, TRUE) = TRUE) OR
          EXISTS (SELECT 1 FROM fcm_tokens f WHERE f.phone = u.phone AND f.user_type <> 'driver')
        )) AS "customersReadyForPush",
        (SELECT COUNT(DISTINCT d.id)::int FROM drivers d JOIN driver_locations l ON l.driver_id = d.id WHERE COALESCE(d.is_active, TRUE) = TRUE AND COALESCE(d.is_online, FALSE) = TRUE AND l.updated_at >= NOW() - INTERVAL '15 minutes' AND (
          EXISTS (SELECT 1 FROM device_tokens dt WHERE dt.user_type = 'driver' AND dt.user_id = d.id::text AND COALESCE(dt.is_active, TRUE) = TRUE) OR
          EXISTS (SELECT 1 FROM fcm_tokens f WHERE f.phone = d.phone AND f.user_type = 'driver')
        )) AS "driversReadyForPush"
    `);
    const firebaseReady = isFirebaseReady();
    const isProduction = [process.env.NODE_ENV, process.env.APP_ENV, process.env.ENVIRONMENT].some((value) => String(value || '').toLowerCase() === 'production');
    res.json({ success: true, data: { firebaseReady, pushMode: firebaseReady ? 'firebase' : isProduction ? 'missing' : 'simulated', ...rows[0] } });
  } catch (error) {
    next(error);
  }
};

exports.getContextRules = async (_req, res, next) => {
  try {
    res.json({ success: true, data: await getContextRules() });
  } catch (error) {
    next(error);
  }
};

exports.updateContextRules = async (req, res, next) => {
  try {
    const rules = {
      contextual_location_enabled: { value: String(req.body.locationEnabled), label: 'Location arrival notifications', dataType: 'boolean' },
      contextual_weather_enabled: { value: String(req.body.weatherEnabled), label: 'Weather notifications', dataType: 'boolean' },
      contextual_daily_limit: { value: String(req.body.dailyLimit), label: 'Contextual push limit per day', dataType: 'number' },
      contextual_quiet_hours_start: { value: req.body.quietHoursStart, label: 'Quiet hours start', dataType: 'string' },
      contextual_quiet_hours_end: { value: req.body.quietHoursEnd, label: 'Quiet hours end', dataType: 'string' },
      contextual_arrival_message: { value: req.body.arrivalMessage, label: 'Location arrival message', dataType: 'string' },
      contextual_arrival_rain_message: { value: req.body.arrivalRainMessage, label: 'Rain arrival message', dataType: 'string' },
      contextual_weather_rain_message: { value: req.body.weatherRainMessage, label: 'Rain weather message', dataType: 'string' },
      contextual_weather_clear_message: { value: req.body.weatherClearMessage, label: 'Clear weather message', dataType: 'string' },
    };
    for (const [key, setting] of Object.entries(rules)) {
      await prisma.platformSetting.upsert({
        where: { key },
        update: { value: setting.value, label: setting.label, category: 'notifications', dataType: setting.dataType },
        create: { key, value: setting.value, label: setting.label, category: 'notifications', dataType: setting.dataType, description: 'Context-aware location and weather push controls' },
      });
    }
    invalidateContextRulesCache();
    res.json({ success: true, message: 'Context notification rules saved.', data: await getContextRules() });
  } catch (error) {
    next(error);
  }
};

exports.geocode = async (req, res, next) => {
  try {
    const results = await geocodeArea(req.query.name);
    res.json({ success: true, data: results });
  } catch (error) {
    next(error);
  }
};

exports.sendNearbyAlert = async (req, res, next) => {
  try {
    const result = await dispatchNearbyWeatherNotification({
      latitude: Number(req.body.latitude),
      longitude: Number(req.body.longitude),
      radiusKm: Number(req.body.radiusKm),
      audience: req.body.audience,
      areaName: String(req.body.areaName || 'your area').trim().slice(0, 100),
      createdById: req.admin.id,
      manual: true,
    });
    if (!result.sent) return res.status(422).json({ success: false, message: result.reason });
    res.json({ success: true, message: `Weather alert sent to ${result.deliveredCount} device(s) among ${result.recipientCount} nearby ${req.body.audience}.`, data: result });
  } catch (error) {
    next(error);
  }
};

exports.getZones = async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT id, name, latitude::float8 AS latitude, longitude::float8 AS longitude,
        radius_km AS "radiusKm", notify_customers AS "notifyCustomers",
        notify_drivers AS "notifyDrivers", notify_on_arrival AS "notifyOnArrival",
        arrival_message AS "arrivalMessage", cooldown_minutes AS "cooldownMinutes",
        is_enabled AS "isEnabled", last_observed_level AS "lastObservedLevel",
        last_alerted_level AS "lastAlertedLevel", last_checked_at AS "lastCheckedAt",
        created_at AS "createdAt"
      FROM weather_alert_zones ORDER BY created_at DESC
    `);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
};

exports.createZone = async (req, res, next) => {
  try {
    const { name, latitude, longitude, radiusKm, notifyCustomers, notifyDrivers, notifyOnArrival, arrivalMessage, cooldownMinutes } = req.body;
    if (!notifyCustomers && !notifyDrivers && !notifyOnArrival) return res.status(400).json({ success: false, message: 'Select at least one weather audience or the rider arrival prompt.' });
    const { rows } = await query(`
      INSERT INTO weather_alert_zones (
        name, latitude, longitude, radius_km, notify_customers, notify_drivers,
        notify_on_arrival, arrival_message, cooldown_minutes, is_enabled, created_by_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, $10)
      RETURNING id, name, latitude::float8 AS latitude, longitude::float8 AS longitude,
        radius_km AS "radiusKm", notify_customers AS "notifyCustomers",
        notify_drivers AS "notifyDrivers", notify_on_arrival AS "notifyOnArrival",
        arrival_message AS "arrivalMessage", cooldown_minutes AS "cooldownMinutes",
        is_enabled AS "isEnabled", last_observed_level AS "lastObservedLevel",
        last_alerted_level AS "lastAlertedLevel", last_checked_at AS "lastCheckedAt",
        created_at AS "createdAt"
    `, [name.trim(), latitude, longitude, radiusKm, notifyCustomers, notifyDrivers, notifyOnArrival, arrivalMessage || null, cooldownMinutes, req.admin.id]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    next(error);
  }
};

exports.setZoneEnabled = async (req, res, next) => {
  try {
    const zone = await q1(`UPDATE weather_alert_zones SET is_enabled = $1, updated_at = NOW() WHERE id = $2 RETURNING id, is_enabled AS "isEnabled"`, [req.body.isEnabled, req.params.id]);
    if (!zone) return res.status(404).json({ success: false, message: 'Weather zone not found.' });
    res.json({ success: true, data: zone });
  } catch (error) {
    next(error);
  }
};

exports.deleteZone = async (req, res, next) => {
  try {
    const deleted = await q1(`DELETE FROM weather_alert_zones WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!deleted) return res.status(404).json({ success: false, message: 'Weather zone not found.' });
    res.json({ success: true, message: 'Weather zone deleted.' });
  } catch (error) {
    next(error);
  }
};
