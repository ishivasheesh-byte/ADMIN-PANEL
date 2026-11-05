const { query } = require('../config/pg');
const { getWeather } = require('./weatherService');
const { dispatchNearbyWeatherNotification, dispatchLocationArrivalAlert, getContextRules } = require('./weatherNotificationService');

const POLL_INTERVAL_MS = 60 * 1000;
let timer = null;
let running = false;

const rainRank = (level) => ({ none: 0, light: 1, moderate: 2, heavy: 3 }[level] || 0);

async function processLocationArrivals(zone, weather = null) {
  if (!zone.notify_on_arrival) return;
  const radiusMeters = Number(zone.radius_km) * 1000;
  const { rows: nearby } = await query(`
    SELECT id, phone FROM users
    WHERE COALESCE(is_active, TRUE) = TRUE
      AND current_latitude IS NOT NULL AND current_longitude IS NOT NULL
      AND current_location_updated_at >= NOW() - INTERVAL '3 minutes'
      AND 6371000 * 2 * ASIN(SQRT(LEAST(1,
        POWER(SIN(RADIANS($1 - current_latitude) / 2), 2) +
        COS(RADIANS(current_latitude)) * COS(RADIANS($1)) * POWER(SIN(RADIANS($2 - current_longitude) / 2), 2)
      ))) <= $3
  `, [Number(zone.latitude), Number(zone.longitude), radiusMeters]);
  const nearbyIds = nearby.map((user) => Number(user.id));
  if (!nearbyIds.length) {
    await query(`UPDATE location_alert_zone_members SET is_inside = FALSE, updated_at = NOW() WHERE zone_id = $1 AND is_inside = TRUE`, [zone.id]);
    return;
  }

  await query(`
    UPDATE location_alert_zone_members SET is_inside = FALSE, updated_at = NOW()
    WHERE zone_id = $1 AND is_inside = TRUE AND NOT (user_id = ANY($2::int[]))
  `, [zone.id, nearbyIds]);

  const entrants = [];
  for (const user of nearby) {
    const claim = await query(`
      INSERT INTO location_alert_zone_members (zone_id, user_id, is_inside, last_attempt_at, updated_at)
      VALUES ($1, $2, TRUE, NOW(), NOW())
      ON CONFLICT (zone_id, user_id) DO UPDATE
      SET is_inside = TRUE, last_attempt_at = NOW(), updated_at = NOW()
      WHERE location_alert_zone_members.is_inside = FALSE
        AND (location_alert_zone_members.last_attempt_at IS NULL OR location_alert_zone_members.last_attempt_at < NOW() - ($3 * INTERVAL '1 minute'))
        AND (location_alert_zone_members.last_notified_at IS NULL OR location_alert_zone_members.last_notified_at < NOW() - ($3 * INTERVAL '1 minute'))
      RETURNING user_id
    `, [zone.id, user.id, Number(zone.cooldown_minutes || 60)]);
    if (claim.rows?.length) entrants.push(user);
  }
  if (!entrants.length) return;

  try {
    const result = await dispatchLocationArrivalAlert({ zone, recipients: entrants, weather });
    if (result.sent) {
      await query(`UPDATE location_alert_zone_members SET last_notified_at = NOW(), is_inside = TRUE, updated_at = NOW() WHERE zone_id = $1 AND user_id = ANY($2::int[])`, [zone.id, entrants.map((user) => user.id)]);
    }
  } catch (error) {
    await query(`UPDATE location_alert_zone_members SET is_inside = FALSE, updated_at = NOW() WHERE zone_id = $1 AND user_id = ANY($2::int[])`, [zone.id, entrants.map((user) => user.id)]);
    console.error(`[WeatherScheduler] Arrival prompt for ${zone.name} failed: ${error.message}`);
  }
}

