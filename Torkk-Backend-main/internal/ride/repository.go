package ride

import (
	"database/sql"
	"fmt"
	"strconv"
	"strings"
)

// Repository provides data access operations for rides.
type Repository struct {
	db *sql.DB
}

// RideStore is an alias for backwards compatibility.
type RideStore = Repository

// NewRepository creates a new ride Repository.
func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db}
}

// OpenRideStore is an alias constructor for backwards compatibility.
func OpenRideStore(db *sql.DB) *RideStore {
	return NewRepository(db)
}

// EnsureCustomer ensures a user record exists for the given customer phone.
func (r *Repository) EnsureCustomer(phone string) error {
	phone = strings.TrimSpace(phone)
	if phone == "" {
		return nil
	}

	_, err := r.db.Exec(`
		INSERT INTO users (phone, full_name, created_at)
		VALUES ($1, 'Customer', NOW())
		ON CONFLICT (phone) DO UPDATE SET updated_at = NOW()
	`, phone)
	return err
}

// CreateRide persists a new ride request and returns its primary key.
func (r *Repository) CreateRide(req RideRequest, pickupOTP string) (int, error) {
	var rideID int
	query := `
		INSERT INTO rides (
			customer_phone,
			pickup_lat,
			pickup_lng,
			pickup_address,
			drop_lat,
			drop_lng,
			drop_address,
			vehicle_type,
			distance_km,
			estimated_fare,
			pickup_otp,
			status,
			created_at,
			updated_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'requested', NOW(), NOW())
		RETURNING id
	`

	err := r.db.QueryRow(
		query,
		req.Phone,
		req.PickupLat,
		req.PickupLng,
		req.PickupAddress,
		req.DropLat,
		req.DropLng,
		req.DropAddress,
		req.Vehicle,
		req.DistanceKm,
		req.Fare,
		pickupOTP,
	).Scan(&rideID)

	if err != nil {
		return 0, fmt.Errorf("failed to insert ride: %w", err)
	}

	return rideID, nil
}

// MatchRide finds an available driver and assigns them to the ride.
func (r *Repository) MatchRide(req MatchRequest) (int, error) {
	var vehicleType string
	err := r.db.QueryRow("SELECT COALESCE(vehicle_type, '') FROM rides WHERE id = $1", req.RideID).Scan(&vehicleType)
	if err != nil {
		return 0, fmt.Errorf("ride not found: %w", err)
	}

	var driverID int
	driverQuery := `
		SELECT id FROM drivers 
		WHERE is_active = TRUE AND is_verified = TRUE
		ORDER BY id ASC LIMIT 1
	`
	if err := r.db.QueryRow(driverQuery).Scan(&driverID); err != nil {
		return 0, fmt.Errorf("no available drivers found: %w", err)
	}

	res, err := r.db.Exec(`
		UPDATE rides 
		SET driver_id = $1, status = 'accepted', updated_at = NOW() 
		WHERE id = $2 AND status = 'requested'
	`, driverID, req.RideID)
	if err != nil {
		return 0, fmt.Errorf("failed to assign driver: %w", err)
	}

	rows, _ := res.RowsAffected()
	if rows == 0 {
		return 0, fmt.Errorf("ride already accepted or not in requested state")
	}

	return driverID, nil
}

