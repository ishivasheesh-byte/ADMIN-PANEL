package parcel

import "time"

// ParcelStatus represents the lifecycle state of a parcel shipment.
type ParcelStatus string

const (
	ParcelStatusBooked               ParcelStatus = "BOOKED"
	ParcelStatusSearchingDriver      ParcelStatus = "SEARCHING_DRIVER"
	ParcelStatusDriverAssigned       ParcelStatus = "DRIVER_ASSIGNED"
	ParcelStatusDriverArriving       ParcelStatus = "DRIVER_ARRIVING"
	ParcelStatusPickupVerification   ParcelStatus = "PICKUP_VERIFICATION"
	ParcelStatusPickedUp             ParcelStatus = "PICKED_UP"
	ParcelStatusInTransit            ParcelStatus = "IN_TRANSIT"
	ParcelStatusArrivedAtDestination ParcelStatus = "ARRIVED_AT_DESTINATION"
	ParcelStatusDeliveryVerification ParcelStatus = "DELIVERY_VERIFICATION"
	ParcelStatusDelivered            ParcelStatus = "DELIVERED"
	ParcelStatusCompleted            ParcelStatus = "COMPLETED"
	ParcelStatusCancelled            ParcelStatus = "CANCELLED"
	ParcelStatusDeliveryFailed       ParcelStatus = "DELIVERY_FAILED"
	ParcelStatusReturnRequired       ParcelStatus = "RETURN_REQUIRED"
	ParcelStatusReturnInProgress     ParcelStatus = "RETURN_IN_PROGRESS"
	ParcelStatusReturned             ParcelStatus = "RETURNED"
	ParcelStatusDisputed             ParcelStatus = "DISPUTED"
)

// PaymentStatus represents payment status of the parcel delivery.
type PaymentStatus string

const (
	PaymentStatusPending  PaymentStatus = "PENDING"
	PaymentStatusPaid     PaymentStatus = "PAID"
	PaymentStatusFailed   PaymentStatus = "FAILED"
	PaymentStatusRefunded PaymentStatus = "REFUNDED"
)

// Parcel domain model for delivery shipments.
type Parcel struct {
	ID         int  `json:"id"`
	CustomerID *int `json:"customer_id,omitempty"`
	DriverID   *int `json:"driver_id,omitempty"`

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

	DistanceKM float64 `json:"distance_km"`

	BaseFare       float64 `json:"base_fare"`
	DistanceCharge float64 `json:"distance_charge"`
	WeightCharge   float64 `json:"weight_charge"`
	SizeCharge     float64 `json:"size_charge"`
	AdditionalFees float64 `json:"additional_fees"`
	Discount       float64 `json:"discount"`
	CoinsUsed      float64 `json:"coins_used"`
	Fare           float64 `json:"fare"`

	PaymentMethod     string        `json:"payment_method,omitempty"`
	PaymentStatus     PaymentStatus `json:"payment_status"`
	RazorpayOrderID   string        `json:"razorpay_order_id,omitempty"`
	RazorpayPaymentID string        `json:"razorpay_payment_id,omitempty"`
	ParcelStatus      ParcelStatus  `json:"status"`

	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
	PickedUpAt  *time.Time `json:"picked_up_at,omitempty"`
	DeliveredAt *time.Time `json:"delivered_at,omitempty"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

// ParcelEvent records state transitions and operational audits.
type ParcelEvent struct {
	ID        int       `json:"id"`
	ParcelID  int       `json:"parcel_id"`
	ActorType string    `json:"actor_type"`
	ActorID   *int      `json:"actor_id,omitempty"`
	Event     string    `json:"event"`
	Reason    string    `json:"reason,omitempty"`
	Latitude  *float64  `json:"latitude,omitempty"`
	Longitude *float64  `json:"longitude,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}
