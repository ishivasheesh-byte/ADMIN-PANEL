package driver

import (
	"database/sql"
	"fmt"
	"math"
	"strings"
	"time"
)

// Repository manages database interactions for drivers.
type Repository struct {
	db *sql.DB
}

// DriverStore is an alias for Repository to maintain backward compatibility.
type DriverStore = Repository

// NewRepository creates a new driver repository.
func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db}
}

// NewDriverStore creates a new driver store (alias for NewRepository).
func NewDriverStore(db *sql.DB) *DriverStore {
	return NewRepository(db)
}

// UpsertDriver inserts or updates a driver record.
func (r *Repository) UpsertDriver(profile DriverRegistration) error {
	query := `
		INSERT INTO drivers (
			phone, full_name, gender, email, dob, aadhaar_number, pan_number,
			driving_licence_number, rc_number, is_verified, created_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, NOW())
		ON CONFLICT (phone) DO UPDATE SET
			full_name = EXCLUDED.full_name,
			gender = EXCLUDED.gender,
			email = EXCLUDED.email,
			dob = EXCLUDED.dob,
			aadhaar_number = EXCLUDED.aadhaar_number,
			pan_number = EXCLUDED.pan_number,
			driving_licence_number = EXCLUDED.driving_licence_number,
			rc_number = EXCLUDED.rc_number`

	_, err := r.db.Exec(
		query,
		profile.Phone,
		profile.Name,
		profile.Gender,
		profile.Email,
		nullableOptionalString(profile.DOB),
		profile.Aadhaar,
		nullableOptionalString(profile.PAN),
		profile.DlNumber,
		profile.RcNumber,
	)
	return err
}

func nullableOptionalString(value string) interface{} {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return strings.TrimSpace(value)
}

// SaveDriver is an alias for UpsertDriver.
func (r *Repository) SaveDriver(profile DriverRegistration) error {
	return r.UpsertDriver(profile)
}

// GetDriverID retrieves the driver ID by phone number.
func (r *Repository) GetDriverID(phone string) (int, error) {
	var id int
	err := r.db.QueryRow(
		"SELECT id FROM drivers WHERE phone = $1",
		phone,
	).Scan(&id)
	return id, err
}

// ResolveDriver is an alias for GetDriverID.
func (r *Repository) ResolveDriver(phone string) (int, error) {
	return r.GetDriverID(phone)
}

// FindDriverID is an alias for GetDriverID.
func (r *Repository) FindDriverID(phone string) (int, error) {
	return r.GetDriverID(phone)
}

// CreateDriverWallet ensures a wallet row exists for the driver.
func (r *Repository) CreateDriverWallet(driverID int) error {
	_, err := r.db.Exec(`
		INSERT INTO driver_wallets (driver_id, balance, total_earnings)
		VALUES ($1, 0.00, 0.00)
		ON CONFLICT (driver_id) DO NOTHING`,
		driverID,
	)
	return err
}

// EnsureWallet is an alias for CreateDriverWallet.
func (r *Repository) EnsureWallet(driverID int) error {
	return r.CreateDriverWallet(driverID)
}

