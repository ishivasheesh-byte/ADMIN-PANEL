package coin

// CoinAccountResponse represents the Coin account data exposed by the API.
type CoinAccountResponse struct {
	Balance          int               `json:"balance"`
	LifetimeEarned   int               `json:"lifetime_earned"`
	Level            CoinLevelResponse `json:"level"`
}

// CoinLevelResponse represents the level information exposed by the API.
type CoinLevelResponse struct {
	Name     string `json:"name"`
}

// GetCoinAccountResponse represents the standard response for
// the Coin account endpoint.
type GetCoinAccountResponse struct {
	Status string              `json:"status"`
}

// CoinTransactionResponse represents a Coin transaction exposed by the API.
type CoinTransactionResponse struct {
	ID              int                    `json:"id"`
	TransactionType string                 `json:"transaction_type"`
	Amount          int                    `json:"amount"`
	BalanceAfter    int                    `json:"balance_after"`
	Reason          string                 `json:"reason"`
	CreatedAt       string                 `json:"created_at"`
}

// GetCoinHistoryResponse represents the Coin transaction history response.
type GetCoinHistoryResponse struct {
	Status       string                    `json:"status"`
	Transactions []CoinTransactionResponse `json:"transactions"`
}

type RedeemCoinsRequest struct {
	Phone         string `json:"phone"`
	Coins         int    `json:"coins"`
}

type RedeemCoinsResponse struct {
	Status  string            `json:"status"`
	Message string            `json:"message"`
	Data    *RedemptionResult `json:"data,omitempty"`
}

// CoinRewardResponse represents a backend-configured Coin reward rule.
type CoinRewardResponse struct {
	RuleCode    string                 `json:"rule_code"`
	Name        string                 `json:"name"`
	EventType   string                 `json:"event_type"`
	Conditions  map[string]interface{} `json:"conditions"`
}

// GetCoinRewardsResponse represents the Coin rewards API response.
type GetCoinRewardsResponse struct {
	Status  string               `json:"status"`
	Rewards []CoinRewardResponse `json:"rewards"`
}

// CoinMilestoneProgress represents customer progress toward a Coin milestone.
type CoinMilestoneProgress struct {
	RuleCode  string `json:"rule_code"`
	Name      string `json:"name"`
	Current   int    `json:"current"`
	Target    int    `json:"target"`
	Reward    int    `json:"reward"`
	Completed bool   `json:"completed"`
}

// GetCoinMilestonesResponse represents the customer milestone API response.
type GetCoinMilestonesResponse struct {
	Status     string                  `json:"status"`
	Milestones []CoinMilestoneProgress `json:"milestones"`
}

// DriverMissionProgress represents driver progress toward a configured Coin mission.
type DriverMissionProgress struct {
	RuleCode  string `json:"rule_code"`
	Name      string `json:"name"`
	Completed bool   `json:"completed"`
}

// GetDriverMissionsResponse represents the driver missions API response.
type GetDriverMissionsResponse struct {
	Status   string                  `json:"status"`
	Missions []DriverMissionProgress `json:"missions"`
}
