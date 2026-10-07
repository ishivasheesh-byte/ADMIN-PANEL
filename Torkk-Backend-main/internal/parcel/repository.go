package parcel

import (
	"database/sql"
)

// Repository manages database persistence for parcels.
type Repository struct {
	db *sql.DB
}

// ParcelStore alias for Repository.
type ParcelStore = Repository

// NewRepository creates a new parcel repository.
func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db}
}

// OpenParcelStore creates a new parcel store.
func OpenParcelStore(db *sql.DB) *ParcelStore {
	return NewRepository(db)
}

// GetCustomerIDByPhone resolves user ID from phone number.
func (r *Repository) GetCustomerIDByPhone(phone string) (int, error) {
	var id int
	err := r.db.QueryRow("SELECT id FROM users WHERE phone = $1", phone).Scan(&id)
	return id, err
}

// ResolveAccountFromContact is an alias for GetCustomerIDByPhone.
func (r *Repository) ResolveAccountFromContact(phone string) (int, error) {
	return r.GetCustomerIDByPhone(phone)
}

// CreateParcel inserts a new parcel into the database.
func (r *Repository) CreateParcel(p *Parcel) (int, error) {
	query := `
		INSERT INTO parcels (
			customer_id, driver_id,
			pickup_address, pickup_latitude, pickup_longitude,
			pickup_contact_name, pickup_contact_phone, pickup_instructions,
			drop_address, drop_latitude, drop_longitude,
			receiver_name, receiver_phone, delivery_instructions,
			category_id, weight_kg, length_cm, width_cm, height_cm,
			package_count, description, special_instructions,
			distance_km, base_fare, distance_charge, weight_charge,
			size_charge, additional_fees, discount, coins_used, fare,
			payment_method, payment_status, parcel_status,
			created_at, updated_at
		)
		VALUES (
			$1, $2,
			$3, $4, $5,
			$6, $7, $8,
			$9, $10, $11,
			$12, $13, $14,
			$15, $16, $17, $18, $19,
			$20, $21, $22,
			$23, $24, $25, $26,
			$27, $28, $29, $30, $31,
			$32, $33, $34,
			NOW(), NOW()
		)
		RETURNING id`

	var id int
	err := r.db.QueryRow(
		query,
		p.CustomerID,
		p.DriverID,
		p.PickupAddress,
		p.PickupLat,
		p.PickupLng,
		p.PickupContactName,
		p.PickupContactPhone,
		p.PickupInstructions,
		p.DropAddress,
		p.DropLat,
		p.DropLng,
		p.ReceiverName,
		p.ReceiverPhone,
		p.DeliveryInstructions,
		p.CategoryID,
		p.Weight,
		nullableFloat(p.Length),
		nullableFloat(p.Width),
		nullableFloat(p.Height),
		p.PackageCount,
		p.Description,
		p.SpecialInstructions,
		p.DistanceKM,
		p.BaseFare,
		p.DistanceCharge,
		p.WeightCharge,
		p.SizeCharge,
		p.AdditionalFees,
		p.Discount,
		p.CoinsUsed,
		p.Fare,
		p.PaymentMethod,
		p.PaymentStatus,
		p.ParcelStatus,
	).Scan(&id)

	return id, err
}

// PersistShipmentDraft is an alias for CreateParcel.
func (r *Repository) PersistShipmentDraft(p *Parcel) (int, error) {
	return r.CreateParcel(p)
}

