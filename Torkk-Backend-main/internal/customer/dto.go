package customer

// SOSRequest payload for logging an emergency alert.
type SOSRequest struct {
	RideID *int    `json:"ride_id,omitempty"`
	Phone  string  `json:"phone"`
	Lat    float64 `json:"lat"`
	Lng    float64 `json:"lng"`
}

// SaveContactsRequest payload for saving emergency contacts.
type SaveContactsRequest struct {
	Phone    string    `json:"customer_phone"`
	Contacts []Contact `json:"contacts"`
}

// UpdateLocationRequest payload for saving customer current location ping.
type UpdateLocationRequest struct {
	Phone     string  `json:"phone"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	Address   string  `json:"address"`
}
