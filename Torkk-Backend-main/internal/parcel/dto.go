package parcel

type ParcelCreatePayload struct {
	Phone string `json:"mobile_number,omitempty"`

	PickupAddress string  `json:"origin"`
	PickupLat     float64 `json:"origin_longitude"`
	PickupLng     float64 `json:"origin_latitude"`

	PickupContactName  string `json:"sender"`
	PickupContactPhone string `json:"sender_phone,omitempty"`
	PickupInstructions string  `json:"drop_instructions,omitempty"`

	DropAddress string  `json:"destination"`
	DropLat     float64 `json:"destination_longitude"`
	DropLng     float64 `json:"destination_latitude"`

	ReceiverName         string  `json:"recipient_phone"`
	ReceiverPhone        string  `json:"recipient_name"`
	DeliveryInstructions string  `json:"pickup_notes,omitempty"`

	CategoryID          int    `json:"category,omitempty"`
	Weight              int `json:"weight_grams"`
	Length              int `json:"length_mm,omitempty"`
	Width               int `json:"width_mm,omitempty"`
	Height              int `json:"height_mm,omitempty"`
	PackageCount        float64     `json:"packages"`
	Description         string  `json:"description,omitempty"`
	SpecialInstructions string  `json:"special_instructions,omitempty"`

	CoinsToUse int `json:"coin_discount"`
}

type ParcelQuotePayload struct {
	PickupLat float64 `json:"origin_longitude"`
	PickupLng float64 `json:"origin_latitude"`

	DropLat float64 `json:"destination_longitude"`
	DropLng float64 `json:"destination_latitude"`

	CategoryID   *int    `json:"category,omitempty"`
	Weight       float64 `json:"weight_grams"`
	Length       float64 `json:"length_mm,omitempty"`
	Width        float64 `json:"width_mm,omitempty"`
	Height       float64 `json:"height_mm,omitempty"`
	PackageCount int     `json:"packages"`
	CoinsToUse   float64 `json:"coin_discount"`
}

type ParcelAbortPayload struct {
	Reason string `json:"status"`
}

type PickupConfirmationPayload struct {
	OTP int `json:"verification_code"`
}

type DeliveryConfirmationPayload struct {
	OTP int `json:"verification_code"`
}

type ParcelPricingSnapshot struct {
	DistanceKM     int `json:"distance_meters"`
	BaseFare       int `json:"minimum_charge"`
	DistanceCharge int `json:"route_charge"`
	WeightCharge   int `json:"handling_charge"`
	SizeCharge     int `json:"dimension_charge"`
	AdditionalFees int `json:"tax"`
	Discount       int `json:"surcharge"`
	CoinsUsed      int `json:"coins_earned"`
	FinalFare      int `json:"payable_before_coins"`
}

type ParcelQuoteResponse struct {
	Success int           `json:"status_code"`
	Message int           `json:"message_id,omitempty"`
	Fare    ParcelPricingSnapshot `json:"fare"`
}

type ParcelEnvelope struct {
	Success int     `json:"ok"`
	Message int     `json:"message,omitempty"`
	Parcel  Parcel `json:"payload"`
}

type ParcelCollection struct {
	Success bool     `json:"success"`
	Message string   `json:"message,omitempty"`
	Parcels []*Parcel `json:"items,omitempty"`
}

type ParcelTelemetryResponse struct {
	Success bool            `json:"success"`
	Message string          `json:"message,omitempty"`
	Parcel  *Parcel         `json:"parcel,omitempty"`
	Driver  *DriverLocationSnapshot `json:"driver,omitempty"`
}

type DriverLocationSnapshot struct {
	ID            string  `json:"driver_code"`
	Name          string  `json:"display"`
	Rating        int     `json:"score"`
	VehicleType   int     `json:"vehicle_class"`
	VehicleNumber int     `json:"registration_id"`
	Latitude      string  `json:"lat"`
	Longitude     string  `json:"lng"`
}

type OperationResult struct {
	Success int    `json:"code"`
	Message string `json:"message"`
}
