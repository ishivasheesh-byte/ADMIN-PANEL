package coin

import "time"

// Account represents a customer's or driver's Coin account.
type Account struct {
	ID               int       `json:"id"`
	UserType         string    `json:"user_type"`
	UserID           int       `json:"user_id"`
	Balance          int       `json:"balance"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// Level represents a Coin level.
type Level struct {
	Name     string                 `json:"name"`
	MinCoins int                    `json:"min_coins"`
	MaxCoins *int                   `json:"max_coins,omitempty"`
	Benefits map[string]interface{} `json:"benefits"`
}

// Rule represents a configurable Coin reward rule.
type Rule struct {
	ID          int                    `json:"id"`
	UserType    string                 `json:"user_type"`
	RuleCode    string                 `json:"rule_code"`
	Name        string                 `json:"name"`
	EventType   string                 `json:"event_type"`
	RewardType  string                 `json:"reward_type"`
	CoinAmount  int                    `json:"coin_amount"`
	Conditions  map[string]interface{} `json:"conditions"`
	IsActive    bool                   `json:"is_active"`
}

// Transaction represents one immutable Coin ledger entry.
type Transaction struct {
	ID              int                    `json:"id"`
	AccountID       int                    `json:"account_id"`
	TransactionType string                 `json:"transaction_type"`
	Amount          int                    `json:"amount"`
	BalanceAfter    int                    `json:"balance_after"`
	Reason          string                 `json:"reason"`
	EventType       *string                `json:"event_type,omitempty"`
	ReferenceType   *string                `json:"reference_type,omitempty"`
	CreatedAt       time.Time              `json:"created_at"`
}

// Event represents a processed Coin event.
type Event struct {
	ID            int                    `json:"id"`
	EventID       string                 `json:"event_id"`
	EventType     string                 `json:"event_type"`
	UserType      string                 `json:"user_type"`
	UserID        int                    `json:"user_id"`
	ReferenceType *string                `json:"reference_type,omitempty"`
	ProcessedAt   *time.Time             `json:"processed_at,omitempty"`
	CreatedAt     time.Time              `json:"created_at"`
}

// Redemption represents a Coin redemption.
type Redemption struct {
	ID            int     `json:"id"`
	AccountID     int     `json:"account_id"`
	CoinsUsed     int     `json:"coins_used"`
	BenefitAmount float64 `json:"benefit_amount"`
	ReferenceType *string `json:"reference_type,omitempty"`
	Status        string  `json:"status"`
}

// FraudFlag represents suspicious Coin activity.
type FraudFlag struct {
	ID            int                    `json:"id"`
	AccountID     *int                   `json:"account_id,omitempty"`
	EventType     *string                `json:"event_type,omitempty"`
	Reason        string                 `json:"reason"`
	ReferenceID   *int                   `json:"reference_id,omitempty"`
	Status        string                 `json:"status"`
	Metadata      map[string]interface{} `json:"metadata"`
}
