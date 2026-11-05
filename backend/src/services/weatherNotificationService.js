const prisma = require('../config/database');
const { query } = require('../config/pg');
const { sendPushNotification, isFirebaseReady } = require('./pushService');
const { getWeather } = require('./weatherService');

const CONTEXT_TYPES = ['weather_alert', 'location_arrival'];
const CONTEXT_SETTING_KEYS = [
  'contextual_location_enabled', 'contextual_weather_enabled', 'contextual_daily_limit',
  'contextual_quiet_hours_start', 'contextual_quiet_hours_end',
  'contextual_arrival_message', 'contextual_arrival_rain_message',
  'contextual_weather_rain_message', 'contextual_weather_clear_message',
];
const SHORT_CONTEXT_MESSAGES = {
  arrivalMessage: 'At {area}? Your ride home is one tap away. 🚕',
  arrivalRainMessage: '{rainLevel} rain at {area}? Skip the wait—ride home dry. ☔🚕',
  weatherRainMessage: '{rainLevel} rain near {area}{rainMm}. Check fares and ride safe{audienceNote}. ☔',
  weatherClearMessage: 'Clear skies near {area}, {temperature}°C. Book your next ride with Torkk. ☀️',
};
const LEGACY_CONTEXT_MESSAGE_MAP = {
  arrivalMessage: new Map([
    ['At {area}? Book a safe ride home or to work with Torkk.', SHORT_CONTEXT_MESSAGES.arrivalMessage],
    ['Just reached {area}? Your ride home is one tap away. 🚕', 'At {area}? Your ride home is one tap away. 🚕'],
    ['Your journey continues from {area}. Choose a safe ride home with Torkk.', 'Your next ride starts at {area}. Book with Torkk. 🚕'],
  ]),
  arrivalRainMessage: new Map([
    ['Just arrived at {area} and it’s {rainLevel} rain? Skip the wait and book a comfortable ride home or to work. ☔🚕', SHORT_CONTEXT_MESSAGES.arrivalRainMessage],
    ['Rain at {area}? Don’t wait outside—book a comfortable ride and stay dry. ☔', 'Rain at {area}? Your dry ride is one tap away. ☔'],
    ['Heavy rain at {area}? Skip the wait. Your ride home is a tap away. ☔🚕', 'Heavy rain at {area}? Your ride home is one tap away. ☔🚕'],
  ]),
  weatherRainMessage: new Map([
    ['{rainLevel} rain near {area}{rainMm}. Cab fares may include a rain surcharge; bikes remain the lower-cost option. Please allow extra travel time{audienceNote}.', SHORT_CONTEXT_MESSAGES.weatherRainMessage],
    ['Rain is moving through {area}{rainMm}. Check fares before booking and allow extra travel time{audienceNote}.', 'Rain near {area}{rainMm}. Skip the wait—book a ride{audienceNote}. ☔'],
    ['Wet roads near {area} with {rainLevel} rain{rainMm}. Compare ride options and travel safely{audienceNote}.', 'Wet roads near {area}. Stay safe and ride with Torkk{audienceNote}. 🚕'],
  ]),
  weatherClearMessage: new Map([
    ['Conditions near {area} are clear: {temperature}°C, {humidity}% humidity, wind {wind} km/h. Please check the live estimate before travel{audienceNote}.', SHORT_CONTEXT_MESSAGES.weatherClearMessage],
    ['Clear skies near {area}. It is {temperature}°C with {wind} km/h wind. Check the app for live ride options{audienceNote}.', 'Clear skies near {area}, {temperature}°C. Book your next ride with Torkk. ☀️'],
    ['Weather near {area} is currently clear. Temperature {temperature}°C, humidity {humidity}%. Travel comfortably with Torkk{audienceNote}.', '{area} is looking good today. Where to next? ☀️'],
  ]),
};
const resolveContextMessage = (key, storedValue) => storedValue
  ? (LEGACY_CONTEXT_MESSAGE_MAP[key].get(storedValue) || storedValue)
  : SHORT_CONTEXT_MESSAGES[key];
