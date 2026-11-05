package driver

// DriverRegistration holds data submitted during driver onboarding.
type DriverRegistration struct {
	Phone    string `json:"phone"`
	Name     string `json:"name"`
	Gender   string `json:"gender"`
	Email    string `json:"email"`
	DOB      string `json:"dob"`
	Aadhaar  string `json:"aadhaar_number"`
	PAN      string `json:"pan_number"`
	DlNumber string `json:"dl_number"`
	RcNumber string `json:"rc_number"`
}

// ActiveRide represents a trip available for driver pickup or currently active.
type ActiveRide struct {
	ID            int     `json:"id"`
	CustomerPhone string  `json:"customer_phone"`
	CustomerName  string  `json:"customer_name"`
	PickupLat     float64 `json:"pickup_lat"`
	PickupLng     float64 `json:"pickup_lng"`
	PickupAddress string  `json:"pickup_address"`
	DropLat       float64 `json:"drop_lat"`
	DropLng       float64 `json:"drop_lng"`
	DropAddress   string  `json:"drop_address"`
	VehicleType   string  `json:"vehicle_type"`
	DistanceKm    float64 `json:"distance_km"`
	EstimatedFare float64 `json:"estimated_fare"`
	Status        string  `json:"status"`
	DriverID      *int64  `json:"driver_id,omitempty"`
}

// DriverProfile encapsulates driver account and verification status.
type DriverProfile struct {
	ID              int     `json:"id"`
	Name            string  `json:"name"`
	Email           string  `json:"email"`
	Gender          string  `json:"gender"`
	Phone           string  `json:"phone"`
	Rating          float64 `json:"rating"`
	IsVerified      bool    `json:"is_verified"`
	ProfilePhotoURL string  `json:"profile_photo_url"`
	VehicleType     string  `json:"vehicle_type"`
	IsOnline        bool    `json:"is_online"`
	IsSuspended     bool    `json:"is_suspended"`
	KYCStatus       string  `json:"kyc_status"`
}

// DriverRideDetail represents full information about a specific ride for a driver.
type DriverRideDetail struct {
	ID            int     `json:"id"`
	CustomerPhone string  `json:"customer_phone"`
	CustomerName  string  `json:"customer_name"`
	PickupLat     float64 `json:"pickup_lat"`
	PickupLng     float64 `json:"pickup_lng"`
	PickupAddress string  `json:"pickup_address"`
	DropLat       float64 `json:"drop_lat"`
	DropLng       float64 `json:"drop_lng"`
	DropAddress   string  `json:"drop_address"`
	VehicleType   string  `json:"vehicle_type"`
	DistanceKm    float64 `json:"distance_km"`
	EstimatedFare float64 `json:"estimated_fare"`
	RideStatus    string  `json:"status"`
	IsPickedUp    int64   `json:"is_picked_up"`
	IsDropped     int64   `json:"is_dropped"`
	TransactionID string  `json:"transaction_id"`
	UPIID         string  `json:"upi_id"`
	PaymentMethod string  `json:"payment_method"`
}

// DriverOTPVerification contains outcome of driver OTP verification.
type DriverOTPVerification struct {
	DriverID   int    `json:"driver_id"`
	Gender     string `json:"gender"`
	Name       string `json:"name"`
	Email      string `json:"email"`
	IsExisting bool   `json:"is_existing"`
}