// CheckPhone checks if a driver phone exists and returns existence and name.
func (r *Repository) CheckPhone(phone string) (bool, string, error) {
	var exists bool
	err := r.db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM drivers
			WHERE phone = $1
		)`,
		phone,
	).Scan(&exists)
	if err != nil {
		return false, "", err
	}

	var name string
	if exists {
		_ = r.db.QueryRow(
			"SELECT COALESCE(full_name, '') FROM drivers WHERE phone = $1",
			phone,
		).Scan(&name)
	}

	return exists, name, nil
}

// InspectPhone is an alias for CheckPhone.
func (r *Repository) InspectPhone(phone string) (bool, string, error) {
	return r.CheckPhone(phone)
}

// GetActiveRides fetches requested rides matching criteria.
func (r *Repository) GetActiveRides(area, driverPhone string) ([]ActiveRide, string, error) {
	var vehicle string
	if driverPhone != "" {
		_ = r.db.QueryRow(
			"SELECT COALESCE(vehicle_type, '') FROM drivers WHERE phone = $1",
			driverPhone,
		).Scan(&vehicle)
	}

	base := `
		SELECT r.id, r.customer_phone, COALESCE(u.full_name, ''),
		       r.pickup_lat, r.pickup_lng, COALESCE(r.pickup_address, ''),
		       r.drop_lat, r.drop_lng, COALESCE(r.drop_address, ''),
		       COALESCE(r.vehicle_type, ''), COALESCE(r.distance_km, 0), COALESCE(r.estimated_fare, 0),
		       r.status, r.driver_id
		FROM rides r
		LEFT JOIN users u ON r.customer_phone = u.phone
		WHERE r.status = 'requested' AND r.driver_id IS NULL`

	args := []interface{}{}
	if area != "" {
		base += " AND (r.pickup_address ILIKE $1 OR r.drop_address ILIKE $1)"
		args = append(args, "%"+area+"%")
	}

	base += " ORDER BY r.created_at ASC LIMIT 20"

	rows, err := r.db.Query(base, args...)
	if err != nil {
		return nil, vehicle, err
	}
	defer rows.Close()

	result := make([]ActiveRide, 0)
	for rows.Next() {
		var ride ActiveRide
		var customer, pickup, drop, vehicleType, status sql.NullString
		var pLat, pLng, dLat, dLng, distance, fare sql.NullFloat64
		var driverID sql.NullInt64

		if err := rows.Scan(
			&ride.ID,
			&ride.CustomerPhone,
			&customer,
			&pLat,
			&pLng,
			&pickup,
			&dLat,
			&dLng,
			&drop,
			&vehicleType,
			&distance,
			&fare,
			&status,
			&driverID,
		); err != nil {
			return nil, vehicle, err
		}

		ride.CustomerName = customer.String
		ride.PickupLat = pLat.Float64
		ride.PickupLng = pLng.Float64
		ride.PickupAddress = pickup.String
		ride.DropLat = dLat.Float64
		ride.DropLng = dLng.Float64
		ride.DropAddress = drop.String
		ride.VehicleType = vehicleType.String
		ride.DistanceKm = distance.Float64
		ride.EstimatedFare = fare.Float64
		ride.Status = status.String

		if driverID.Valid {
			val := driverID.Int64
			ride.DriverID = &val
		}

		result = append(result, ride)
	}

	return result, vehicle, rows.Err()
}

// LoadRidePool is an alias for GetActiveRides.
func (r *Repository) LoadRidePool(area, driverPhone string) ([]ActiveRide, string, error) {
	return r.GetActiveRides(area, driverPhone)
}

// GetDriverForRide returns driver ID and vehicle type.
func (r *Repository) GetDriverForRide(phone string) (int, string, error) {
	var id int
	var vehicle string
	err := r.db.QueryRow(
		"SELECT id, COALESCE(vehicle_type, '') FROM drivers WHERE phone = $1",
		phone,
	).Scan(&id, &vehicle)
	return id, vehicle, err
}

// DriverForRide is an alias for GetDriverForRide.
func (r *Repository) DriverForRide(phone string) (int, string, error) {
	return r.GetDriverForRide(phone)
}

// AcceptRide assigns a ride to a driver under a database transaction.
func (r *Repository) AcceptRide(rideID, driverID int, vehicle string, compatible func(string, string) bool) error {
	tx, err := r.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var status, rideVehicle string
	var owner sql.NullInt64

	err = tx.QueryRow(`
		SELECT status, driver_id, COALESCE(vehicle_type, '')
		FROM rides
		WHERE id = $1
		FOR UPDATE`,
		rideID,
	).Scan(&status, &owner, &rideVehicle)
	if err != nil {
		return fmt.Errorf("ride not found")
	}

	if status != "requested" || owner.Valid {
		return fmt.Errorf("ride already accepted")
	}

	if compatible != nil && !compatible(vehicle, rideVehicle) {
		return fmt.Errorf("vehicle type mismatch")
	}

	_, err = tx.Exec(
		`UPDATE rides SET driver_id = $1, status = 'accepted', updated_at = NOW() WHERE id = $2`,
		driverID,
		rideID,
	)
	if err != nil {
		return fmt.Errorf("failed to accept ride")
	}

	return tx.Commit()
}

// ClaimTrip is an alias for AcceptRide.
func (r *Repository) ClaimTrip(rideID, driverID int, vehicle string, compatible func(string, string) bool) error {
	return r.AcceptRide(rideID, driverID, vehicle, compatible)
}

// UpdateLocation stores or updates the driver's current coordinates.
func (r *Repository) UpdateLocation(driverID int, latitude, longitude float64) error {
	_, err := r.db.Exec(`
		INSERT INTO driver_locations (driver_id, latitude, longitude, updated_at)
		VALUES ($1, $2, $3, NOW())
		ON CONFLICT (driver_id)
		DO UPDATE SET
			latitude = EXCLUDED.latitude,
			longitude = EXCLUDED.longitude,
			updated_at = NOW()`,
		driverID,
		latitude,
		longitude,
	)
	return err
}

// RecordLocation is an alias for UpdateLocation.
func (r *Repository) RecordLocation(driverID int, latitude, longitude float64) error {
	return r.UpdateLocation(driverID, latitude, longitude)
}

// UpdateFCMToken stores FCM tokens for the driver.
func (r *Repository) UpdateFCMToken(phone, token, kind string) error {
	if kind == "driver" {
		_, _ = r.db.Exec(
			"UPDATE drivers SET fcm_token = $1 WHERE phone = $2",
			token,
			phone,
		)
	}

	_, err := r.db.Exec(`
		INSERT INTO fcm_tokens (phone, user_type, fcm_token, updated_at)
		VALUES ($1, $2, $3, NOW())
		ON CONFLICT (phone, user_type)
		DO UPDATE SET
			fcm_token = EXCLUDED.fcm_token,
			updated_at = NOW()`,
		phone,
		kind,
		token,
	)
	return err
}

// StorePushToken is an alias for UpdateFCMToken.
func (r *Repository) StorePushToken(phone, token, kind string) error {
	return r.UpdateFCMToken(phone, token, kind)
}

// SetOnlineStatus sets the driver's online/offline status.
func (r *Repository) SetOnlineStatus(phone string, online bool) error {
	_, err := r.db.Exec(
		"UPDATE drivers SET is_online = $1 WHERE phone = $2",
		online,
		phone,
	)
	return err
}

// ChangeAvailability is an alias for SetOnlineStatus.
func (r *Repository) ChangeAvailability(phone string, online bool) error {
	return r.SetOnlineStatus(phone, online)
}

// UpdateVehicleType sets the vehicle class for the driver.
func (r *Repository) UpdateVehicleType(phone, vehicle string) error {
	_, err := r.db.Exec(
		"UPDATE drivers SET vehicle_type = $1 WHERE phone = $2",
		vehicle,
		phone,
	)
	return err
}

// ChangeVehicle is an alias for UpdateVehicleType.
func (r *Repository) ChangeVehicle(phone, vehicle string) error {
	return r.UpdateVehicleType(phone, vehicle)
}

// UploadProfilePhoto updates the profile photo URL.
func (r *Repository) UploadProfilePhoto(phone, path string) error {
	_, err := r.db.Exec(
		"UPDATE drivers SET profile_photo_url = $1 WHERE phone = $2",
		path,
		phone,
	)
	return err
}

// AttachPhoto is an alias for UploadProfilePhoto.
func (r *Repository) AttachPhoto(phone, path string) error {
	return r.UploadProfilePhoto(phone, path)
}

// VerifyOTP verifies driver OTP against otp_storage.
func (r *Repository) VerifyOTP(phone, code string) (DriverOTPVerification, error) {
	var stored string
	var created time.Time

	if err := r.db.QueryRow(
		"SELECT otp, created_at FROM otp_storage WHERE phone = $1 ORDER BY created_at DESC LIMIT 1",
		phone,
	).Scan(&stored, &created); err != nil {
		return DriverOTPVerification{}, err
	}

	if stored != code || time.Since(created) >= 15*time.Minute {
		return DriverOTPVerification{}, fmt.Errorf("invalid or expired otp")
	}

	var result DriverOTPVerification
	_ = r.db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM drivers
			WHERE phone = $1
		)`,
		phone,
	).Scan(&result.IsExisting)

	if result.IsExisting {
		_ = r.db.QueryRow(`
			SELECT id, COALESCE(gender, ''), COALESCE(full_name, ''), COALESCE(email, '')
			FROM drivers
			WHERE phone = $1
			ORDER BY id DESC
			LIMIT 1`,
			phone,
		).Scan(
			&result.DriverID,
			&result.Gender,
			&result.Name,
			&result.Email,
		)
	} else {
		_ = r.db.QueryRow(`
			INSERT INTO drivers (phone, is_verified, created_at)
			VALUES ($1, true, NOW())
			RETURNING id`,
			phone,
		).Scan(&result.DriverID)
	}

	return result, nil
}

