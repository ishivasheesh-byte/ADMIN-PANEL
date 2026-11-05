package ride

// CreateRideResult represents the result of creating a new ride request.
type CreateRideResult struct {
	RideID     int     `json:"ride_id"`
	PickupOTP  string  `json:"pickup_otp"`
	Fare       float64 `json:"fare"`
	DistanceKm float64 `json:"distance_km"`
}

// MatchRideResult represents the result of matching a driver to a ride.
type MatchRideResult struct {
	DriverID int `json:"driver_id"`
}

// RideStatusResult represents the current operational state of a ride.
type RideStatusResult struct {
	Status             string  `json:"status"`
	DriverID           int64   `json:"driver_id,omitempty"`
	DriverIDValid      bool    `json:"driver_id_valid"`
	IsPickedUp         bool    `json:"is_picked_up"`
	IsDropped          bool    `json:"is_dropped"`
	PickupOTP          string  `json:"pickup_otp,omitempty"`
	PickupOTPValid     bool    `json:"pickup_otp_valid"`
	PaymentMethod      string  `json:"payment_method,omitempty"`
	PaymentMethodValid bool    `json:"payment_method_valid"`
	TransactionID      string  `json:"transaction_id,omitempty"`
	TransactionIDValid bool    `json:"transaction_id_valid"`
	UpiID              string  `json:"upi_id,omitempty"`
	UpiIDValid         bool    `json:"upi_id_valid"`
	PickupLat          float64 `json:"pickup_lat"`
	PickupLatValid     bool    `json:"pickup_lat_valid"`
	PickupLng          float64 `json:"pickup_lng"`
	PickupLngValid     bool    `json:"pickup_lng_valid"`
	PickupAddress      string  `json:"pickup_address,omitempty"`
	PickupAddressValid bool    `json:"pickup_address_valid"`
	DropLat            float64 `json:"drop_lat"`
	DropLatValid       bool    `json:"drop_lat_valid"`
	DropLng            float64 `json:"drop_lng"`
	DropLngValid       bool    `json:"drop_lng_valid"`
	DropAddress        string  `json:"drop_address,omitempty"`
	DropAddressValid   bool    `json:"drop_address_valid"`
	DistanceKm         float64 `json:"distance_km"`
	DistanceKmValid    bool    `json:"distance_km_valid"`
	EstimatedFare      float64 `json:"estimated_fare"`
	EstimatedFareValid bool    `json:"estimated_fare_valid"`
	DriverName         string  `json:"driver_name,omitempty"`
	DriverPhone        string  `json:"driver_phone,omitempty"`
	DriverRating       float64 `json:"driver_rating,omitempty"`
	DriverRatingValid  bool    `json:"driver_rating_valid"`
	DriverPlateNumber  string  `json:"driver_plate_number,omitempty"`
	DriverPlateValid   bool    `json:"driver_plate_valid"`
	DriverVehicleModel string  `json:"driver_vehicle_model,omitempty"`
	DriverVehicleValid bool    `json:"driver_vehicle_valid"`
	DriverLat          float64 `json:"driver_lat,omitempty"`
	DriverLatValid     bool    `json:"driver_lat_valid"`
	DriverLng          float64 `json:"driver_lng,omitempty"`
	DriverLngValid     bool    `json:"driver_lng_valid"`
}

// RideCancelInfo represents cancellation metadata for a ride.
type RideCancelInfo struct {
	CustomerPhone string `json:"customer_phone"`
	Status        string `json:"status"`
}