let contextRulesCache = null;
let contextRulesCachedAt = 0;

async function getContextRules() {
  if (contextRulesCache && Date.now() - contextRulesCachedAt < 15000) return contextRulesCache;
  const { rows } = await query('SELECT key, value FROM platform_settings WHERE key = ANY($1::text[])', [CONTEXT_SETTING_KEYS]);
  const values = Object.fromEntries(rows.map(({ key, value }) => [key, value]));
  contextRulesCache = {
    locationEnabled: values.contextual_location_enabled == null ? true : values.contextual_location_enabled === 'true',
    weatherEnabled: values.contextual_weather_enabled == null ? true : values.contextual_weather_enabled === 'true',
    dailyLimit: Math.max(1, Math.min(10, Number(values.contextual_daily_limit || process.env.CONTEXT_NOTIFICATION_DAILY_LIMIT || 2))),
    quietHoursStart: values.contextual_quiet_hours_start || process.env.CONTEXT_NOTIFICATION_QUIET_HOURS_START || '21:00',
    quietHoursEnd: values.contextual_quiet_hours_end || process.env.CONTEXT_NOTIFICATION_QUIET_HOURS_END || '08:00',
    timeZone: process.env.CONTEXT_NOTIFICATION_TIMEZONE || 'Asia/Kolkata',
    arrivalMessage: resolveContextMessage('arrivalMessage', values.contextual_arrival_message),
    arrivalRainMessage: resolveContextMessage('arrivalRainMessage', values.contextual_arrival_rain_message),
    weatherRainMessage: resolveContextMessage('weatherRainMessage', values.contextual_weather_rain_message),
    weatherClearMessage: resolveContextMessage('weatherClearMessage', values.contextual_weather_clear_message),
  };
  contextRulesCachedAt = Date.now();
  return contextRulesCache;
}

function invalidateContextRulesCache() {
  contextRulesCache = null;
  contextRulesCachedAt = 0;
}

function startOfContextDay(now = new Date()) {
  const timeZone = process.env.CONTEXT_NOTIFICATION_TIMEZONE || 'Asia/Kolkata';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
  const localAsUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  const offset = localAsUtc - Math.floor(now.getTime() / 60000) * 60000;
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) - offset);
}