// GetRideStatus fetches complete current operational state of a ride.
func (r *Repository) GetRideStatus(rideIDStr string) (RideStatusResult, error) {
	rideIDStr = strings.TrimSpace(rideIDStr)
	if _, err := strconv.Atoi(rideIDStr); err != nil {
		return RideStatusResult{}, sql.ErrNoRows
	}

	var res RideStatusResult
	var driverID sql.NullInt64
	var isPickedUp, isDropped sql.NullInt64
	var pickupOTP, paymentMethod, transactionID, upiID sql.NullString
	var pickupLat, pickupLng, dropLat, dropLng sql.NullFloat64
	var pickupAddress, dropAddress sql.NullString
	var distanceKm, estimatedFare sql.NullFloat64

	query := `
		SELECT
			status,
			driver_id,
			COALESCE(is_picked_up, 0),
			COALESCE(is_dropped, 0),
			pickup_otp,
			payment_method,
			transaction_id,
			upi_id,
			pickup_lat,
			pickup_lng,
			pickup_address,
			drop_lat,
			drop_lng,
			drop_address,
			distance_km,
			estimated_fare
		FROM rides
		WHERE id = $1
	`

	err := r.db.QueryRow(query, rideIDStr).Scan(
		&res.Status,
		&driverID,
		&isPickedUp,
		&isDropped,
		&pickupOTP,
		&paymentMethod,
		&transactionID,
		&upiID,
		&pickupLat,
		&pickupLng,
		&pickupAddress,
		&dropLat,
		&dropLng,
		&dropAddress,
		&distanceKm,
		&estimatedFare,
	)
	if err != nil {
		return RideStatusResult{}, err
	}

	res.IsPickedUp = isPickedUp.Int64 > 0
	res.IsDropped = isDropped.Int64 > 0

	if driverID.Valid {
		res.DriverID = driverID.Int64
		res.DriverIDValid = true
	}
	if pickupOTP.Valid {
		res.PickupOTP = pickupOTP.String
		res.PickupOTPValid = true
	}
	if paymentMethod.Valid {
		res.PaymentMethod = paymentMethod.String
		res.PaymentMethodValid = true
	}
	if transactionID.Valid {
		res.TransactionID = transactionID.String
		res.TransactionIDValid = true
	}
	if upiID.Valid {
		res.UpiID = upiID.String
		res.UpiIDValid = true
	}
	if pickupLat.Valid {
		res.PickupLat = pickupLat.Float64
		res.PickupLatValid = true
	}
	if pickupLng.Valid {
		res.PickupLng = pickupLng.Float64
		res.PickupLngValid = true
	}
	if pickupAddress.Valid {
		res.PickupAddress = pickupAddress.String
		res.PickupAddressValid = true
	}
	if dropLat.Valid {
		res.DropLat = dropLat.Float64
		res.DropLatValid = true
	}
	if dropLng.Valid {
		res.DropLng = dropLng.Float64
		res.DropLngValid = true
	}
	if dropAddress.Valid {
		res.DropAddress = dropAddress.String
		res.DropAddressValid = true
	}
	if distanceKm.Valid {
		res.DistanceKm = distanceKm.Float64
		res.DistanceKmValid = true
	}
	if estimatedFare.Valid {
		res.EstimatedFare = estimatedFare.Float64
		res.EstimatedFareValid = true
	}

	// Fetch driver details if assigned
	if res.DriverIDValid {
		var phone, name sql.NullString
		var rating sql.NullFloat64
		_ = r.db.QueryRow("SELECT phone, full_name, rating FROM drivers WHERE id = $1", res.DriverID).
			Scan(&phone, &name, &rating)
		if phone.Valid {
			res.DriverPhone = phone.String
		}
		if name.Valid {
			res.DriverName = name.String
		}
		if rating.Valid {
			res.DriverRating = rating.Float64
			res.DriverRatingValid = true
		}

		var plate, model sql.NullString
		_ = r.db.QueryRow("SELECT plate_number, model FROM vehicles WHERE driver_id = $1 ORDER BY id DESC LIMIT 1", res.DriverID).
			Scan(&plate, &model)
		if plate.Valid {
			res.DriverPlateNumber = plate.String
			res.DriverPlateValid = true
		}
		if model.Valid {
			res.DriverVehicleModel = model.String
			res.DriverVehicleValid = true
		}

		var dLat, dLng sql.NullFloat64
		_ = r.db.QueryRow("SELECT latitude, longitude FROM driver_locations WHERE driver_id = $1", res.DriverID).
			Scan(&dLat, &dLng)
		if dLat.Valid {
			res.DriverLat = dLat.Float64
			res.DriverLatValid = true
		}
		if dLng.Valid {
			res.DriverLng = dLng.Float64
			res.DriverLngValid = true
		}
	}

	return res, nil
}

// GetRideForCancellation returns cancellation metadata.
func (r *Repository) GetRideForCancellation(id int) (RideCancelInfo, error) {
	var info RideCancelInfo
	err := r.db.QueryRow("SELECT customer_phone, status FROM rides WHERE id = $1", id).Scan(&info.CustomerPhone, &info.Status)
	return info, err
}

// CancelRide sets ride status to 'cancelled' if not already completed or cancelled.
func (r *Repository) CancelRide(id int) (int64, error) {
	res, err := r.db.Exec(`
		UPDATE rides 
		SET status = 'cancelled', updated_at = NOW() 
		WHERE id = $1 AND status NOT IN ('completed', 'cancelled')
	`, id)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// UpdateRidePayment records payment details for a ride.
func (r *Repository) UpdateRidePayment(req RidePaymentRequest) error {
	_, err := r.db.Exec(`
		UPDATE rides 
		SET payment_method = $1, transaction_id = $2, upi_id = $3, updated_at = NOW()
		WHERE id = $4
	`, req.PaymentMethod, req.TransactionID, req.UpiID, req.RideID)
	return err
}