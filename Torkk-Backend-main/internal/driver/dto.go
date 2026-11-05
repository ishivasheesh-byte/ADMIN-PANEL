package driver

// DriverRegisterRequest payload for driver onboarding.
type DriverRegisterRequest struct {
	Phone         string `json:"phone"`
	Name          string `json:"name"`
	Gender        string `json:"gender"`
	Email         string `json:"email"`
	DOB           string `json:"dob"`
	AadhaarNumber string `json:"aadhaar_number"`
	PANNumber     string `json:"pan_number"`
	DLNumber      string `json:"dl_number"`
	RCNumber      string `json:"rc_number"`
}

// DriverCheckPhoneRequest payload for checking if driver exists.
type DriverCheckPhoneRequest struct {
	Phone string `json:"phone"`
}

// DriverAcceptRideRequest payload for accepting an offered ride.
type DriverAcceptRideRequest struct {
	RideID      int    `json:"ride_id"`
	DriverPhone string `json:"driver_phone"`
}

// DriverUpdateLocationRequest payload for location ping.
type DriverUpdateLocationRequest struct {
	Phone     string  `json:"phone"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

// FCMTokenRequest payload for registering FCM push tokens.
type FCMTokenRequest struct {
	Phone    string `json:"phone"`
	FCMToken string `json:"fcm_token"`
	Type     string `json:"type"`
}

// OnlineStatusRequest payload for toggling online status.
type OnlineStatusRequest struct {
	Phone    string `json:"phone"`
	IsOnline bool   `json:"is_online"`
}

// UpdateVehicleTypeRequest payload for setting active vehicle class.
type UpdateVehicleTypeRequest struct {
	Phone       string `json:"phone"`
	VehicleType string `json:"vehicle_type"`
}

// VerifyOTPRequest payload for driver OTP check.
type VerifyOTPRequest struct {
	Phone string `json:"phone"`
	OTP   string `json:"otp"`
}

// BankAccountSubmissionRequest is submitted with a fresh phone OTP so payout
// details cannot be changed by callers who only know a driver's phone number.
type BankAccountSubmissionRequest struct {
	Phone             string `json:"phone"`
	OTP               string `json:"otp"`
	AccountHolderName string `json:"account_holder_name"`
	AccountNumber     string `json:"account_number"`
	BankName          string `json:"bank_name"`
	BranchName        string `json:"branch_name"`
	IFSCCode          string `json:"ifsc_code"`
	AccountType       string `json:"account_type"`
}

// RideActionRequest payload for generic driver ride actions.
type RideActionRequest struct {
	RideID      int    `json:"ride_id"`
	DriverPhone string `json:"driver_phone"`
}

// PickupRequest payload for customer pickup with OTP.
type PickupRequest struct {
	RideID      int    `json:"ride_id"`
	DriverPhone string `json:"driver_phone"`
	OTP         string `json:"otp"`
	PickupOTP   string `json:"pickup_otp"`
}

// CompleteRideRequest payload for ending trip and recording settlement.
type CompleteRideRequest struct {
	RideID        int    `json:"ride_id"`
	DriverPhone   string `json:"driver_phone"`
	PaymentMethod string `json:"payment_method"`
}

// SetPaymentMethodRequest payload for updating ride payment mode.
type SetPaymentMethodRequest struct {
	RideID        int    `json:"ride_id"`
	PaymentMethod string `json:"payment_method"`
}

// VerifyDocRequest payload for manual DL/RC verification requests.
type VerifyDocRequest struct {
	Phone      string `json:"phone"`
	DocumentNo string `json:"document_no"`
}
