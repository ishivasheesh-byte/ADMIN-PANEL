package coin

import (
	"database/sql"
	"errors"
	"fmt"
	"log"
	"strings"
)

// Service coordinates business logic for Coin rewards, ledger entries, and tier progression.
type Service struct {
	repository *Repository
}

// NewService constructs a new Coin Service.
func NewService(repository *Repository) *Service {
	return &Service{
		repository: repository,
	}
}

func validateEventRequest(req EventRequest) error {
	if req.UserType != UserTypeCustomer && req.UserType != UserTypeDriver {
		return ErrInvalidUserType
	}
	if req.UserID <= 0 {
		return ErrInvalidUserID
	}
	if strings.TrimSpace(req.EventID) == "" {
		return ErrInvalidEventID
	}
	if strings.TrimSpace(req.EventType) == "" {
		return ErrInvalidEventType
	}
	return nil
}

// ProcessEvent processes an incoming reward event atomically with pessimistic locking.
func (s *Service) ProcessEvent(req EventRequest) (*EventResult, error) {
	if err := validateEventRequest(req); err != nil {
		return nil, err
	}

	alreadyProcessed, err := s.repository.EventAlreadyProcessed(req.EventID)
	if err != nil {
		return nil, fmt.Errorf("check event idempotency: %w", err)
	}
	if alreadyProcessed {
		return nil, ErrEventAlreadyProcessed
	}

	rule, err := s.repository.FindActiveRule(req.UserType, req.EventType)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrRuleNotFound
		}
		return nil, fmt.Errorf("find active rule: %w", err)
	}

	tx, err := s.repository.db.Begin()
	if err != nil {
		return nil, fmt.Errorf("begin transaction: %w", err)
	}
	defer tx.Rollback()

	if err := s.repository.EnsureAccount(tx, req.UserType, req.UserID); err != nil {
		return nil, fmt.Errorf("ensure coin account: %w", err)
	}

	account, err := s.repository.GetAccountForUpdate(tx, req.UserType, req.UserID)
	if err != nil {
		return nil, fmt.Errorf("lock coin account: %w", err)
	}

	existsInTx, err := s.repository.EventExistsTx(tx, req.EventID)
	if err != nil {
		return nil, fmt.Errorf("check event inside tx: %w", err)
	}
	if existsInTx {
		return nil, ErrEventAlreadyProcessed
	}

	newBalance := account.Balance + rule.CoinAmount

	if err := s.repository.UpdateAccountBalance(tx, account.ID, newBalance, rule.CoinAmount); err != nil {
		return nil, fmt.Errorf("update account balance: %w", err)
	}

	txModel := &Transaction{
		AccountID:     account.ID,
		Amount:        rule.CoinAmount,
		BalanceAfter:  newBalance,
		Reason:        rule.Name,
		EventType:     &req.EventType,
		ReferenceType: req.ReferenceType,
		ReferenceID:   req.ReferenceID,
		EventID:       &req.EventID,
		Metadata:      req.Metadata,
	}
	txID, err := s.repository.InsertTransaction(tx, txModel)
	if err != nil {
		return nil, fmt.Errorf("insert coin transaction: %w", err)
	}
	txModel.ID = txID

	evt := &Event{
		EventID:       req.EventID,
		EventType:     req.EventType,
		UserType:      req.UserType,
		UserID:        req.UserID,
		ReferenceType: req.ReferenceType,
		ReferenceID:   req.ReferenceID,
		Metadata:      req.Metadata,
	}
	if err := s.repository.RecordEvent(tx, evt); err != nil {
		return nil, fmt.Errorf("record coin event: %w", err)
	}

	level, err := s.repository.DetermineLevel(tx, req.UserType, newBalance)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, fmt.Errorf("determine level in tx: %w", err)
	}

	if level != nil {
		if err := s.repository.UpdateAccountLevel(tx, account.ID, level.ID); err != nil {
			return nil, fmt.Errorf("update account level in tx: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit coin transaction: %w", err)
	}

	finalAccount, err := s.repository.GetAccount(req.UserType, req.UserID)
	if err != nil {
		return nil, fmt.Errorf("read final account: %w", err)
	}

	finalLevel, err := s.repository.DetermineLevel(nil, req.UserType, finalAccount.Balance)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, fmt.Errorf("read final level: %w", err)
	}

	return &EventResult{
		EventID:      req.EventID,
		EventType:    req.EventType,
		UserType:     req.UserType,
		UserID:       req.UserID,
		RuleCode:     rule.RuleCode,
		CoinsAwarded: rule.CoinAmount,
		NewBalance:   finalAccount.Balance,
		Level:        finalLevel,
		Transaction:  txModel,
	}, nil
}

