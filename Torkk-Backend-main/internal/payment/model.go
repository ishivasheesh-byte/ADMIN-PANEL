package payment

// PaymentCreateOrderRequest payload for creating a Razorpay order.
type PaymentCreateOrderRequest struct {
	RideID int     `json:"ride_id"`
	Amount float64 `json:"amount"`
}

// RazorpayOrder represents order metadata returned by Razorpay.
type RazorpayOrder struct {
	ID       string `json:"id"`
	Amount   int64  `json:"amount"`
	Currency string `json:"currency"`
	Receipt  string `json:"receipt"`
	Status   string `json:"status"`
}

// PaymentVerifyRequest payload for verifying payment signature.
type PaymentVerifyRequest struct {
	RideID            int     `json:"ride_id"`
	Amount            float64 `json:"amount"`
	RazorpayOrderID   string  `json:"razorpay_order_id"`
	RazorpayPaymentID string  `json:"razorpay_payment_id"`
	RazorpaySignature string  `json:"razorpay_signature"`
}

// RefundRequest payload for initiating payment refund.
type RefundRequest struct {
	PaymentID string  `json:"payment_id"`
	Amount    float64 `json:"amount"`
	Reason    string  `json:"reason"`
}