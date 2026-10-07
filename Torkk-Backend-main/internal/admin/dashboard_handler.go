package admin

import (
	"database/sql"
	"net/http"
)

// DashboardStatsHandler computes and returns authoritative platform KPIs.
func DashboardStatsHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		ctx := r.Context()

		// 1. Customer metrics
		var totalCustomers, activeCustomers, suspendedCustomers int
		_ = db.QueryRowContext(ctx, `
			SELECT 
				count(*)::int,
				count(*) FILTER (WHERE COALESCE(is_active, true) = true)::int,
				count(*) FILTER (WHERE COALESCE(is_active, true) = false)::int
			FROM users
		`).Scan(&totalCustomers, &activeCustomers, &suspendedCustomers)

		// 2. Driver metrics
		var totalDrivers, activeDrivers, onlineDrivers, verifiedDrivers int
		_ = db.QueryRowContext(ctx, `
			SELECT 
				count(*)::int,
				count(*) FILTER (WHERE COALESCE(is_active, true) = true)::int,
				count(*) FILTER (WHERE COALESCE(is_online, false) = true)::int,
				count(*) FILTER (WHERE COALESCE(is_verified, false) = true)::int
			FROM drivers
		`).Scan(&totalDrivers, &activeDrivers, &onlineDrivers, &verifiedDrivers)

		// 3. Ride metrics
		var totalRides, todayRides, completedRides, cancelledRides, inProgressRides, requestedRides int
		var totalRevenue, todayRevenue float64
		_ = db.QueryRowContext(ctx, `
			SELECT 
				count(*)::int,
				count(*) FILTER (WHERE created_at >= CURRENT_DATE)::int,
				count(*) FILTER (WHERE status = 'completed')::int,
				count(*) FILTER (WHERE status IN ('cancelled', 'customer_cancelled', 'driver_cancelled'))::int,
				count(*) FILTER (WHERE status = 'in_progress')::int,
				count(*) FILTER (WHERE status = 'requested')::int,
				COALESCE(SUM(estimated_fare) FILTER (WHERE status = 'completed'), 0)::float8,
				COALESCE(SUM(estimated_fare) FILTER (WHERE status = 'completed' AND created_at >= CURRENT_DATE), 0)::float8
			FROM rides
		`).Scan(&totalRides, &todayRides, &completedRides, &cancelledRides, &inProgressRides, &requestedRides, &totalRevenue, &todayRevenue)

		// 4. Parcel metrics
		var totalParcels, deliveredParcels, activeParcels, cancelledParcels int
		_ = db.QueryRowContext(ctx, `
			SELECT 
				count(*)::int,
				count(*) FILTER (WHERE status IN ('DELIVERED', 'COMPLETED'))::int,
				count(*) FILTER (WHERE status NOT IN ('DELIVERED', 'COMPLETED', 'ADMIN_CANCELLED', 'SENDER_CANCELLED', 'DELIVERY_FAILED', 'RETURNED'))::int,
				count(*) FILTER (WHERE status ILIKE '%CANCELLED%')::int
			FROM parcels
		`).Scan(&totalParcels, &deliveredParcels, &activeParcels, &cancelledParcels)

		// 5. SOS metrics
		var activeSosCount int
		_ = db.QueryRowContext(ctx, `
			SELECT count(*)::int FROM sos_events WHERE status = 'active'
		`).Scan(&activeSosCount)

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"customers": map[string]interface{}{
				"total":     totalCustomers,
				"active":    activeCustomers,
				"suspended": suspendedCustomers,
			},
			"drivers": map[string]interface{}{
				"total":    totalDrivers,
				"active":   activeDrivers,
				"online":   onlineDrivers,
				"verified": verifiedDrivers,
			},
			"rides": map[string]interface{}{
				"total":      totalRides,
				"today":      todayRides,
				"completed":  completedRides,
				"cancelled":  cancelledRides,
				"inProgress": inProgressRides,
				"requested":  requestedRides,
			},
			"revenue": map[string]interface{}{
				"total": totalRevenue,
				"today": todayRevenue,
			},
			"parcels": map[string]interface{}{
				"total":     totalParcels,
				"active":    activeParcels,
				"delivered": deliveredParcels,
				"cancelled": cancelledParcels,
			},
			"sos": map[string]interface{}{
				"activeAlerts": activeSosCount,
			},
		}, "Dashboard statistics retrieved successfully")
	}
}