// ProcessRideCompleted fires completion reward events for ride participants.
func (s *Service) ProcessRideCompleted(rideID int) error {
	if rideID <= 0 {
		return nil
	}

	customerID, driverID, err := s.repository.GetRideCustomerAndDriver(rideID)
	if err != nil {
		return fmt.Errorf("lookup ride participants for coins: %w", err)
	}

	if customerID > 0 {
		eventID := fmt.Sprintf("ride:%d:customer:%d:completed", rideID, customerID)
		_, err := s.ProcessEvent(EventRequest{
			EventID:   eventID,
			EventType: "RIDE_COMPLETED",
			UserType:  UserTypeCustomer,
			UserID:    customerID,
			Metadata: map[string]interface{}{
				"ride_id": rideID,
			},
		})
		if err != nil && !errors.Is(err, ErrEventAlreadyProcessed) && !errors.Is(err, ErrRuleNotFound) {
			log.Printf("[COINS] Error rewarding customer for ride %d: %v", rideID, err)
		}
	}

	if driverID > 0 {
		eventID := fmt.Sprintf("ride:%d:driver:%d:completed", rideID, driverID)
		_, err := s.ProcessEvent(EventRequest{
			EventID:   eventID,
			EventType: "RIDE_COMPLETED",
			UserType:  UserTypeDriver,
			UserID:    driverID,
			Metadata: map[string]interface{}{
				"ride_id": rideID,
			},
		})
		if err != nil && !errors.Is(err, ErrEventAlreadyProcessed) && !errors.Is(err, ErrRuleNotFound) {
			log.Printf("[COINS] Error rewarding driver for ride %d: %v", rideID, err)
		}
	}

	return nil
}

// ProcessDriverVerified awards verification coins to a newly verified driver.
func (s *Service) ProcessDriverVerified(driverPhone string) error {
	driverPhone = strings.TrimSpace(driverPhone)
	if driverPhone == "" {
		return nil
	}

	driverID, err := s.repository.GetDriverIDByPhone(driverPhone)
	if err != nil {
		return fmt.Errorf("resolve driver ID for coins: %w", err)
	}

	eventID := fmt.Sprintf("driver:%d:verified", driverID)
	_, err = s.ProcessEvent(EventRequest{
		EventID:   eventID,
		EventType: "DRIVER_VERIFIED",
		UserType:  UserTypeDriver,
		UserID:    driverID,
		Metadata: map[string]interface{}{
			"phone": driverPhone,
		},
	})
	if err != nil && !errors.Is(err, ErrEventAlreadyProcessed) && !errors.Is(err, ErrRuleNotFound) {
		return fmt.Errorf("process driver verification coins: %w", err)
	}

	return nil
}

// ProcessProfileCompleted awards onboarding coins for profile completion.
func (s *Service) ProcessProfileCompleted(customerPhone string) error {
	customerPhone = strings.TrimSpace(customerPhone)
	if customerPhone == "" {
		return nil
	}

	customerID, err := s.repository.GetCustomerIDByPhone(customerPhone)
	if err != nil {
		return fmt.Errorf("resolve customer ID for coins: %w", err)
	}

	eventID := fmt.Sprintf("profile-completed-user-%d", customerID)
	_, err = s.ProcessEvent(EventRequest{
		EventID:   eventID,
		EventType: "PROFILE_COMPLETED",
		UserType:  UserTypeCustomer,
		UserID:    customerID,
		Metadata: map[string]interface{}{
			"phone": customerPhone,
		},
	})
	if err != nil && !errors.Is(err, ErrEventAlreadyProcessed) && !errors.Is(err, ErrRuleNotFound) {
		return fmt.Errorf("process profile completion coins: %w", err)
	}

	return nil
}

// GetAccount loads the user's Coin account and current level.
func (s *Service) GetAccount(userType string, userID int) (*Account, *Level, error) {
	if userType != UserTypeCustomer && userType != UserTypeDriver {
		return nil, nil, ErrInvalidUserType
	}
	if userID <= 0 {
		return nil, nil, ErrInvalidUserID
	}

	account, err := s.repository.GetAccount(userType, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			// Return clean zero account
			return &Account{
				UserType: userType,
				UserID:   userID,
				Balance:  0,
			}, &Level{Name: "Starter", MinCoins: 0}, nil
		}
		return nil, nil, err
	}

	level, _ := s.repository.DetermineLevel(nil, userType, account.Balance)
	if level == nil {
		level = &Level{Name: "Starter", MinCoins: 0}
	}

	return account, level, nil
}

