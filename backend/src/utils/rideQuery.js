const RIDE_SELECT = `
  r.id,
  CONCAT('RK-', LPAD(r.id::text, 4, '0')) AS "rideNumber",
  r.status,
  r.pickup_address AS "originAddress",
  r.drop_address AS "destAddress",
  r.pickup_lat AS "originLat",
  r.pickup_lng AS "originLng",
  r.drop_lat AS "destLat",
  r.drop_lng AS "destLng",
  r.vehicle_type AS "vehicleType",
  CASE WHEN c.gender ILIKE 'female' THEN 'female_safe' ELSE 'standard' END AS "rideType",
  r.distance_km::float8 AS "distance",
  r.estimated_fare::float8 AS "fareEstimate",
  r.estimated_fare::float8 AS "fareFinal",
  COALESCE(r.driver_earnings, 0)::float8 AS "driverEarnings",
  r.payment_method AS "paymentMethod",
  r.transaction_id AS "transactionId",
  r.upi_id AS "upiId",
  r.pickup_otp AS "otp",
  r.is_picked_up AS "isPickedUp",
  r.is_dropped AS "isDropped",
  r.male_passengers AS "malePassengers",
  r.female_passengers AS "femalePassengers",
  COALESCE(dr.rating, 0)::float8 AS "rating",
  (SELECT e.metadata FROM ride_events e WHERE e.ride_id = r.id::text AND e.to_status = 'cancelled' ORDER BY e.created_at DESC LIMIT 1) AS "cancelEventMeta",
  r.created_at AS "requestedAt",
  r.created_at AS "createdAt",
  r.updated_at AS "updatedAt",
  r.updated_at AS "completedAt",
  c.id AS "customerId",
  c.full_name AS "customerName",
  c.phone AS "customerPhone",
  c.email AS "customerEmail",
  c.gender AS "customerGender",
  COALESCE(c.is_active, TRUE) AS "customerStatus",
  (SELECT count(*)::int FROM rides rc WHERE rc.customer_phone = c.phone) AS "customerTotalRides",
  d.id AS "driverId",
  d.full_name AS "driverName",
  d.phone AS "driverPhone",
  d.email AS "driverEmail",
  COALESCE(d.rating, 0) AS "driverAvgRating",
  CASE WHEN NOT COALESCE(d.is_active, TRUE) THEN 'suspended'
       WHEN COALESCE(d.is_online, FALSE) THEN 'online' ELSE 'offline' END AS "driverStatus",
  (SELECT count(*)::int FROM rides rd WHERE rd.driver_id = d.id AND rd.status = 'completed') AS "driverTotalRides",
  COALESCE(dw.total_earnings, 0)::float8 AS "driverTotalEarnings",
  v.plate_number AS "vehiclePlate",
  v.model AS "vehicleModel",
  v.vehicle_type AS "vehicleVehicleType"
`;

const RIDE_FROM = `
  FROM rides r
  LEFT JOIN users c ON c.phone = r.customer_phone
  LEFT JOIN drivers d ON d.id = r.driver_id
  LEFT JOIN driver_wallets dw ON dw.driver_id = d.id
  LEFT JOIN vehicles v ON v.driver_id = d.id
  LEFT JOIN driver_ratings dr ON dr.ride_id = r.id::text
`;

function buildRideRow(row) {
  if (!row) return row;
  const ride = { ...row };
  const cancelMeta = row.cancelEventMeta;
  if (cancelMeta) {
    ride.cancelledBy = cancelMeta.cancelledBy || null;
    ride.cancelReason = cancelMeta.reason || null;
  }
  delete ride.cancelEventMeta;
  ride.customer = { id: row.customerId, name: row.customerName, phone: row.customerPhone, email: row.customerEmail, gender: row.customerGender, status: row.customerStatus, totalRides: row.customerTotalRides, avgRating: 0, isVerified: true, createdAt: row.requestedAt };
  ride.driver = row.driverId ? {
    id: row.driverId,
    name: row.driverName,
    phone: row.driverPhone,
    email: row.driverEmail,
    avgRating: row.driverAvgRating,
    status: row.driverStatus,
    totalRides: row.driverTotalRides,
    totalEarnings: row.driverTotalEarnings,
    city: null,
    vehicle: { make: null, model: row.vehicleModel || null, plateNumber: row.vehiclePlate || null, color: null, vehicleType: row.vehicleVehicleType || row.vehicleType || null },
  } : null;
  return ride;
}

function buildSearchConditions(search, params) {
  if (!search) return null;
  params.push(`%${search}%`);
  const i = params.length;
  return `(r.pickup_address ILIKE $${i} OR r.drop_address ILIKE $${i} OR r.id::text = $${i}
    OR c.full_name ILIKE $${i} OR c.phone ILIKE $${i}
    OR d.full_name ILIKE $${i} OR d.phone ILIKE $${i} OR CONCAT('RK-', LPAD(r.id::text, 4, '0')) ILIKE $${i})`;
}

module.exports = { RIDE_SELECT, RIDE_FROM, buildRideRow, buildSearchConditions }