function inQuietHours(rules, now = new Date()) {
  const start = rules.quietHoursStart;
  const end = rules.quietHoursEnd;
  const timeZone = rules.timeZone;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const current = Number(parts.find((part) => part.type === 'hour')?.value || 0) * 60
    + Number(parts.find((part) => part.type === 'minute')?.value || 0);
  const toMinutes = (value) => {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const startMinute = toMinutes(start);
  const endMinute = toMinutes(end);
  if (startMinute === null || endMinute === null || startMinute === endMinute) return false;
  return startMinute < endMinute
    ? current >= startMinute && current < endMinute
    : current >= startMinute || current < endMinute;
}

async function filterContextRecipients(audience, recipients) {
  if (!recipients.length) return [];
  const rules = await getContextRules();
  const limit = rules.dailyLimit;
  const recipientType = audience === 'customers' ? 'customer' : 'driver';
  const ids = recipients.map(({ id }) => String(id));
  const { rows } = await query(`
    SELECT nr.recipient_id AS id, COUNT(*)::int AS count
    FROM notification_recipients nr
    JOIN notifications n ON n.id = nr.notification_id
    WHERE nr.recipient_type = $1 AND nr.recipient_id = ANY($2::text[])
      AND nr.sent_at >= $4
      AND n.type = ANY($3::text[])
    GROUP BY nr.recipient_id
  `, [recipientType, ids, CONTEXT_TYPES, startOfContextDay()]);
  const counts = new Map(rows.map((row) => [String(row.id), Number(row.count)]));
  return recipients.filter(({ id }) => (counts.get(String(id)) || 0) < limit);
}

const recipientQuery = (latExpr, lngExpr) => `(
  6371000 * 2 * ASIN(SQRT(LEAST(1,
    POWER(SIN(RADIANS($1 - ${latExpr}) / 2), 2) +
    COS(RADIANS(${latExpr})) * COS(RADIANS($1)) * POWER(SIN(RADIANS($2 - ${lngExpr}) / 2), 2)
  ))) <= $3
)`;

async function findNearbyRecipients({ latitude, longitude, radiusKm, audience }) {
  const distanceFilter = recipientQuery(audience === 'customers' ? 'current_latitude' : 'l.latitude', audience === 'customers' ? 'current_longitude' : 'l.longitude');
  const sql = audience === 'customers'
    ? `SELECT id, phone FROM users WHERE COALESCE(is_active, TRUE) = TRUE
        AND current_latitude IS NOT NULL AND current_longitude IS NOT NULL
        AND current_location_updated_at >= NOW() - INTERVAL '15 minutes'
        AND ${distanceFilter}`
    : `SELECT d.id, d.phone FROM drivers d JOIN driver_locations l ON l.driver_id = d.id
        WHERE COALESCE(d.is_active, TRUE) = TRUE AND COALESCE(d.is_online, FALSE) = TRUE
        AND l.latitude IS NOT NULL AND l.longitude IS NOT NULL
        AND l.updated_at >= NOW() - INTERVAL '15 minutes'
        AND ${distanceFilter}`;
  const { rows } = await query(sql, [latitude, longitude, radiusKm * 1000]);
  return rows;
}

async function getAudienceTokens(audience, recipients) {
  if (!recipients.length) return [];
  const ids = recipients.map(({ id }) => String(id));
  const recipientIds = recipients.map(({ id }) => Number(id));
  const deviceTokens = await prisma.deviceToken.findMany({
    where: { userType: audience === 'customers' ? 'customer' : 'driver', userId: { in: ids }, isActive: true },
    select: { token: true, userId: true },
  });
  const userType = audience === 'customers' ? "f.user_type <> 'driver'" : "f.user_type = 'driver'";
  const table = audience === 'customers' ? 'users' : 'drivers';
  const { rows } = await query(`
    SELECT DISTINCT u.id AS "userId", f.fcm_token AS token
    FROM fcm_tokens f JOIN ${table} u ON u.phone = f.phone
    WHERE u.id = ANY($1::int[]) AND ${userType} AND NULLIF(f.fcm_token, '') IS NOT NULL
  `, [recipientIds]);
  const userIdsWithTokens = new Set([...deviceTokens.map((item) => String(item.userId)), ...rows.map((item) => String(item.userId))]);
  const tokens = [...new Set([...deviceTokens.map((item) => item.token), ...rows.map((item) => item.token)].filter(Boolean))];
  return { tokens, recipientCountWithTokens: userIdsWithTokens.size };
}

function isProduction() {
  return [process.env.NODE_ENV, process.env.APP_ENV, process.env.ENVIRONMENT].some((value) => String(value || '').toLowerCase() === 'production');
}

function renderMessageTemplate(template, values) {
  return String(template || '').replace(/\{([a-zA-Z]+)\}/g, (placeholder, key) => (
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : placeholder
  ));
}

function composeMessage(areaName, audience, weather, rules) {
  const isRaining = weather.rainLevel !== 'none';
  const title = isRaining
    ? `${weather.rainLevel === 'heavy' ? 'Heavy rain' : weather.rainLevel === 'moderate' ? 'Rain expected' : 'Light rain'} near ${areaName}`
    : `Weather update near ${areaName}`;
  const values = {
    area: areaName,
    rainLevel: weather.rainLevel,
    rainMm: weather.currentRainMm > 0 ? ` · ${weather.currentRainMm} mm is falling` : ' · rain is expected',
    temperature: weather.temperatureC ?? '—',
    humidity: weather.humidityPercent ?? '—',
    wind: weather.windSpeedKmh ?? '—',
    audienceNote: audience === 'drivers' ? ' and ride carefully' : '',
  };
  const message = isRaining
    ? renderMessageTemplate(rules.weatherRainMessage, values)
    : renderMessageTemplate(rules.weatherClearMessage, values);
  return { title, message };
}

async function dispatchNearbyWeatherNotification({ latitude, longitude, radiusKm, audience, areaName, weather: suppliedWeather, createdById = null, zoneId = null, cooldownMinutes = 60, manual = false }) {
  const rules = await getContextRules();
  if (!manual && !rules.weatherEnabled) return { sent: false, recipientCount: 0, deliveredCount: 0, reason: 'Automatic weather notifications are disabled in Context rules.' };
  const weather = suppliedWeather || await getWeather(latitude, longitude);
  let recipients = await findNearbyRecipients({ latitude, longitude, radiusKm, audience });
  if (!recipients.length) return { sent: false, recipientCount: 0, deliveredCount: 0, reason: `No ${audience} with a recent location were found within ${radiusKm} km.` };
  if (audience === 'customers' && zoneId) {
    const { rows: recentlyNotified } = await query(`
      SELECT user_id AS id FROM location_alert_zone_members
      WHERE zone_id = $1 AND is_inside = TRUE AND last_notified_at >= NOW() - ($2 * INTERVAL '1 minute')
    `, [zoneId, Number(cooldownMinutes) || 60]);
    const alreadyReceivedCombinedAlert = new Set(recentlyNotified.map(({ id }) => String(id)));
    recipients = recipients.filter(({ id }) => !alreadyReceivedCombinedAlert.has(String(id)));
    if (!recipients.length) return { sent: false, recipientCount: 0, deliveredCount: 0, reason: 'Nearby customers already received this zone’s combined arrival alert.' };
  }
  if (inQuietHours(rules)) return { sent: false, recipientCount: 0, deliveredCount: 0, reason: 'Contextual notifications are paused during quiet hours.' };
  recipients = await filterContextRecipients(audience, recipients);
  if (!recipients.length) return { sent: false, recipientCount: 0, deliveredCount: 0, reason: 'Nearby users have reached their contextual notification limit for today.' };

  const { title, message } = composeMessage(areaName, audience, weather, rules);
  const notification = await prisma.notification.create({
    data: {
      title, message, type: 'weather_alert', channel: 'push',
      targetAudience: `nearby_${audience}_${radiusKm}km`, status: 'processing', createdById,
    },
  });

  try {
    if (isProduction() && !isFirebaseReady()) throw new Error('Firebase Admin is not initialized. Configure Firebase service credentials before enabling production weather alerts.');
    const { tokens, recipientCountWithTokens } = await getAudienceTokens(audience, recipients);
    let totalDelivered = 0;
    let totalFailed = 0;
    for (let index = 0; index < tokens.length; index += 500) {
      const batch = await sendPushNotification({
        title, body: message, tokens: tokens.slice(index, index + 500),
        data: { type: 'weather_alert', area: areaName, rain_level: weather.rainLevel },
      });
      totalDelivered += batch.success;
      totalFailed += batch.failed;
      const invalidTokens = (batch.results || []).filter((item) => !item.success && ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(item.error)).map((item) => item.token);
      if (invalidTokens.length) await query(`DELETE FROM fcm_tokens WHERE fcm_token = ANY($1::text[])`, [invalidTokens]);
    }
    if (totalDelivered < 1) throw new Error('No push notifications were delivered. Confirm app tokens and Firebase configuration.');

    await prisma.$transaction([
      prisma.notificationRecipient.createMany({
        data: recipients.map(({ id }) => ({ notificationId: notification.id, recipientType: audience === 'customers' ? 'customer' : 'driver', recipientId: String(id), status: 'sent' })),
      }),
      prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'sent', sentAt: new Date(), totalSent: recipients.length, totalDelivered, totalFailed: totalFailed + Math.max(0, recipients.length - recipientCountWithTokens) },
      }),
    ]);
    return { sent: true, notificationId: notification.id, recipientCount: recipients.length, deliveredCount: totalDelivered, weather };
  } catch (error) {
    await prisma.notification.update({ where: { id: notification.id }, data: { status: 'failed', totalSent: recipients.length, totalFailed: 1 } });
    throw error;
  }
}

