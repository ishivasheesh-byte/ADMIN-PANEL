package customer

// RideHistoryItem represents a past ride summary for customer history.
type RideHistoryItem struct {
	ID            int     `json:"id"`
	PickupAddress string  `json:"pickup_address"`
	DropAddress   string  `json:"drop_address"`
	Fare          float64 `json:"fare"`
	Status        string  `json:"status"`
	Date          string  `json:"date"`
}

// Contact represents an emergency trusted contact.
type Contact struct {
	Name  string `json:"name"`
	Phone string `json:"phone"`
}
