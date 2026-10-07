package parcel

// EstimateParcelRequest payload for calculating fare quote.
type EstimateParcelRequest struct {
	PickupLat float64 `json:"pickup_lat"`
	PickupLng float64 `json:"pickup_lng"`

	DropLat float64 `json:"drop_lat"`
	DropLng float64 `json:"drop_lng"`

	CategoryID   *int    `json:"category_id,omitempty"`
	Weight       float64 `json:"weight_kg"`
	Length       float64 `json:"length_cm,omitempty"`
	Width        float64 `json:"width_cm,omitempty"`
	Height       float64 `json:"height_cm,omitempty"`
	PackageCount int     `json:"package_count"`
	CoinsToUse   float64 `json:"coins_to_use,omitempty"`
	Phone        string  `json:"phone,omitempty"`
}

// FareBreakdown represents complete itemized parcel delivery fare.
type FareBreakdown struct {
	DistanceKM     float64 `json:"distance_km"`
	BaseFare       float64 `json:"base_fare"`
	DistanceCharge float64 `json:"distance_charge"`
	WeightCharge   float64 `json:"weight_charge"`
	SizeCharge     float64 `json:"size_charge"`
	AdditionalFees float64 `json:"additional_fees"`
	Discount       float64 `json:"discount"`
	CoinsUsed      float64 `json:"coins_used"`
	FinalFare      float64 `json:"final_fare"`
}

// FareEstimateResponse response returned to customer.
type FareEstimateResponse struct {
	Success bool          `json:"success"`
	Message string        `json:"message,omitempty"`
	Fare    FareBreakdown `json:"fare"`
}

// CreateParcelRequest payload for submitting a parcel booking.
type CreateParcelRequest struct {
	Phone string `json:"phone,omitempty"`

	PickupAddress      string  `json:"pickup_address"`
	PickupLat          float64 `json:"pickup_lat"`
	PickupLng          float64 `json:"pickup_lng"`
	PickupContactName  string  `json:"pickup_contact_name,omitempty"`
	PickupContactPhone string  `json:"pickup_contact_phone,omitempty"`
	PickupInstructions string  `json:"pickup_instructions,omitempty"`

	DropAddress          string  `json:"drop_address"`
	DropLat              float64 `json:"drop_lat"`
	DropLng              float64 `json:"drop_lng"`
	ReceiverName         string  `json:"receiver_name"`
	ReceiverPhone        string  `json:"receiver_phone"`
	DeliveryInstructions string  `json:"delivery_instructions,omitempty"`

	CategoryID          *int    `json:"category_id,omitempty"`
	Weight              float64 `json:"weight_kg"`
	Length              float64 `json:"length_cm,omitempty"`
	Width               float64 `json:"width_cm,omitempty"`
	Height              float64 `json:"height_cm,omitempty"`
	PackageCount        int     `json:"package_count"`
	Description         string  `json:"description,omitempty"`
	SpecialInstructions string  `json:"special_instructions,omitempty"`

	CoinsToUse float64 `json:"coins_to_use,omitempty"`
}

// ParcelModifyRequest payload for cancellation or updates.
type ParcelModifyRequest struct {
	Reason string `json:"reason"`
}

// ParcelTrackingResponse response containing single parcel object.
type ParcelTrackingResponse struct {
	Success bool    `json:"success"`
	Message string  `json:"message,omitempty"`
	Parcel  *Parcel `json:"parcel"`
}

// ParcelHistoryResponse response containing customer parcel list.
type ParcelHistoryResponse struct {
	Success bool     `json:"success"`
	Message string   `json:"message,omitempty"`
	Parcels []Parcel `json:"parcels"`
}

// ParcelOperationResponse standard success/error confirmation.
type ParcelOperationResponse struct {
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
}

// DriverParcelActionRequest payload for driver acceptance/status update.
type DriverParcelActionRequest struct {
	DriverPhone string `json:"driver_phone"`
	OTP         string `json:"otp,omitempty"`
}
