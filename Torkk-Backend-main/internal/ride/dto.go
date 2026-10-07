package ride

// EstimateRequest is the input payload for calculating estimated ride distance and fare.
type EstimateRequest struct {
	PickupLat float64 `json:"pickup_lat"`
	PickupLng float64 `json:"pickup_lng"`
	DropLat   float64 `json:"drop_lat"`
	DropLng   float64 `json:"drop_lng"`
	Vehicle   string  `json:"vehicle"`
}

// EstimateResponse represents the estimated fare output.
type EstimateResponse struct {
	Status     string  `json:"status"`
	DistanceKm float64 `json:"distance_km"`
	Fare       float64 `json:"fare"`
	Vehicle    string  `json:"vehicle"`
}

// RideRequest is the payload to request a ride from customer app.
type RideRequest struct {
	Phone            string  `json:"phone"`
	PickupLat        float64 `json:"pickup_lat"`
	PickupLng        float64 `json:"pickup_lng"`
	PickupAddress    string  `json:"pickup_address"`
	DropLat          float64 `json:"drop_lat"`
	DropLng          float64 `json:"drop_lng"`
	DropAddress      string  `json:"drop_address"`
	Vehicle          string  `json:"vehicle"`
	DistanceKm       float64 `json:"distance_km"`
	Fare             float64 `json:"fare"`
	MalePassengers   int     `json:"male_passengers"`
	FemalePassengers int     `json:"female_passengers"`
}

// RideCreateResponse is the response returned upon ride creation.
type RideCreateResponse struct {
	Status    string `json:"status"`
	RideID    int    `json:"ride_id"`
	PickupOTP string `json:"pickup_otp"`
	Message   string `json:"message"`
}

// MatchRequest contains the ride ID to match a driver for.
type MatchRequest struct {
	RideID int `json:"ride_id"`
}

// MatchResponse returns driver assignment result.
type MatchResponse struct {
	Status   string `json:"status"`
	DriverID int    `json:"driver_id"`
	Message  string `json:"message"`
}

// StatusRequest is used to look up ride state.
type StatusRequest struct {
	RideID string `json:"ride_id"`
}

// RideCancelRequest contains ride ID and requesting customer's phone number.
type RideCancelRequest struct {
	RideID int    `json:"ride_id"`
	Phone  string `json:"phone"`
}

// RidePaymentRequest updates payment information for a ride.
type RidePaymentRequest struct {
	RideID        int    `json:"ride_id"`
	PaymentMethod string `json:"payment_method"`
	TransactionID string `json:"transaction_id"`
	UpiID         string `json:"upi_id"`
}