// SaveBankAccount consumes a fresh OTP and stores encrypted driver payout details.
func (r *Repository) SaveBankAccount(phone, otp string, account BankAccountSubmissionRequest, encryptedCiphertext, iv, authTag string) (int, error) {
	tx, err := r.db.Begin()
	if err != nil {
		return 0, fmt.Errorf("begin bank account update: %w", err)
	}
	defer tx.Rollback()

	var verifiedPhone string
	err = tx.QueryRow(`
		DELETE FROM otp_storage
		WHERE phone = $1 AND otp = $2 AND created_at >= NOW() - INTERVAL '15 minutes'
		RETURNING phone
	`, phone, otp).Scan(&verifiedPhone)
	if err != nil {
		return 0, fmt.Errorf("invalid or expired OTP")
	}

	var driverID int
	if err := tx.QueryRow(`SELECT id FROM drivers WHERE phone = $1 FOR UPDATE`, phone).Scan(&driverID); err != nil {
		return 0, fmt.Errorf("driver not found")
	}
	if err := upsertBankAccount(tx, driverID, account, encryptedCiphertext, iv, authTag); err != nil {
		return 0, fmt.Errorf("save bank account details: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("commit bank account details: %w", err)
	}
	return driverID, nil
}

// SaveBankAccountForDriver updates the authenticated driver's payout details.
func (r *Repository) SaveBankAccountForDriver(driverID int, account BankAccountSubmissionRequest, encryptedCiphertext, iv, authTag string) error {
	if driverID <= 0 {
		return fmt.Errorf("driver not found")
	}
	tx, err := r.db.Begin()
	if err != nil {
		return fmt.Errorf("begin bank account update: %w", err)
	}
	defer tx.Rollback()
	var lockedDriverID int
	if err := tx.QueryRow(`SELECT id FROM drivers WHERE id = $1 FOR UPDATE`, driverID).Scan(&lockedDriverID); err != nil {
		return fmt.Errorf("driver not found")
	}
	if err := upsertBankAccount(tx, lockedDriverID, account, encryptedCiphertext, iv, authTag); err != nil {
		return fmt.Errorf("save bank account details: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit bank account details: %w", err)
	}
	return nil
}

func upsertBankAccount(tx *sql.Tx, driverID int, account BankAccountSubmissionRequest, encryptedCiphertext, iv, authTag string) error {
	_, err := tx.Exec(`
		INSERT INTO driver_bank_accounts (
			driver_id, account_holder_name, bank_name, branch_name, account_number_ciphertext,
			account_number_iv, account_number_auth_tag, account_last4, ifsc_code,
			account_type, verification_status, created_at, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending', NOW(), NOW())
		ON CONFLICT (driver_id) DO UPDATE SET
			account_holder_name = EXCLUDED.account_holder_name,
			bank_name = EXCLUDED.bank_name,
			branch_name = EXCLUDED.branch_name,
			account_number_ciphertext = EXCLUDED.account_number_ciphertext,
			account_number_iv = EXCLUDED.account_number_iv,
			account_number_auth_tag = EXCLUDED.account_number_auth_tag,
			account_last4 = EXCLUDED.account_last4,
			ifsc_code = EXCLUDED.ifsc_code,
			account_type = EXCLUDED.account_type,
			verification_status = 'pending',
			verified_at = NULL,
			updated_at = NOW()
	`, driverID, account.AccountHolderName, nullableBankName(account.BankName), nullableBankName(account.BranchName),
		encryptedCiphertext, iv, authTag, account.AccountNumber[len(account.AccountNumber)-4:], account.IFSCCode, nullableAccountType(account.AccountType))
	return err
}

func nullableBankName(value string) interface{} {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return strings.TrimSpace(value)
}

func nullableAccountType(value string) interface{} {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return strings.TrimSpace(value)
}

// ConfirmDriverCode is an alias for VerifyOTP.
func (r *Repository) ConfirmDriverCode(phone, code string) (DriverOTPVerification, error) {
	return r.VerifyOTP(phone, code)
}

// StartRide marks a ride as in_progress when driver starts.
func (r *Repository) StartRide(rideID, driverID int) (bool, error) {
	res, err := r.db.Exec(`
		UPDATE rides
		SET status = 'in_progress', updated_at = NOW()
		WHERE id = $1
		  AND driver_id = $2
		  AND status = 'accepted'`,
		rideID,
		driverID,
	)
	if err != nil {
		return false, err
	}

	n, _ := res.RowsAffected()
	return n > 0, nil
}

// LaunchTrip is an alias for StartRide.
func (r *Repository) LaunchTrip(rideID, driverID int) (bool, error) {
	return r.StartRide(rideID, driverID)
}

// PickupCustomer verifies customer pickup OTP and starts the ride.
func (r *Repository) PickupCustomer(rideID, driverID int, otp string) (bool, error) {
	res, err := r.db.Exec(`
		UPDATE rides
		SET is_picked_up = 1, status = 'in_progress', updated_at = NOW()
		WHERE id = $1
		  AND driver_id = $2
		  AND pickup_otp = $3`,
		rideID,
		driverID,
		otp,
	)
	if err != nil {
		return false, err
	}

	n, _ := res.RowsAffected()
	return n > 0, nil
}

// ConfirmPassenger is an alias for PickupCustomer.
func (r *Repository) ConfirmPassenger(rideID, driverID int, otp string) (bool, error) {
	return r.PickupCustomer(rideID, driverID, otp)
}

// CompleteRide completes a ride and credits driver earnings atomically.
func (r *Repository) CompleteRide(rideID, driverID int, paymentMethod string) (float64, string, bool, error) {
	tx, err := r.db.Begin()
	if err != nil {
		return 0, "", false, err
	}
	defer tx.Rollback()

	var fare float64
	var status string

	if err := tx.QueryRow(`
		SELECT estimated_fare, status
		FROM rides
		WHERE id = $1 AND driver_id = $2`,
		rideID,
		driverID,
	).Scan(&fare, &status); err != nil {
		return 0, "", false, fmt.Errorf("ride not found")
	}

	if status == "completed" {
		return fare, paymentMethod, true, nil
	}

	earnings := roundCurrency(fare * 0.80)
	method := strings.TrimSpace(paymentMethod)
	if method == "" {
		method = "online"
	}

	_, err = tx.Exec(`
		UPDATE rides
		SET driver_earnings = $1,
		    payment_method = $2,
		    status = 'completed',
		    is_dropped = 1,
		    updated_at = NOW()
		WHERE id = $3`,
		earnings,
		method,
		rideID,
	)
	if err != nil {
		return 0, "", false, fmt.Errorf("failed to complete ride: %w", err)
	}

	_, err = tx.Exec(`
		INSERT INTO driver_wallets (driver_id, balance, total_earnings)
		VALUES ($1, $2, $2)
		ON CONFLICT (driver_id) DO UPDATE SET
			balance = driver_wallets.balance + EXCLUDED.balance,
			total_earnings = driver_wallets.total_earnings + EXCLUDED.total_earnings`,
		driverID,
		earnings,
	)
	if err != nil {
		return 0, "", false, fmt.Errorf("failed to update wallet: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return 0, "", false, err
	}

	return fare, method, false, nil
}

// SettleTrip is an alias for CompleteRide.
func (r *Repository) SettleTrip(rideID, driverID int, paymentMethod string) (float64, string, bool, error) {
	return r.CompleteRide(rideID, driverID, paymentMethod)
}

// ReachedDestination marks drop destination reached.
func (r *Repository) ReachedDestination(rideID int) error {
	_, err := r.db.Exec(`
		UPDATE rides
		SET is_dropped = 1,
		    updated_at = NOW()
		WHERE id = $1`,
		rideID,
	)
	return err
}

// ReachDestination is an alias for ReachedDestination.
func (r *Repository) ReachDestination(rideID int) error {
	return r.ReachedDestination(rideID)
}

// SetPaymentMethod updates ride payment mode.
func (r *Repository) SetPaymentMethod(rideID int, method string) error {
	_, err := r.db.Exec(`
		UPDATE rides
		SET payment_method = $1,
		    updated_at = NOW()
		WHERE id = $2`,
		method,
		rideID,
	)
	return err
}

// ChoosePayment is an alias for SetPaymentMethod.
func (r *Repository) ChoosePayment(rideID int, method string) error {
	return r.SetPaymentMethod(rideID, method)
}

// GetTripsHistory returns completed trips for driver.
func (r *Repository) GetTripsHistory(phone string) ([]map[string]interface{}, error) {
	driverID, err := r.GetDriverID(phone)
	if err != nil {
		return []map[string]interface{}{}, err
	}

	rows, err := r.db.Query(`
		SELECT r.id, COALESCE(r.pickup_address, ''), COALESCE(r.drop_address, ''),
		       COALESCE(r.estimated_fare, 0), COALESCE(r.driver_earnings, 0),
		       r.status, r.created_at, COALESCE(u.full_name, ''),
		       COALESCE(r.vehicle_type, ''), COALESCE(r.distance_km, 0)
		FROM rides r
		LEFT JOIN users u ON r.customer_phone = u.phone
		WHERE r.driver_id = $1
		ORDER BY r.created_at DESC
		LIMIT 50`,
		driverID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []map[string]interface{}{}
	for rows.Next() {
		var id int
		var pickup, drop, status, customer, vehicle sql.NullString
		var fare, earnings, distance sql.NullFloat64
		var created time.Time

		if err := rows.Scan(
			&id,
			&pickup,
			&drop,
			&fare,
			&earnings,
			&status,
			&created,
			&customer,
			&vehicle,
			&distance,
		); err != nil {
			continue
		}

		items = append(items, map[string]interface{}{
			"id":              id,
			"pickup_address":  pickup.String,
			"drop_address":    drop.String,
			"fare":            fare.Float64,
			"driver_earnings": earnings.Float64,
			"status":          status.String,
			"date":            created.Format(time.RFC3339),
			"customer_name":   customer.String,
			"vehicle_type":    vehicle.String,
			"distance_km":     distance.Float64,
		})
	}

	return items, rows.Err()
}

// TripArchive is an alias for GetTripsHistory.
func (r *Repository) TripArchive(phone string) ([]map[string]interface{}, error) {
	return r.GetTripsHistory(phone)
}

// GetEarningsSummary returns aggregate financial metrics for driver.
func (r *Repository) GetEarningsSummary(phone string) (map[string]interface{}, error) {
	driverID, err := r.GetDriverID(phone)
	if err != nil {
		return nil, err
	}

	var rating sql.NullFloat64
	_ = r.db.QueryRow(
		"SELECT rating FROM drivers WHERE id = $1",
		driverID,
	).Scan(&rating)

	var today, total, weekly float64
	var todayTrips, totalTrips int

	_ = r.db.QueryRow(`
		SELECT COALESCE(SUM(driver_earnings), 0), COUNT(*)
		FROM rides
		WHERE driver_id = $1
		  AND status = 'completed'
		  AND created_at >= CURRENT_DATE`,
		driverID,
	).Scan(&today, &todayTrips)

	_ = r.db.QueryRow(`
		SELECT COALESCE(SUM(driver_earnings), 0), COUNT(*)
		FROM rides
		WHERE driver_id = $1
		  AND status = 'completed'`,
		driverID,
	).Scan(&total, &totalTrips)

	_ = r.db.QueryRow(`
		SELECT COALESCE(SUM(driver_earnings), 0)
		FROM rides
		WHERE driver_id = $1
		  AND status = 'completed'
		  AND created_at >= CURRENT_DATE - INTERVAL '7 days'`,
		driverID,
	).Scan(&weekly)

	return map[string]interface{}{
		"today_earnings": today,
		"week_earnings":  weekly,
		"total_earnings": total,
		"today_trips":    todayTrips,
		"total_trips":    totalTrips,
		"rating":         rating.Float64,
	}, nil
}

// RevenueSummary is an alias for GetEarningsSummary.
func (r *Repository) RevenueSummary(phone string) (map[string]interface{}, error) {
	return r.GetEarningsSummary(phone)
}

// GetWalletBalance returns wallet balance and total earnings.
func (r *Repository) GetWalletBalance(phone string) (float64, float64, error) {
	id, err := r.GetDriverID(phone)
	if err != nil {
		return 0, 0, err
	}

	var balance, total sql.NullFloat64
	err = r.db.QueryRow(`
		SELECT balance, total_earnings
		FROM driver_wallets
		WHERE driver_id = $1`,
		id,
	).Scan(&balance, &total)

	if err == sql.ErrNoRows {
		_ = r.CreateDriverWallet(id)
		return 0, 0, nil
	}

	return balance.Float64, total.Float64, err
}

// WalletSnapshot is an alias for GetWalletBalance.
func (r *Repository) WalletSnapshot(phone string) (float64, float64, error) {
	return r.GetWalletBalance(phone)
}

// GetProfile retrieves driver profile info.
func (r *Repository) GetProfile(phone string) (DriverProfile, error) {
	var profile DriverProfile
	var name, email, gender, storedPhone, photo, vehicle, kyc sql.NullString
	var rating sql.NullFloat64
	var isVerified, isOnline, isSuspended sql.NullBool

	err := r.db.QueryRow(`
		SELECT id, full_name, email, gender, phone, rating,
		       is_verified, profile_photo_url, vehicle_type,
		       COALESCE(is_online, false), COALESCE(is_suspended, false),
		       COALESCE(kyc_status, 'pending')
		FROM drivers
		WHERE phone = $1
		LIMIT 1`,
		phone,
	).Scan(
		&profile.ID,
		&name,
		&email,
		&gender,
		&storedPhone,
		&rating,
		&isVerified,
		&photo,
		&vehicle,
		&isOnline,
		&isSuspended,
		&kyc,
	)
	if err != nil {
		return profile, err
	}

	profile.Name = name.String
	profile.Email = email.String
	profile.Gender = gender.String
	profile.Phone = storedPhone.String
	profile.Rating = rating.Float64
	profile.IsVerified = isVerified.Bool
	profile.ProfilePhotoURL = photo.String
	profile.VehicleType = vehicle.String
	profile.IsOnline = isOnline.Bool
	profile.IsSuspended = isSuspended.Bool
	profile.KYCStatus = kyc.String

	return profile, nil
}

// ProfileSnapshot is an alias for GetProfile.
func (r *Repository) ProfileSnapshot(phone string) (DriverProfile, error) {
	return r.GetProfile(phone)
}

// GetRideDetails returns comprehensive details of a single ride.
func (r *Repository) GetRideDetails(rideID string, driverID int) (DriverRideDetail, error) {
	var detail DriverRideDetail
	var customerPhone, pickup, drop, vehicle, status sql.NullString
	var pLat, pLng, dLat, dLng, distance, fare sql.NullFloat64
	var customerName, txn, upi, payment sql.NullString
	var picked, dropped sql.NullInt64

	err := r.db.QueryRow(`
		SELECT r.id, r.customer_phone, u.full_name,
		       r.pickup_lat, r.pickup_lng, r.pickup_address,
		       r.drop_lat, r.drop_lng, r.drop_address,
		       r.vehicle_type, r.distance_km, r.estimated_fare,
		       r.status, COALESCE(r.is_picked_up, 0),
		       COALESCE(r.is_dropped, 0),
		       r.transaction_id, r.upi_id, r.payment_method
		FROM rides r
		LEFT JOIN users u ON r.customer_phone = u.phone
		WHERE r.id::text = $1
		  AND r.driver_id = $2
		LIMIT 1`,
		rideID,
		driverID,
	).Scan(
		&detail.ID,
		&customerPhone,
		&customerName,
		&pLat,
		&pLng,
		&pickup,
		&dLat,
		&dLng,
		&drop,
		&vehicle,
		&distance,
		&fare,
		&status,
		&picked,
		&dropped,
		&txn,
		&upi,
		&payment,
	)
	if err != nil {
		return detail, err
	}

	detail.CustomerPhone = customerPhone.String
	detail.CustomerName = customerName.String
	detail.PickupLat = pLat.Float64
	detail.PickupLng = pLng.Float64
	detail.PickupAddress = pickup.String
	detail.DropLat = dLat.Float64
	detail.DropLng = dLng.Float64
	detail.DropAddress = drop.String
	detail.VehicleType = vehicle.String
	detail.DistanceKm = distance.Float64
	detail.EstimatedFare = fare.Float64
	detail.RideStatus = status.String
	detail.IsPickedUp = picked.Int64
	detail.IsDropped = dropped.Int64
	detail.TransactionID = txn.String
	detail.UPIID = upi.String
	detail.PaymentMethod = payment.String

	return detail, nil
}

// RideSnapshot is an alias for GetRideDetails.
func (r *Repository) RideSnapshot(rideID string, driverID int) (DriverRideDetail, error) {
	return r.GetRideDetails(rideID, driverID)
}

// SuspendDriver marks driver as suspended and offline.
func (r *Repository) SuspendDriver(driverID int, reason string) error {
	_, err := r.db.Exec(
		"UPDATE drivers SET is_online = false, is_suspended = true WHERE id = $1",
		driverID,
	)
	return err
}

// ActivateDriver lifts suspension on a driver.
func (r *Repository) ActivateDriver(driverID int) error {
	_, err := r.db.Exec(
		"UPDATE drivers SET is_suspended = false WHERE id = $1",
		driverID,
	)
	return err
}

// ForceOffline sets driver status to offline immediately.
func (r *Repository) ForceOffline(driverID int) error {
	_, err := r.db.Exec(
		"UPDATE drivers SET is_online = false WHERE id = $1",
		driverID,
	)
	return err
}

// UpdateKYCStatus updates driver KYC review status.
func (r *Repository) UpdateKYCStatus(driverID int, status string) error {
	_, err := r.db.Exec(`
		UPDATE drivers
		SET kyc_status = $1,
		    is_verified = ($1 = 'approved'),
		    updated_at = NOW()
		WHERE id = $2`,
		status,
		driverID,
	)
	return err
}

func roundCurrency(val float64) float64 {
	if math.IsNaN(val) {
		return 0
	}
	return math.Round(val*100) / 100
}