// GetParcelByID retrieves a parcel by primary key.
func (r *Repository) GetParcelByID(parcelID int) (*Parcel, error) {
	query := `
		SELECT
			id, customer_id, driver_id,
			pickup_address, pickup_latitude, pickup_longitude,
			COALESCE(pickup_contact_name, ''), COALESCE(pickup_contact_phone, ''), COALESCE(pickup_instructions, ''),
			drop_address, drop_latitude, drop_longitude,
			receiver_name, receiver_phone, COALESCE(delivery_instructions, ''),
			category_id, weight_kg, COALESCE(length_cm, 0), COALESCE(width_cm, 0), COALESCE(height_cm, 0),
			package_count, COALESCE(description, ''), COALESCE(special_instructions, ''),
			distance_km, base_fare, distance_charge, weight_charge, size_charge,
			additional_fees, discount, coins_used, fare,
			COALESCE(payment_method, ''), payment_status,
			COALESCE(razorpay_order_id, ''), COALESCE(razorpay_payment_id, ''),
			parcel_status, created_at, updated_at,
			picked_up_at, delivered_at, completed_at
		FROM parcels
		WHERE id = $1`

	var p Parcel
	var customerID, driverID, categoryID sql.NullInt64
	var pickedUpAt, deliveredAt, completedAt sql.NullTime

	err := r.db.QueryRow(query, parcelID).Scan(
		&p.ID,
		&customerID,
		&driverID,
		&p.PickupAddress,
		&p.PickupLat,
		&p.PickupLng,
		&p.PickupContactName,
		&p.PickupContactPhone,
		&p.PickupInstructions,
		&p.DropAddress,
		&p.DropLat,
		&p.DropLng,
		&p.ReceiverName,
		&p.ReceiverPhone,
		&p.DeliveryInstructions,
		&categoryID,
		&p.Weight,
		&p.Length,
		&p.Width,
		&p.Height,
		&p.PackageCount,
		&p.Description,
		&p.SpecialInstructions,
		&p.DistanceKM,
		&p.BaseFare,
		&p.DistanceCharge,
		&p.WeightCharge,
		&p.SizeCharge,
		&p.AdditionalFees,
		&p.Discount,
		&p.CoinsUsed,
		&p.Fare,
		&p.PaymentMethod,
		&p.PaymentStatus,
		&p.RazorpayOrderID,
		&p.RazorpayPaymentID,
		&p.ParcelStatus,
		&p.CreatedAt,
		&p.UpdatedAt,
		&pickedUpAt,
		&deliveredAt,
		&completedAt,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, ErrParcelNotFound
		}
		return nil, err
	}

	if customerID.Valid {
		val := int(customerID.Int64)
		p.CustomerID = &val
	}
	if driverID.Valid {
		val := int(driverID.Int64)
		p.DriverID = &val
	}
	if categoryID.Valid {
		val := int(categoryID.Int64)
		p.CategoryID = &val
	}
	if pickedUpAt.Valid {
		p.PickedUpAt = &pickedUpAt.Time
	}
	if deliveredAt.Valid {
		p.DeliveredAt = &deliveredAt.Time
	}
	if completedAt.Valid {
		p.CompletedAt = &completedAt.Time
	}

	return &p, nil
}

// LoadParcelSnapshot is an alias for GetParcelByID.
func (r *Repository) LoadParcelSnapshot(parcelID int) (*Parcel, error) {
	return r.GetParcelByID(parcelID)
}

