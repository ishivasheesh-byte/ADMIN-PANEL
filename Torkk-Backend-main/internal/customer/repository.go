package customer

import (
	"database/sql"
	"strings"
	"time"
)

// Repository handles database operations for customer features.
type Repository struct {
	conn *sql.DB
}

// CustomerStore alias for Repository.
type CustomerStore = Repository

// NewRepository creates a new customer repository.
func NewRepository(conn *sql.DB) *Repository {
	return &Repository{conn: conn}
}

// NewCustomerStore creates a new customer store.
func NewCustomerStore(conn *sql.DB) *CustomerStore {
	return NewRepository(conn)
}

// CreateSOSEvent logs an emergency alert in sos_events.
func (r *Repository) CreateSOSEvent(req SOSRequest) error {
	phone := strings.TrimSpace(req.Phone)
	_, err := r.conn.Exec(`
		INSERT INTO sos_events
			(ride_id, customer_phone, lat, lng)
		VALUES
			($1, $2, $3, $4)
	`,
		req.RideID,
		phone,
		req.Lat,
		req.Lng,
	)
	return err
}

// RecordEmergency is an alias for CreateSOSEvent.
func (r *Repository) RecordEmergency(req SOSRequest) error {
	return r.CreateSOSEvent(req)
}

// GetEmergencyContacts retrieves emergency contacts for customer.
func (r *Repository) GetEmergencyContacts(phone string) ([]Contact, error) {
	rows, err := r.conn.Query(`
		SELECT contact_name, contact_phone
		FROM emergency_contacts
		WHERE customer_phone = $1
	`, phone)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var contacts []Contact
	for rows.Next() {
		var c Contact
		if err := rows.Scan(&c.Name, &c.Phone); err != nil {
			continue
		}
		contacts = append(contacts, c)
	}
	if contacts == nil {
		contacts = []Contact{}
	}
	return contacts, rows.Err()
}

// LoadEmergencyDirectory is an alias for GetEmergencyContacts.
func (r *Repository) LoadEmergencyDirectory(phone string) ([]Contact, error) {
	return r.GetEmergencyContacts(phone)
}

// SaveEmergencyContacts saves emergency contacts for a customer.
func (r *Repository) SaveEmergencyContacts(owner string, contacts []Contact) error {
	tx, err := r.conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	_, err = tx.Exec("DELETE FROM emergency_contacts WHERE customer_phone = $1", owner)
	if err != nil {
		return err
	}

	for _, c := range contacts {
		_, err = tx.Exec(`
			INSERT INTO emergency_contacts (customer_phone, contact_name, contact_phone)
			VALUES ($1, $2, $3)
		`, owner, c.Name, c.Phone)
		if err != nil {
			return err
		}
	}

	return tx.Commit()
}

// SyncEmergencyDirectory is an alias for SaveEmergencyContacts.
func (r *Repository) SyncEmergencyDirectory(owner string, contacts []Contact) error {
	return r.SaveEmergencyContacts(owner, contacts)
}

// GetRideHistory retrieves past rides for a customer.
func (r *Repository) GetRideHistory(phone string) ([]RideHistoryItem, error) {
	rows, err := r.conn.Query(`
		SELECT id, pickup_address, drop_address, estimated_fare, status, created_at
		FROM rides
		WHERE customer_phone = $1
		ORDER BY created_at DESC
	`, phone)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var history []RideHistoryItem
	for rows.Next() {
		var item RideHistoryItem
		var pickup, drop, status sql.NullString
		var fare sql.NullFloat64
		var created time.Time

		if err := rows.Scan(&item.ID, &pickup, &drop, &fare, &status, &created); err != nil {
			continue
		}

		item.PickupAddress = pickup.String
		item.DropAddress = drop.String
		item.Fare = fare.Float64
		item.Status = status.String
		item.Date = created.Format(time.RFC3339)
		history = append(history, item)
	}
	if history == nil {
		history = []RideHistoryItem{}
	}
	return history, rows.Err()
}

// UpdateLocation updates customer current coordinates in users table.
func (r *Repository) UpdateLocation(req UpdateLocationRequest, phone string, updatedAt time.Time) error {
	var currentLat, currentLng sql.NullFloat64
	_ = r.conn.QueryRow(
		"SELECT current_latitude, current_longitude FROM users WHERE phone = $1",
		phone,
	).Scan(&currentLat, &currentLng)

	_, err := r.conn.Exec(`
		UPDATE users
		SET current_latitude = $1,
		    current_longitude = $2,
		    current_location_address = $3,
		    current_location_updated_at = $4
		WHERE phone = $5
	`,
		req.Latitude,
		req.Longitude,
		req.Address,
		updatedAt,
		phone,
	)
	return err
}