async function processWeatherZones() {
  if (running) return;
  running = true;
  try {
    const rules = await getContextRules();
    const { rows: zones } = await query(`SELECT * FROM weather_alert_zones WHERE is_enabled = TRUE ORDER BY id`);
    for (const zone of zones) {
      let weather = null;
      try {
        const hasWeatherAudience = rules.weatherEnabled && (zone.notify_customers || zone.notifyCustomers || zone.notify_drivers || zone.notifyDrivers);
        const hasLocationAudience = rules.locationEnabled && zone.notify_on_arrival;
        if (hasWeatherAudience || hasLocationAudience) weather = await getWeather(zone.latitude, zone.longitude);
      } catch (error) {
        console.error(`[WeatherScheduler] Weather context unavailable for ${zone.name} (#${zone.id}): ${error.message}`);
      }
      try {
        if (rules.locationEnabled) await processLocationArrivals(zone, weather);
      } catch (error) {
        console.error(`[WeatherScheduler] Arrival detection failed for ${zone.name} (#${zone.id}): ${error.message}`);
      }
      try {
        if (!rules.weatherEnabled || !(zone.notify_customers || zone.notifyCustomers || zone.notify_drivers || zone.notifyDrivers)) continue;
        if (!weather) weather = await getWeather(zone.latitude, zone.longitude);
        const currentRank = rainRank(weather.rainLevel);
        if (currentRank === 0) {
          await query(`UPDATE weather_alert_zones SET last_observed_level = 'none', last_alerted_level = 'none', last_checked_at = NOW(), updated_at = NOW() WHERE id = $1`, [zone.id]);
          continue;
        }

        if (currentRank <= rainRank(zone.lastAlertedLevel || zone.last_alerted_level)) {
          await query(`UPDATE weather_alert_zones SET last_observed_level = $2, last_checked_at = NOW(), updated_at = NOW() WHERE id = $1`, [zone.id, weather.rainLevel]);
          continue;
        }

        const cooldown = Number(zone.cooldown_minutes || zone.cooldownMinutes || 60);
        const claim = await query(`
          UPDATE weather_alert_zones
          SET last_observed_level = $2, last_alert_attempt_at = NOW(), last_checked_at = NOW(), updated_at = NOW()
          WHERE id = $1 AND is_enabled = TRUE
            AND (last_alert_attempt_at IS NULL OR last_alert_attempt_at < NOW() - ($3 * INTERVAL '1 minute'))
          RETURNING id
        `, [zone.id, weather.rainLevel, cooldown]);
        if (!claim.rows?.length) continue;

        const outcomes = [];
        if (zone.notify_customers ?? zone.notifyCustomers) {
          try {
            outcomes.push(await dispatchNearbyWeatherNotification({
              latitude: Number(zone.latitude), longitude: Number(zone.longitude),
              radiusKm: Number(zone.radius_km ?? zone.radiusKm), audience: 'customers',
              areaName: zone.name, weather, zoneId: zone.id,
              cooldownMinutes: Number(zone.cooldown_minutes ?? zone.cooldownMinutes) || 60,
            }));
          } catch (error) {
            console.error(`[WeatherScheduler] Rider alert for ${zone.name} failed: ${error.message}`);
          }
        }
        if (zone.notify_drivers ?? zone.notifyDrivers) {
          try {
            outcomes.push(await dispatchNearbyWeatherNotification({
              latitude: Number(zone.latitude), longitude: Number(zone.longitude),
              radiusKm: Number(zone.radius_km ?? zone.radiusKm), audience: 'drivers',
              areaName: zone.name, weather,
            }));
          } catch (error) {
            console.error(`[WeatherScheduler] Driver alert for ${zone.name} failed: ${error.message}`);
          }
        }
        const delivered = outcomes.some((outcome) => outcome.sent);
        if (delivered) {
          await query(`UPDATE weather_alert_zones SET last_alerted_level = $2, last_checked_at = NOW(), updated_at = NOW() WHERE id = $1`, [zone.id, weather.rainLevel]);
        }
        console.log(`[WeatherScheduler] ${zone.name}: ${weather.rainLevel} rain; alert ${delivered ? 'sent' : 'not delivered'} (cooldown ${cooldown}m)`);
      } catch (error) {
        console.error(`[WeatherScheduler] Failed zone ${zone.name} (#${zone.id}): ${error.message}`);
      }
    }
  } catch (error) {
    console.error(`[WeatherScheduler] Poll failed: ${error.message}`);
  } finally {
    running = false;
  }
}

function startWeatherAlertScheduler() {
  if (timer) return;
  console.log(`[WeatherScheduler] Starting location and rain alert monitor (poll every ${POLL_INTERVAL_MS / 1000} seconds)`);
  processWeatherZones();
  timer = setInterval(processWeatherZones, POLL_INTERVAL_MS);
}

function stopWeatherAlertScheduler() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

module.exports = { startWeatherAlertScheduler, stopWeatherAlertScheduler, processWeatherZones };
