package coin

import "errors"

const (
	UserTypeCustomer = "customer"
	UserTypeDriver   = "driver"
)

var (
	ErrInvalidUserType            = errors.New("invalid coin user type")
	ErrInvalidUserID              = errors.New("invalid coin user id")
	ErrInvalidEventID             = errors.New("invalid coin event id")
	ErrInvalidEventType           = errors.New("invalid coin event type")
	ErrEventAlreadyProcessed      = errors.New("coin event already processed")
	ErrRuleNotFound               = errors.New("active coin rule not found")
	ErrUserNotFound               = errors.New("coin user not found")
	ErrAmbiguousUser              = errors.New("user_type is required when the phone belongs to a customer and a driver")
	ErrInvalidCoinsAmount         = errors.New("invalid redemption coin amount")
	ErrInvalidReference           = errors.New("invalid redemption reference")
	ErrRedemptionCustomerOnly     = errors.New("coin redemption is only available for customers")
	ErrRewardNotFound             = errors.New("reward not found or inactive")
	ErrRewardAudience             = errors.New("reward is not available to this user type")
	ErrRewardUnavailable          = errors.New("reward inventory is exhausted")
	ErrInsufficientCoinBalance    = errors.New("insufficient coin balance")
	ErrInactiveCoinAccount        = errors.New("coin account is not active")
	ErrRedemptionAlreadyProcessed = errors.New("coin redemption already processed")
)

// EventRequest is the payload to trigger a coin award.
type EventRequest struct {
	EventID       string                 `json:"event_id"`
	EventType     string                 `json:"event_type"`
	UserType      string                 `json:"user_type"`
	UserID        int                    `json:"user_id"`
	ReferenceType *string                `json:"reference_type,omitempty"`
	ReferenceID   *int                   `json:"reference_id,omitempty"`
	Metadata      map[string]interface{} `json:"metadata,omitempty"`
}

// EventResult contains the output of a coin event processing.
type EventResult struct {
	EventID      string       `json:"event_id"`
	EventType    string       `json:"event_type"`
	UserType     string       `json:"user_type"`
	UserID       int          `json:"user_id"`
	RuleCode     string       `json:"rule_code"`
	CoinsAwarded int          `json:"coins_awarded"`
	NewBalance   int          `json:"new_balance"`
	Level        *Level       `json:"level,omitempty"`
	Transaction  *Transaction `json:"transaction,omitempty"`
}

// RedemptionResult is returned after coin redemption.
type RedemptionResult struct {
	TransactionID int     `json:"transaction_id"`
	CoinsUsed     int     `json:"coins_used"`
	BenefitAmount float64 `json:"benefit_amount"`
	NewBalance    int     `json:"new_balance"`
	Level         *Level  `json:"level,omitempty"`
	ReferenceType string  `json:"reference_type"`
	ReferenceID   int     `json:"reference_id"`
	EventID       string  `json:"event_id"`
	VoucherCode   string  `json:"voucher_code,omitempty"`
}

// CoinAccountResponse represents the Coin account data exposed by the API.
type CoinAccountResponse struct {
	Balance        int               `json:"balance"`
	LifetimeEarned int               `json:"lifetime_earned"`
	Level          CoinLevelResponse `json:"level"`
}

// CoinLevelResponse represents the level information exposed by the API.
type CoinLevelResponse struct {
	Name string `json:"name"`
}

// CoinTransactionResponse represents a Coin transaction exposed by the API.
type CoinTransactionResponse struct {
	ID              int    `json:"id"`
	TransactionType string `json:"transaction_type"`
	Amount          int    `json:"amount"`
	BalanceAfter    int    `json:"balance_after"`
	Reason          string `json:"reason"`
	CreatedAt       string `json:"created_at"`
}