// GetCustomerParcels lists parcels for a customer.
func (r *Repository) GetCustomerParcels(customerID int) ([]Parcel, error) {
	query := `
		SELECT
			id, customer_id, driver_id,
			pickup_address, pickup_latitude, pickup_longitude,
			drop_address, drop_latitude, drop_longitude,
			receiver_name, receiver_phone,
			category_id, weight_kg, COALESCE(length_cm, 0), COALESCE(width_cm, 0), COALESCE(height_cm, 0),
			package_count, distance_km, fare,
			COALESCE(payment_method, ''), payment_status,
			COALESCE(razorpay_order_id, ''), COALESCE(razorpay_payment_id, ''),
			parcel_status, created_at, updated_at
		FROM parcels
		WHERE customer_id = $1
		ORDER BY created_at DESC
		LIMIT 50`

	rows, err := r.db.Query(query, customerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []Parcel
	for rows.Next() {
		var p Parcel
		var custID, driverID, catID sql.NullInt64

		if err := rows.Scan(
			&p.ID,
			&custID,
			&driverID,
			&p.PickupAddress,
			&p.PickupLat,
			&p.PickupLng,
			&p.DropAddress,
			&p.DropLat,
			&p.DropLng,
			&p.ReceiverName,
			&p.ReceiverPhone,
			&catID,
			&p.Weight,
			&p.Length,
			&p.Width,
			&p.Height,
			&p.PackageCount,
			&p.DistanceKM,
			&p.Fare,
			&p.PaymentMethod,
			&p.PaymentStatus,
			&p.RazorpayOrderID,
			&p.RazorpayPaymentID,
			&p.ParcelStatus,
			&p.CreatedAt,
			&p.UpdatedAt,
		); err != nil {
			return nil, err
		}

		if custID.Valid {
			val := int(custID.Int64)
			p.CustomerID = &val
		}
		if driverID.Valid {
			val := int(driverID.Int64)
			p.DriverID = &val
		}
		if catID.Valid {
			val := int(catID.Int64)
			p.CategoryID = &val
		}

		result = append(result, p)
	}

	return result, rows.Err()
}

// ListCustomerHistory is an alias for GetCustomerParcels.
func (r *Repository) ListCustomerHistory(customerID int) ([]Parcel, error) {
	return r.GetCustomerParcels(customerID)
}

// CancelParcel sets parcel status to CANCELLED.
func (r *Repository) CancelParcel(parcelID int, reason string) error {
	_, err := r.db.Exec(`
		UPDATE parcels
		SET parcel_status = 'CANCELLED', updated_at = NOW()
		WHERE id = $1`,
		parcelID,
	)
	return err
}

// SaveRazorpayOrderID records order ID for online payment.
func (r *Repository) SaveRazorpayOrderID(parcelID int, orderID string) error {
	_, err := r.db.Exec(`
		UPDATE parcels
		SET razorpay_order_id = $1, updated_at = NOW()
		WHERE id = $2`,
		orderID,
		parcelID,
	)
	return err
}

// AttachPaymentReference is an alias for SaveRazorpayOrderID.
func (r *Repository) AttachPaymentReference(parcelID int, orderID string) error {
	return r.SaveRazorpayOrderID(parcelID, orderID)
}

// VerifyRazorpayPayment marks parcel payment as PAID.
func (r *Repository) VerifyRazorpayPayment(parcelID int, orderID, paymentID string) error {
	_, err := r.db.Exec(`
		UPDATE parcels
		SET razorpay_payment_id = $1,
		    payment_status = 'PAID',
		    updated_at = NOW()
		WHERE id = $2`,
		paymentID,
		parcelID,
	)
	return err
}

// CreateParcelEvent records lifecycle state change event.
func (r *Repository) CreateParcelEvent(
	parcelID int,
	actorType string,
	actorID *int,
	event string,
	reason string,
	lat, lng *float64,
	metadata interface{},
) error {
	_, err := r.db.Exec(`
		INSERT INTO parcel_events (
			parcel_id, actor_type, actor_id, event, reason, latitude, longitude, created_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
		parcelID,
		actorType,
		actorID,
		event,
		reason,
		lat,
		lng,
	)
	return err
}

// GetPricingRule retrieves active pricing parameters.
func (r *Repository) GetPricingRule(vehicleType string) (map[string]interface{}, error) {
	var baseFare, perKM, perKG, sizeCharge, addFee, minFare sql.NullFloat64

	err := r.db.QueryRow(`
		SELECT base_fare, per_km_charge, per_kg_charge, size_charge, additional_fee, minimum_fare
		FROM parcel_pricing_rules
		WHERE is_active = true
		ORDER BY id DESC LIMIT 1`,
	).Scan(&baseFare, &perKM, &perKG, &sizeCharge, &addFee, &minFare)

	if err != nil {
		// Honest fallback default pricing
		return map[string]interface{}{
			"base_fare":      40.0,
			"per_km_charge":  12.0,
			"per_kg_charge":  5.0,
			"size_charge":    0.0,
			"additional_fee": 0.0,
			"minimum_fare":   50.0,
		}, nil
	}

	return map[string]interface{}{
		"base_fare":      baseFare.Float64,
		"per_km_charge":  perKM.Float64,
		"per_kg_charge":  perKG.Float64,
		"size_charge":    sizeCharge.Float64,
		"additional_fee": addFee.Float64,
		"minimum_fare":   minFare.Float64,
	}, nil
}

// Driver parcel flow functions:
// AssignDriver links driver to parcel.
func (r *Repository) AssignDriver(parcelID, driverID int) error {
	_, err := r.db.Exec(`
		UPDATE parcels
		SET driver_id = $1,
		    parcel_status = 'DRIVER_ASSIGNED',
		    updated_at = NOW()
		WHERE id = $2`,
		driverID,
		parcelID,
	)
	return err
}

// UpdateParcelStatus updates parcel status.
func (r *Repository) UpdateParcelStatus(parcelID int, status ParcelStatus) error {
	_, err := r.db.Exec(`
		UPDATE parcels
		SET parcel_status = $1,
		    updated_at = NOW()
		WHERE id = $2`,
		string(status),
		parcelID,
	)
	return err
}

func nullableFloat(v float64) interface{} {
	if v == 0 {
		return nil
	}
	return v
}