async function dispatchLocationArrivalAlert({ zone, recipients, weather = null }) {
  if (!recipients.length) return { sent: false, deliveredCount: 0 };
  const rules = await getContextRules();
  if (!rules.locationEnabled) return { sent: false, deliveredCount: 0, reason: 'Location arrival notifications are disabled in Context rules.' };
  if (inQuietHours(rules)) return { sent: false, deliveredCount: 0, reason: 'Contextual notifications are paused during quiet hours.' };
  const eligibleRecipients = await filterContextRecipients('customers', recipients);
  if (!eligibleRecipients.length) return { sent: false, deliveredCount: 0, reason: 'Nearby customers have reached their contextual notification limit for today.' };
  const isRaining = weather && weather.rainLevel && weather.rainLevel !== 'none';
  const title = isRaining ? `Rain near ${zone.name}? Ride home dry.` : `Need a ride from ${zone.name}?`;
  const arrivalValues = {
    area: zone.name,
    rainLevel: weather?.rainLevel || 'none',
    rainMm: weather?.currentRainMm > 0 ? ` · ${weather.currentRainMm} mm is falling` : '',
    temperature: weather?.temperatureC ?? '—',
    humidity: weather?.humidityPercent ?? '—',
    wind: weather?.windSpeedKmh ?? '—',
    audienceNote: '',
  };
  const message = isRaining
    ? (zone.arrival_message
      ? `${zone.arrival_message} ☔ ${weather.rainLevel} rain near ${zone.name}; book a ride and stay dry.`
      : renderMessageTemplate(rules.arrivalRainMessage, arrivalValues))
    : (zone.arrival_message || renderMessageTemplate(rules.arrivalMessage, arrivalValues));
  const notification = await prisma.notification.create({
    data: {
      title, message, type: 'location_arrival', channel: 'push',
      targetAudience: `geofence_customers_${zone.radius_km}km`, status: 'processing',
    },
  });
  try {
    if (isProduction() && !isFirebaseReady()) throw new Error('Firebase Admin is not initialized. Configure Firebase service credentials before production location alerts.');
    const { tokens, recipientCountWithTokens } = await getAudienceTokens('customers', eligibleRecipients);
    let totalDelivered = 0;
    let totalFailed = 0;
    for (let index = 0; index < tokens.length; index += 500) {
      const batch = await sendPushNotification({
        title, body: message, tokens: tokens.slice(index, index + 500),
        data: {
          type: 'location_arrival',
          screen: 'book_ride',
          zone_id: String(zone.id),
          location_name: String(zone.name),
          booking_prompt: 'true',
          suggested_destinations: 'home,office',
          context: isRaining ? 'location_weather' : 'location',
          rain_level: isRaining ? String(weather.rainLevel) : 'none',
        },
      });
      totalDelivered += batch.success;
      totalFailed += batch.failed;
      const invalidTokens = (batch.results || []).filter((item) => !item.success && ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(item.error)).map((item) => item.token);
      if (invalidTokens.length) await query(`DELETE FROM fcm_tokens WHERE fcm_token = ANY($1::text[])`, [invalidTokens]);
    }
    if (totalDelivered < 1) throw new Error('No push notifications were delivered to newly arrived riders.');
    await prisma.$transaction([
      prisma.notificationRecipient.createMany({
        data: eligibleRecipients.map(({ id }) => ({ notificationId: notification.id, recipientType: 'customer', recipientId: String(id), status: 'sent' })),
      }),
      prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'sent', sentAt: new Date(), totalSent: eligibleRecipients.length, totalDelivered, totalFailed: totalFailed + Math.max(0, eligibleRecipients.length - recipientCountWithTokens) },
      }),
    ]);
    return { sent: true, deliveredCount: totalDelivered, recipientCount: recipients.length };
  } catch (error) {
    await prisma.notification.update({ where: { id: notification.id }, data: { status: 'failed', totalSent: eligibleRecipients.length, totalFailed: 1 } });
    throw error;
  }
}

module.exports = { dispatchNearbyWeatherNotification, dispatchLocationArrivalAlert, findNearbyRecipients, getContextRules, invalidateContextRulesCache };
