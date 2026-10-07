package coin

import "time"

// Account represents a customer's or driver's Coin account.
type Account struct {
	ID               int       `json:"id"`
	UserType         string    `json:"user_type"`
	UserID           int       `json:"user_id"`
	Balance          int       `json:"balance"`
	LifetimeEarned   int       `json:"lifetime_earned"`
	LifetimeRedeemed int       `json:"lifetime_redeemed"`
	LevelID          *int      `json:"level_id,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// Level represents a Coin level tier.
type Level struct {
	ID       int                    `json:"id"`
	UserType string                 `json:"user_type"`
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
	TargetCount *int                   `json:"target_count,omitempty"`
	PeriodType  *string                `json:"period_type,omitempty"`
	Description *string                `json:"description,omitempty"`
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
	ReferenceID     *int                   `json:"reference_id,omitempty"`
	EventID         *string                `json:"event_id,omitempty"`
	Metadata        map[string]interface{} `json:"metadata,omitempty"`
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
	ReferenceID   *int                   `json:"reference_id,omitempty"`
	Status        string                 `json:"status"`
	Metadata      map[string]interface{} `json:"metadata,omitempty"`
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
	ReferenceID   *int    `json:"reference_id,omitempty"`
	Status        string  `json:"status"`
}

// FraudFlag represents suspicious Coin activity.
type FraudFlag struct {
	ID          int                    `json:"id"`
	AccountID   *int                   `json:"account_id,omitempty"`
	EventType   *string                `json:"event_type,omitempty"`
	Reason      string                 `json:"reason"`
	ReferenceID *int                   `json:"reference_id,omitempty"`
	Status      string                 `json:"status"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
}

// Reward represents a catalog reward available for redemption.
type Reward struct {
	ID          int                    `json:"id"`
	Code        string                 `json:"code"`
	Name        string                 `json:"name"`
	Description string                 `json:"description"`
	Audience    string                 `json:"audience"`
	CoinCost    int                    `json:"coin_cost"`
	Eligibility map[string]interface{} `json:"eligibility"`
	Status      string                 `json:"status"`
}

// MilestoneProgress represents milestone progress for customer or driver.
type MilestoneProgress struct {
	RuleCode     string `json:"rule_code"`
	Name         string `json:"name"`
	TargetCount  int    `json:"target_count"`
	CurrentCount int    `json:"current_count"`
	CoinsReward  int    `json:"coins_reward"`
	IsCompleted  bool   `json:"is_completed"`
}

// DriverMission represents a daily mission for a driver.
type DriverMission struct {
	ID          int    `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	TargetRides int    `json:"target_rides"`
	RidesDone   int    `json:"rides_done"`
	CoinReward  int    `json:"coin_reward"`
	Status      string `json:"status"`
}
