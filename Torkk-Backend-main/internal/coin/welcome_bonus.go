package coin

import (
	"database/sql"
	"errors"
	"fmt"
)

const welcomeBonusCoins = 50

func (s *Service) awardWelcomeBonus(userType string, userID int, eventID string, phone string) error {
	if userType != UserTypeCustomer && userType != UserTypeDriver {
		return ErrInvalidUserType
	}
	if userID <= 0 {
		return ErrInvalidUserID
	}

	tx, err := s.repository.db.Begin()
	if err != nil {
		return fmt.Errorf("begin welcome bonus: %w", err)
	}
	defer tx.Rollback()
	if err := s.repository.EnsureAccount(tx, userType, userID); err != nil {
		return fmt.Errorf("ensure welcome bonus account: %w", err)
	}
	account, err := s.repository.GetAccountForUpdate(tx, userType, userID)
	if err != nil {
		return fmt.Errorf("lock welcome bonus account: %w", err)
	}
	var alreadyApplied bool
	if err := tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM coin_events WHERE event_id = $1)`, eventID).Scan(&alreadyApplied); err != nil {
		return fmt.Errorf("check welcome bonus idempotency: %w", err)
	}
	if alreadyApplied {
		return tx.Commit()
	}

	newBalance := account.Balance + welcomeBonusCoins
	if _, err := tx.Exec(`
		UPDATE coin_accounts
		SET balance = $1, lifetime_earned = lifetime_earned + $2, updated_at = NOW()
		WHERE id = $3
	`, newBalance, welcomeBonusCoins, account.ID); err != nil {
		return fmt.Errorf("credit welcome bonus: %w", err)
	}
	eventType := "WELCOME_BONUS"
	transaction := &Transaction{
		AccountID:    account.ID,
		Amount:       welcomeBonusCoins,
		BalanceAfter: newBalance,
		Reason:       "Welcome bonus",
		EventType:    &eventType,
		EventID:      &eventID,
		Metadata:     map[string]interface{}{"phone": phone, "user_type": userType},
	}
	if _, err := s.repository.InsertTransaction(tx, transaction); err != nil {
		return fmt.Errorf("record welcome bonus transaction: %w", err)
	}
	if err := s.repository.RecordEvent(tx, &Event{
		EventID: eventID, EventType: eventType, UserType: userType, UserID: userID,
		Metadata: map[string]interface{}{"phone": phone},
	}); err != nil {
		return fmt.Errorf("record welcome bonus event: %w", err)
	}
	level, err := s.repository.DetermineLevel(tx, userType, account.LifetimeEarned+welcomeBonusCoins)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("determine level after welcome bonus: %w", err)
	}
	if level != nil {
		if err := s.repository.UpdateAccountLevel(tx, account.ID, level.ID); err != nil {
			return fmt.Errorf("update level after welcome bonus: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit welcome bonus: %w", err)
	}
	return nil
}
