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
	Status                 string                  `json:"status"`
	DistanceKm             float64                 `json:"distance_km"`
	Fare                   float64                 `json:"fare"`
	Vehicle                string                  `json:"vehicle"`
	Weather                WeatherSnapshot         `json:"weather"`
	FareAdjustment         FareAdjustment          `json:"fare_adjustment"`
	RecommendedVehicle     string                  `json:"recommended_vehicle"`
	VehicleRecommendations []VehicleRecommendation `json:"vehicle_recommendations"`
}

type WeatherSnapshot struct {
	Available         bool    `json:"available"`
	Provider          string  `json:"provider,omitempty"`
	Condition         string  `json:"condition"`
	RainLevel         string  `json:"rain_level"`
	RainMmPerHour     float64 `json:"rain_mm_per_hour"`
	PrecipitationProb int     `json:"precipitation_probability"`
	ForecastTime      string  `json:"forecast_time,omitempty"`
	TemperatureC      float64 `json:"temperature_c"`
	HumidityPercent   int     `json:"humidity_percent"`
	WindSpeedKmh      float64 `json:"wind_speed_kmh"`
	CurrentRainMm     float64 `json:"current_rain_mm"`
}

type FareAdjustment struct {
	Multiplier float64 `json:"multiplier"`
	Percent    int     `json:"percent"`
	Reason     string  `json:"reason"`
}

type VehicleRecommendation struct {
	VehicleType   string  `json:"vehicle_type"`
	EstimatedFare float64 `json:"estimated_fare"`
	Tag           string  `json:"tag"`
	Reason        string  `json:"reason"`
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
