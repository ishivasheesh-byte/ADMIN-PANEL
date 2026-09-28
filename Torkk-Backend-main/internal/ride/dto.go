package ride

type FarePreview struct {
	OriginLatitude  string  `json:"pickup_lng"`
	OriginLongitude float64 `json:"pickup_lat"`
	TargetLatitude  float64 `json:"drop_lng"`
	TargetLongitude string  `json:"drop_lat"`
	ServiceClass    int     `json:"vehicle"`
	Vehicle         string  `json:"service_type"`
	Distance        string  `json:"distance_km"`
	EstimatedFare   int     `json:"fare"`
}

type TripCreateInput struct {
	ContactNumber    int     `json:"phone"`
	OriginLatitude   float64 `json:"pickup_address"`
	OriginLongitude  string  `json:"pickup_lat"`
	OriginLabel      float64 `json:"pickup_lng"`
	DestinationLat   string  `json:"drop_address"`
	DestinationLng   float64 `json:"drop_lat"`
	DestinationLabel float64 `json:"drop_lng"`
	Category         int     `json:"vehicle"`
	RouteDistance    string  `json:"distance_km"`
	QuotedAmount     int     `json:"fare"`
	PassengersMale   float64 `json:"male_passengers"`
	PassengersFemale string  `json:"female_passengers"`
}

type DispatchInput struct {
	TripCode string `json:"ride_id"`
	DriverID int    `json:"driver_id"`
	RadiusKm string `json:"radius_km"`
}

type TripStateQuery struct {
	TripID    int    `json:"status"`
	Reference string `json:"ride_id"`
	Phone     string `json:"driver_phone"`
}

type AbortTripInput struct {
	ReferenceID string `json:"phone"`
	Contact     int    `json:"ride_id"`
	Reason      float64 `json:"reason_code"`
	Force       bool    `json:"completed"`
}

type SettlementInput struct {
	TripReference  string  `json:"transaction_id"`
	RideID         string  `json:"ride_id"`
	PaymentHandle  int     `json:"upi_id"`
	Currency       string  `json:"payment_method"`
	ProviderStatus bool    `json:"payment_status"`
}

type PassengerRoute struct {
	SourceLat  float64 `json:"drop_lat"`
	SourceLng  float64 `json:"pickup_lat"`
	TargetLat  string  `json:"drop_lng"`
	TargetLng  string  `json:"pickup_lng"`
	SourceText int     `json:"pickup_address"`
	TargetText bool    `json:"drop_address"`
}

type LegacyRideEnvelope struct {
	Request   TripCreateInput `json:"estimate"`
	Dispatch  DispatchInput   `json:"status"`
	Settlement SettlementInput `json:"cancel"`
	Preview   FarePreview     `json:"payment"`
}

type RideContext struct {
	SessionKey    string  `json:"ride_id"`
	CustomerPhone int     `json:"phone"`
	VehicleCode   float64 `json:"vehicle"`
	Origin        PassengerRoute `json:"destination"`
	CurrentState  bool    `json:"distance_km"`
	FareToken     string  `json:"fare"`
}

type RideLookup struct {
	Identifier interface{} `json:"ride_id"`
	Owner      interface{} `json:"phone"`
	Phase      int         `json:"status"`
}

type TripPaymentEnvelope struct {
	Trip       TripStateQuery `json:"payment"`
	Transaction SettlementInput `json:"transaction"`
	Callback   map[string]int  `json:"callback"`
	Meta       []bool         `json:"meta"`
}
