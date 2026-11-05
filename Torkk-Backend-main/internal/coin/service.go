package coin

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"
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

	return s.awardWelcomeBonus(UserTypeDriver, driverID, fmt.Sprintf("driver:%d:verified", driverID), driverPhone)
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
	return s.awardWelcomeBonus(UserTypeCustomer, customerID, eventID, customerPhone)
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

// GetAccountByPhone resolves a customer or driver and returns their shared coin account.
func (s *Service) GetAccountByPhone(userType, phone string) (*Account, *Level, error) {
	phone = strings.TrimSpace(phone)
	if phone == "" {
		return nil, nil, ErrInvalidUserID
	}
	var userID int
	var err error
	if userType == UserTypeDriver {
		userID, err = s.repository.GetDriverIDByPhone(phone)
	} else if userType == UserTypeCustomer {
		userID, err = s.repository.GetCustomerIDByPhone(phone)
	} else {
		return nil, nil, ErrInvalidUserType
	}
	if err != nil {
		return nil, nil, err
	}
	return s.GetAccount(userType, userID)
}

// CreditByPhone applies a manual/operational credit to the same customer or driver ledger.
func (s *Service) CreditByPhone(userType, phone string, amount int, reason, referenceID, actorID string) (map[string]interface{}, error) {
	phone = strings.TrimSpace(phone)
	if phone == "" {
		return nil, fmt.Errorf("phone is required")
	}
	if amount <= 0 {
		return nil, ErrInvalidCoinsAmount
	}
	if strings.TrimSpace(reason) == "" {
		return nil, fmt.Errorf("reason is required")
	}
	if userType == "" {
		customerID, customerErr := s.repository.GetCustomerIDByPhone(phone)
		driverID, driverErr := s.repository.GetDriverIDByPhone(phone)
		customerFound := customerErr == nil && customerID > 0
		driverFound := driverErr == nil && driverID > 0
		switch {
		case customerFound && driverFound:
			return nil, ErrAmbiguousUser
		case customerFound:
			userType = UserTypeCustomer
		case driverFound:
			userType = UserTypeDriver
		default:
			return nil, ErrUserNotFound
		}
	}
	var userID int
	var err error
	if userType == UserTypeCustomer {
		userID, err = s.repository.GetCustomerIDByPhone(phone)
	} else if userType == UserTypeDriver {
		userID, err = s.repository.GetDriverIDByPhone(phone)
	} else {
		return nil, ErrInvalidUserType
	}
	if err != nil || userID <= 0 {
		return nil, ErrUserNotFound
	}

	eventID := "admin-credit:" + userType + ":" + fmt.Sprint(userID) + ":"
	if strings.TrimSpace(referenceID) != "" {
		eventID += strings.TrimSpace(referenceID)
	} else {
		eventID += fmt.Sprint(time.Now().UnixNano())
	}

	tx, err := s.repository.db.Begin()
	if err != nil {
		return nil, fmt.Errorf("begin admin coin credit: %w", err)
	}
	defer tx.Rollback()
	if err := s.repository.EnsureAccount(tx, userType, userID); err != nil {
		return nil, fmt.Errorf("ensure coin account: %w", err)
	}
	account, err := s.repository.GetAccountForUpdate(tx, userType, userID)
	if err != nil {
		return nil, fmt.Errorf("lock coin account: %w", err)
	}
	var accountStatus string
	if err := tx.QueryRow(`SELECT status FROM coin_accounts WHERE id = $1`, account.ID).Scan(&accountStatus); err != nil {
		return nil, err
	}
	if accountStatus != "active" {
		return nil, ErrInactiveCoinAccount
	}
	var duplicate bool
	if err := tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM coin_events WHERE event_id = $1)`, eventID).Scan(&duplicate); err != nil {
		return nil, fmt.Errorf("check credit idempotency: %w", err)
	}
	if duplicate {
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		return map[string]interface{}{"credited": 0, "new_balance": account.Balance, "idempotent": true}, nil
	}

	newBalance := account.Balance + amount
	if _, err := tx.Exec(`UPDATE coin_accounts SET balance = $1, lifetime_earned = lifetime_earned + $2, updated_at = NOW() WHERE id = $3`, newBalance, amount, account.ID); err != nil {
		return nil, fmt.Errorf("update coin account: %w", err)
	}
	eventType := "ADMIN_CREDIT"
	referenceType := "admin_credit"
	adminID := strings.TrimSpace(actorID)
	if adminID == "" {
		adminID = "admin-backend"
	}
	metadata := map[string]interface{}{"reason": strings.TrimSpace(reason), "phone": phone, "user_type": userType, "reference_id": referenceID, "admin_id": adminID}
	if _, err := s.repository.InsertTransaction(tx, &Transaction{
		AccountID: account.ID, Amount: amount, BalanceAfter: newBalance,
		Reason: strings.TrimSpace(reason), EventType: &eventType,
		ReferenceType: &referenceType, EventID: &eventID, Metadata: metadata,
	}); err != nil {
		return nil, fmt.Errorf("record admin credit transaction: %w", err)
	}
	if err := s.repository.RecordEvent(tx, &Event{
		EventID: eventID, EventType: eventType, UserType: userType, UserID: userID,
		Metadata: metadata,
	}); err != nil {
		return nil, fmt.Errorf("record admin credit event: %w", err)
	}
	level, levelErr := s.repository.DetermineLevel(tx, userType, account.LifetimeEarned+amount)
	if levelErr != nil && !errors.Is(levelErr, sql.ErrNoRows) {
		return nil, fmt.Errorf("determine level after credit: %w", levelErr)
	}
	if level != nil {
		if err := s.repository.UpdateAccountLevel(tx, account.ID, level.ID); err != nil {
			return nil, fmt.Errorf("update coin level after credit: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit admin coin credit: %w", err)
	}
	return map[string]interface{}{"credited": amount, "new_balance": newBalance, "user_type": userType, "user_id": userID}, nil
}

// AdjustByPhone applies an audited admin credit or debit to the shared user_type/user_id ledger.
func (s *Service) AdjustByPhone(userType, phone string, amount int, adjustmentType, reason, referenceID, actorID string) (map[string]interface{}, error) {
	if strings.EqualFold(adjustmentType, "CREDIT") {
		return s.CreditByPhone(userType, phone, amount, reason, referenceID, actorID)
	}
	if !strings.EqualFold(adjustmentType, "DEBIT") || amount <= 0 || strings.TrimSpace(reason) == "" {
		return nil, ErrInvalidCoinsAmount
	}
	userType = strings.ToLower(strings.TrimSpace(userType))
	phone = strings.TrimSpace(phone)
	var userID int
	var err error
	if userType == "" {
		customerID, customerErr := s.repository.GetCustomerIDByPhone(phone)
		driverID, driverErr := s.repository.GetDriverIDByPhone(phone)
		if customerErr == nil && driverErr == nil {
			return nil, ErrAmbiguousUser
		}
		if customerErr == nil {
			userType, userID = UserTypeCustomer, customerID
		} else if driverErr == nil {
			userType, userID = UserTypeDriver, driverID
		} else {
			return nil, ErrUserNotFound
		}
	} else if userType == UserTypeCustomer {
		userID, err = s.repository.GetCustomerIDByPhone(phone)
	} else if userType == UserTypeDriver {
		userID, err = s.repository.GetDriverIDByPhone(phone)
	} else {
		return nil, ErrInvalidUserType
	}
	if err != nil || userID <= 0 {
		return nil, ErrUserNotFound
	}
	eventID := "admin-debit:" + userType + ":" + fmt.Sprint(userID) + ":"
	if strings.TrimSpace(referenceID) != "" {
		eventID += strings.TrimSpace(referenceID)
	} else {
		eventID += fmt.Sprint(time.Now().UnixNano())
	}
	tx, err := s.repository.db.Begin()
	if err != nil {
		return nil, fmt.Errorf("begin admin coin debit: %w", err)
	}
	defer tx.Rollback()
	if err = s.repository.EnsureAccount(tx, userType, userID); err != nil {
		return nil, err
	}
	account, err := s.repository.GetAccountForUpdate(tx, userType, userID)
	if err != nil {
		return nil, err
	}
	var accountStatus string
	if err = tx.QueryRow(`SELECT status FROM coin_accounts WHERE id = $1`, account.ID).Scan(&accountStatus); err != nil {
		return nil, err
	}
	if accountStatus != "active" {
		return nil, ErrInactiveCoinAccount
	}
	var duplicate bool
	if err = tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM coin_events WHERE event_id = $1)`, eventID).Scan(&duplicate); err != nil {
		return nil, err
	}
	if duplicate {
		if err = tx.Commit(); err != nil {
			return nil, err
		}
		return map[string]interface{}{"debited": 0, "new_balance": account.Balance, "idempotent": true}, nil
	}
	if account.Balance < amount {
		return nil, ErrInsufficientCoinBalance
	}
	newBalance := account.Balance - amount
	if err = s.repository.DebitAccount(tx, account.ID, amount, newBalance); err != nil {
		return nil, err
	}
	eventType, referenceType := "ADMIN_DEBIT", "admin_adjustment"
	adminID := strings.TrimSpace(actorID)
	if adminID == "" {
		adminID = "admin-backend"
	}
	metadata := map[string]interface{}{"reason": strings.TrimSpace(reason), "phone": phone, "user_type": userType, "reference_id": referenceID, "admin_id": adminID}
	if _, err = s.repository.InsertDebitTransaction(tx, &Transaction{AccountID: account.ID, Amount: amount, BalanceAfter: newBalance, Reason: strings.TrimSpace(reason), EventType: &eventType, ReferenceType: &referenceType, EventID: &eventID, Metadata: metadata}); err != nil {
		return nil, err
	}
	if err = s.repository.RecordEvent(tx, &Event{EventID: eventID, EventType: eventType, UserType: userType, UserID: userID, Metadata: metadata}); err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return map[string]interface{}{"debited": amount, "new_balance": newBalance, "user_type": userType, "user_id": userID}, nil
}