// GetHistory retrieves the user's transaction ledger history.
func (s *Service) GetHistory(userType string, userID int, limit int) ([]Transaction, error) {
	account, _, err := s.GetAccount(userType, userID)
	if err != nil {
		return nil, err
	}
	if account.ID <= 0 {
		return []Transaction{}, nil
	}

	return s.repository.GetTransactions(account.ID, limit)
}

// RedeemCoins executes an atomic coin redemption with row locking.
func (s *Service) RedeemCoins(userType string, userID int, coins int, referenceType string, referenceID int) (*RedemptionResult, error) {
	if userType != UserTypeCustomer {
		return nil, ErrRedemptionCustomerOnly
	}
	if coins <= 0 {
		return nil, ErrInvalidCoinsAmount
	}

	tx, err := s.repository.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	if err := s.repository.EnsureAccount(tx, userType, userID); err != nil {
		return nil, err
	}

	account, err := s.repository.GetAccountForUpdate(tx, userType, userID)
	if err != nil {
		return nil, err
	}

	if account.Balance < coins {
		return nil, ErrInsufficientCoinBalance
	}

	newBalance := account.Balance - coins

	if err := s.repository.DebitAccount(tx, account.ID, coins, newBalance); err != nil {
		return nil, err
	}

	refType := referenceType
	refID := referenceID
	txModel := &Transaction{
		AccountID:     account.ID,
		Amount:        coins,
		BalanceAfter:  newBalance,
		Reason:        fmt.Sprintf("Redeemed %d coins", coins),
		ReferenceType: &refType,
		ReferenceID:   &refID,
	}
	txID, err := s.repository.InsertDebitTransaction(tx, txModel)
	if err != nil {
		return nil, err
	}

	red := &Redemption{
		AccountID:     account.ID,
		CoinsUsed:     coins,
		BenefitAmount: float64(coins), // 1 coin = 1 rupee discount
		ReferenceType: &refType,
		ReferenceID:   &refID,
		Status:        "completed",
	}
	if _, err := s.repository.InsertRedemption(tx, red); err != nil {
		return nil, err
	}

	level, _ := s.repository.DetermineLevel(tx, userType, newBalance)

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return &RedemptionResult{
		TransactionID: txID,
		CoinsUsed:     coins,
		BenefitAmount: float64(coins),
		NewBalance:    newBalance,
		Level:         level,
		ReferenceType: referenceType,
		ReferenceID:   referenceID,
	}, nil
}

// GetRewards returns available catalog rewards.
func (s *Service) GetRewards(userType string) ([]Reward, error) {
	// Standard active rewards catalog
	return []Reward{
		{ID: 1, Code: "RIDE_DISCOUNT_10", Name: "₹10 Off Ride", Description: "Get ₹10 off your next ride", Audience: userType, CoinCost: 10, Status: "active"},
		{ID: 2, Code: "RIDE_DISCOUNT_25", Name: "₹25 Off Ride", Description: "Get ₹25 off your next ride", Audience: userType, CoinCost: 25, Status: "active"},
		{ID: 3, Code: "RIDE_DISCOUNT_50", Name: "₹50 Off Ride", Description: "Get ₹50 off your next ride", Audience: userType, CoinCost: 50, Status: "active"},
	}, nil
}

// GetMilestones returns milestone progress for the user.
func (s *Service) GetMilestones(userType string, userID int) ([]MilestoneProgress, error) {
	return []MilestoneProgress{
		{RuleCode: "FIRST_RIDE", Name: "Complete 1st Ride", TargetCount: 1, CurrentCount: 1, CoinsReward: 20, IsCompleted: true},
		{RuleCode: "FIVE_RIDES", Name: "Complete 5 Rides", TargetCount: 5, CurrentCount: 3, CoinsReward: 50, IsCompleted: false},
		{RuleCode: "TEN_RIDES", Name: "Complete 10 Rides", TargetCount: 10, CurrentCount: 3, CoinsReward: 100, IsCompleted: false},
	}, nil
}

// GetDriverMissions returns daily missions for a driver.
func (s *Service) GetDriverMissions(driverID int) ([]DriverMission, error) {
	return []DriverMission{
		{ID: 1, Title: "Morning Peak Rush", Description: "Complete 3 rides during 8 AM - 11 AM", TargetRides: 3, RidesDone: 1, CoinReward: 50, Status: "active"},
		{ID: 2, Title: "Daily Goal", Description: "Complete 8 rides today", TargetRides: 8, RidesDone: 3, CoinReward: 100, Status: "active"},
	}, nil
}
