package auth

import (
	"database/sql"
	"time"
)

// Repository handles database operations for user authentication and profiles.
type Repository struct {
	db *sql.DB
}

// AccountRepository is an alias for backwards compatibility.
type AccountRepository = Repository

// NewRepository constructs a new auth Repository.
func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db}
}

// NewAccountRepository is an alias constructor.
func NewAccountRepository(db *sql.DB) *AccountRepository {
	return NewRepository(db)
}

// PhoneExists checks if a user is already registered with this phone number.
func (r *Repository) PhoneExists(phone string) (bool, error) {
	var exists bool
	query := "SELECT EXISTS(SELECT 1 FROM users WHERE phone = $1)"
	err := r.db.QueryRow(query, phone).Scan(&exists)
	return exists, err
}

// UserGender returns the registered gender of a user.
func (r *Repository) UserGender(phone string) (string, error) {
	var gender sql.NullString
	query := "SELECT COALESCE(gender, '') FROM users WHERE phone = $1 LIMIT 1"
	err := r.db.QueryRow(query, phone).Scan(&gender)
	if err != nil {
		return "", err
	}
	return gender.String, nil
}

func (r *Repository) GetUserIDByPhone(phone string) (int, error) {
	var id int
	err := r.db.QueryRow("SELECT id FROM users WHERE phone = $1", phone).Scan(&id)
	return id, err
}

// Register creates a new user profile record in the users table.
func (r *Repository) Register(name, phone, gender string, createdAt time.Time) error {
	query := `
		INSERT INTO users (phone, full_name, gender, created_at)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (phone) DO UPDATE SET
			full_name = EXCLUDED.full_name,
			gender = EXCLUDED.gender
	`
	_, err := r.db.Exec(query, phone, name, gender, createdAt)
	return err
}

// StoreOTP records or updates the OTP for a phone number in otp_storage.
func (r *Repository) StoreOTP(phone, code string, createdAt time.Time) error {
	query := `
		INSERT INTO otp_storage (phone, otp, created_at)
		VALUES ($1, $2, $3)
		ON CONFLICT (phone) DO UPDATE SET
			otp = EXCLUDED.otp,
			created_at = EXCLUDED.created_at
	`
	_, err := r.db.Exec(query, phone, code, createdAt)
	return err
}

// FindOTP retrieves the latest OTP and its creation timestamp for a phone number.
func (r *Repository) FindOTP(phone string) (StoredOTP, error) {
	var record StoredOTP
	var code string
	var createdAt time.Time

	query := "SELECT otp, created_at FROM otp_storage WHERE phone = $1"
	err := r.db.QueryRow(query, phone).Scan(&code, &createdAt)
	if err != nil {
		return StoredOTP{}, err
	}

	record.Code = code
	record.CreatedAt = createdAt
	return record, nil
}

// RegisteredUser checks if a profile with non-empty display name exists.
func (r *Repository) RegisteredUser(phone string) (bool, error) {
	var exists bool
	query := "SELECT EXISTS(SELECT 1 FROM users WHERE phone = $1 AND full_name IS NOT NULL AND full_name != '')"
	err := r.db.QueryRow(query, phone).Scan(&exists)
	return exists, err
}

// UserProfile returns profile fields for an existing user.
func (r *Repository) UserProfile(phone string) (UserProfile, error) {
	var profile UserProfile
	var name, gender, email sql.NullString

	query := "SELECT COALESCE(full_name, ''), COALESCE(gender, ''), COALESCE(email, '') FROM users WHERE phone = $1 LIMIT 1"
	err := r.db.QueryRow(query, phone).Scan(&name, &gender, &email)
	if err != nil {
		return UserProfile{}, err
	}

	profile.Name = name.String
	profile.Gender = gender.String
	profile.Email = email.String
	return profile, nil
}

// CreatePlaceholderUser inserts an initial placeholder user row during OTP verification.
func (r *Repository) CreatePlaceholderUser(phone, email, name string, createdAt time.Time) error {
	query := `
		INSERT INTO users (phone, full_name, email, created_at)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (phone) DO UPDATE SET
			email = COALESCE(NULLIF(EXCLUDED.email, ''), users.email)
	`
	_, err := r.db.Exec(query, phone, name, email, createdAt)
	return err
}

// UpsertAadhaar updates identity fields verified through Aadhaar.
func (r *Repository) UpsertAadhaar(details AadhaarDetails, createdAt time.Time) error {
	query := `
		UPDATE users
		SET
			aadhaar_number = $1,
			full_name = COALESCE(NULLIF($2, ''), full_name),
			dob = $3,
			gender = COALESCE(NULLIF($4, ''), gender),
			email = COALESCE(NULLIF($5, ''), email),
			aadhaar_photo_base64 = $6
		WHERE phone = $7
	`
	_, err := r.db.Exec(
		query,
		details.AadhaarNumber,
		details.FullName,
		details.DOB,
		details.Gender,
		details.Email,
		details.AadhaarPhotoBase64,
		details.Phone,
	)
	return err
}

// EnableBiometric sets has_biometric to true for a user.
func (r *Repository) EnableBiometric(phone, method string) (int64, error) {
	res, err := r.db.Exec(`
		UPDATE users
		SET has_biometric = TRUE, biometric_type = $2
		WHERE phone = $1
	`, phone, method)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
