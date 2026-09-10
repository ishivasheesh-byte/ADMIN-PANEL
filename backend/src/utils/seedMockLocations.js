const { query } = require('../config/pg');
const redis = require('../config/redis');

const MOCK_POSITIONS = [
  { lat: 12.9716, lng: 77.5946, speed: 32, heading: 45 },
  { lat: 12.9352, lng: 77.6245, speed: 28, heading: 120 },
  { lat: 12.9698, lng: 77.7500, speed: 35, heading: 210 },
  { lat: 13.0012, lng: 77.5686, speed: 22, heading: 90 },
  { lat: 12.9857, lng: 77.6974, speed: 40, heading: 315 },
  { lat: 12.9592, lng: 77.6974, speed: 18, heading: 180 },
  { lat: 13.0278, lng: 77.6476, speed: 30, heading: 0 },
  { lat: 12.9884, lng: 77.5560, speed: 25, heading: 270 },
  { lat: 13.0070, lng: 77.5656, speed: 37, heading: 60 },
  { lat: 12.9141, lng: 77.5067, speed: 20, heading: 150 },
];

async function seedMockLocations() {
  try {
    const onlineDrivers = await query(`SELECT id FROM drivers WHERE COALESCE(is_online, FALSE) = TRUE AND COALESCE(is_active, TRUE) = TRUE`);
    const driverRows = onlineDrivers.rows;

    if (!driverRows.length) {
      console.log('No online drivers found — skipping mock location seed');
      return;
    }

    console.log(`Seeding mock locations for ${driverRows.length} online drivers...`);

    for (let i = 0; i < driverRows.length; i++) {
      const pos = MOCK_POSITIONS[i % MOCK_POSITIONS.length];
      const jitterLat = pos.lat + (Math.random() - 0.5) * 0.01;
      const jitterLng = pos.lng + (Math.random() - 0.5) * 0.01;

      await redis.setDriverLocation(driverRows[i].id, {
        lat: jitterLat,
        lng: jitterLng,
        speed: pos.speed + Math.random() * 10 - 5,
        heading: pos.heading + Math.random() * 20 - 10,
        accuracy: 5 + Math.random() * 10,
      });
    }

    console.log(`Mock locations seeded for ${driverRows.length} drivers`);
  } catch (error) {
    console.error('Failed to seed mock locations:', error.message);
  }
}

module.exports = { seedMockLocations };