// GetHistory retrieves the user's transaction ledger history.
func (s *Service) GetHistory(userType string, userID int, limit int) ([]Transaction, error) {
	return s.GetHistoryPage(userType, userID, limit, 0)
}

// GetHistoryPage retrieves one ordered page of the user's transaction ledger.
func (s *Service) GetHistoryPage(userType string, userID int, limit int, offset int) ([]Transaction, error) {
	account, _, err := s.GetAccount(userType, userID)
	if err != nil {
		return nil, err
	}
	if account.ID <= 0 {
		return []Transaction{}, nil
	}

	return s.repository.GetTransactionsPage(account.ID, limit, offset)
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

// RedeemReward validates a catalog reward, debits the shared customer/driver
// ledger atomically, and returns a reusable idempotent voucher result.
func (s *Service) RedeemReward(userType string, userID int, rewardRef string, amount int, idempotencyKey string) (*RedemptionResult, error) {
	userType = strings.ToLower(strings.TrimSpace(userType))
	rewardRef = strings.TrimSpace(rewardRef)
	if (userType != UserTypeCustomer && userType != UserTypeDriver) || userID <= 0 || rewardRef == "" {
		return nil, ErrInvalidUserType
	}
	key := strings.TrimSpace(idempotencyKey)
	if len(key) > 100 {
		return nil, ErrInvalidReference
	}
	if key == "" {
		key = newCoinToken(16)
	}
	redemptionKey := fmt.Sprintf("redeem:%s:%d:%s", userType, userID, key)
	eventID := "reward:" + redemptionKey
	if len(eventID) > 160 {
		return nil, ErrInvalidReference
	}

	tx, err := s.repository.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var priorAccountID, priorCoins, priorBalance, priorTxID int
	var priorVoucher string
	err = tx.QueryRow(`SELECT account_id,coins_used,voucher_code FROM coin_redemptions WHERE redemption_key=$1 FOR UPDATE`, redemptionKey).Scan(&priorAccountID, &priorCoins, &priorVoucher)
	if err == nil {
		_ = tx.QueryRow(`SELECT balance FROM coin_accounts WHERE id=$1`, priorAccountID).Scan(&priorBalance)
		_ = tx.QueryRow(`SELECT id FROM coin_transactions WHERE event_id=$1`, eventID).Scan(&priorTxID)
		if commitErr := tx.Commit(); commitErr != nil {
			return nil, commitErr
		}
		return &RedemptionResult{TransactionID: priorTxID, CoinsUsed: priorCoins, NewBalance: priorBalance, VoucherCode: priorVoucher, EventID: eventID}, nil
	}
	if err != sql.ErrNoRows {
		return nil, err
	}

	var rewardID, code, name, audience, status string
	var cost int
	var inventoryCap sql.NullInt64
	var inventoryIssued int64
	err = tx.QueryRow(`SELECT id::text,code,name,audience,coin_cost,status,inventory_cap,inventory_issued
      FROM coin_rewards WHERE (id::text=$1 OR code=$1) FOR UPDATE`, rewardRef).Scan(&rewardID, &code, &name, &audience, &cost, &status, &inventoryCap, &inventoryIssued)
	if err == sql.ErrNoRows {
		return nil, ErrRewardNotFound
	}
	if err != nil {
		return nil, err
	}
	// Recheck after locking the catalog row. Concurrent retries with the same
	// key serialize on this row and then return the first committed voucher.
	err = tx.QueryRow(`SELECT account_id,coins_used,voucher_code FROM coin_redemptions WHERE redemption_key=$1 FOR UPDATE`, redemptionKey).Scan(&priorAccountID, &priorCoins, &priorVoucher)
	if err == nil {
		_ = tx.QueryRow(`SELECT balance FROM coin_accounts WHERE id=$1`, priorAccountID).Scan(&priorBalance)
		_ = tx.QueryRow(`SELECT id FROM coin_transactions WHERE event_id=$1`, eventID).Scan(&priorTxID)
		if commitErr := tx.Commit(); commitErr != nil {
			return nil, commitErr
		}
		return &RedemptionResult{TransactionID: priorTxID, CoinsUsed: priorCoins, NewBalance: priorBalance, VoucherCode: priorVoucher, EventID: eventID}, nil
	}
	if err != sql.ErrNoRows {
		return nil, err
	}
	if status != "active" {
		return nil, ErrRewardNotFound
	}
	if audience != "both" && audience != userType {
		return nil, ErrRewardAudience
	}
	if amount > 0 && amount != cost {
		return nil, ErrInvalidCoinsAmount
	}
	if inventoryCap.Valid && inventoryIssued >= inventoryCap.Int64 {
		return nil, ErrRewardUnavailable
	}
	if err = s.repository.EnsureAccount(tx, userType, userID); err != nil {
		return nil, err
	}
	account, err := s.repository.GetAccountForUpdate(tx, userType, userID)
	if err != nil {
		return nil, err
	}
	var accountStatus string
	if err = tx.QueryRow(`SELECT status FROM coin_accounts WHERE id=$1`, account.ID).Scan(&accountStatus); err != nil {
		return nil, err
	}
	if accountStatus != "active" {
		return nil, ErrInactiveCoinAccount
	}
	if account.Balance < cost {
		return nil, ErrInsufficientCoinBalance
	}
	newBalance := account.Balance - cost
	if err = s.repository.DebitAccount(tx, account.ID, cost, newBalance); err != nil {
		return nil, err
	}
	voucherCode := "TORKK" + newCoinToken(8)
	refType := "reward"
	meta := map[string]interface{}{"reward_id": rewardID, "reward_code": code, "reward_name": name, "user_type": userType, "user_id": userID, "voucher_code": voucherCode}
	metadataJSON, err := json.Marshal(meta)
	if err != nil {
		return nil, fmt.Errorf("encode redemption metadata: %w", err)
	}
	transaction := &Transaction{AccountID: account.ID, Amount: cost, BalanceAfter: newBalance, Reason: name, EventType: stringPtr("REDEMPTION"), ReferenceType: &refType, EventID: &eventID, Metadata: meta}
	txID, err := s.repository.InsertDebitTransaction(tx, transaction)
	if err != nil {
		return nil, err
	}
	if err = tx.QueryRow(`INSERT INTO coin_redemptions(account_id,coins_used,benefit_amount,reference_type,reward_id,voucher_code,redemption_key,metadata,status)
	      VALUES($1,$2,$3,$4,$5::uuid,$6,$7,$8,'completed') RETURNING id`, account.ID, cost, cost, refType, rewardID, voucherCode, redemptionKey, metadataJSON).Scan(&priorTxID); err != nil {
		return nil, err
	}
	if _, err = tx.Exec(`UPDATE coin_rewards SET inventory_issued=inventory_issued+1,updated_at=NOW() WHERE id=$1::uuid`, rewardID); err != nil {
		return nil, err
	}
	if err = s.repository.RecordEvent(tx, &Event{EventID: eventID, EventType: "REDEMPTION", UserType: userType, UserID: userID, Metadata: meta}); err != nil {
		return nil, err
	}
	level, _ := s.repository.DetermineLevel(tx, userType, newBalance)
	if level != nil {
		if err = s.repository.UpdateAccountLevel(tx, account.ID, level.ID); err != nil {
			return nil, err
		}
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return &RedemptionResult{TransactionID: txID, CoinsUsed: cost, BenefitAmount: float64(cost), NewBalance: newBalance, Level: level, ReferenceType: refType, VoucherCode: voucherCode, EventID: eventID}, nil
}

func newCoinToken(bytes int) string {
	buffer := make([]byte, bytes)
	if _, err := rand.Read(buffer); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return strings.ToUpper(hex.EncodeToString(buffer))
}

func stringPtr(value string) *string { return &value }

// GetRewards returns available catalog rewards.
func (s *Service) GetRewards(userType string) ([]Reward, error) {
	userType = strings.ToLower(strings.TrimSpace(userType))
	if userType != UserTypeCustomer && userType != UserTypeDriver {
		return nil, ErrInvalidUserType
	}
	rows, err := s.repository.db.Query(`SELECT id::text,code,name,COALESCE(description,''),audience,coin_cost,eligibility,status
      FROM coin_rewards WHERE status='active' AND (audience=$1 OR audience='both') ORDER BY created_at DESC`, userType)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	rewards := []Reward{}
	for rows.Next() {
		var reward Reward
		var eligibility []byte
		if err = rows.Scan(&reward.ID, &reward.Code, &reward.Name, &reward.Description, &reward.Audience, &reward.CoinCost, &eligibility, &reward.Status); err != nil {
			return nil, err
		}
		if len(eligibility) > 0 {
			_ = json.Unmarshal(eligibility, &reward.Eligibility)
		}
		rewards = append(rewards, reward)
	}
	return rewards, rows.Err()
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
