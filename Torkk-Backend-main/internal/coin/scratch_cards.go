package coin

import (
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrScratchCardNotFound = errors.New("scratch card not found or expired")
	ErrScratchCardClaimed  = errors.New("this scratch card has already been claimed")
)

type ScratchCard struct {
	ID          string     `json:"id"`
	CampaignID  string     `json:"campaign_id"`
	Title       string     `json:"title"`
	Description string     `json:"description,omitempty"`
	CoinAmount  int        `json:"coin_amount"`
	ExpiresAt   *time.Time `json:"expires_at,omitempty"`
}

type ScratchClaimResult struct {
	CardID       string `json:"card_id"`
	CoinsAwarded int    `json:"coins_awarded"`
	NewBalance   int    `json:"new_balance"`
	TotalEarned  int    `json:"total_earned"`
}

func (s *Service) GetAvailableScratchCard(userType string, userID int) (*ScratchCard, error) {
	if userType != UserTypeCustomer && userType != UserTypeDriver {
		return nil, ErrInvalidUserType
	}
	if userID <= 0 {
		return nil, ErrInvalidUserID
	}

	// Provision eligible campaigns lazily so users created after an all-users
	// campaign was published receive the same assignment as existing users.
	userTable := "users"
	if userType == UserTypeDriver {
		userTable = "drivers"
	}
	query := fmt.Sprintf(`
		INSERT INTO user_scratch_cards (user_type, user_id, scratch_card_id, coins_awarded)
		SELECT $1::VARCHAR, $2::INTEGER, c.id, c.coin_amount
		FROM admin_scratch_cards c
		WHERE c.is_active = TRUE
		  AND c.valid_from <= NOW()
		  AND (c.valid_until IS NULL OR c.valid_until > NOW())
		  AND (c.target_user_type = 'both' OR c.target_user_type = $1::VARCHAR)
		  AND (
		    c.target_type = 'all_users'
		    OR (c.target_type = 'new_users' AND EXISTS (
		      SELECT 1 FROM %s u WHERE u.id = $2::INTEGER AND u.created_at >= c.created_at
		    ))
		    OR (c.target_type = 'custom_segment' AND $2::INTEGER = ANY(c.target_user_ids))
		  )
		ON CONFLICT (user_type, user_id, scratch_card_id) DO NOTHING
	`, userTable)
	if _, err := s.repository.db.Exec(query, userType, userID); err != nil {
		return nil, fmt.Errorf("assign eligible scratch cards: %w", err)
	}

	var card ScratchCard
	var description sql.NullString
	var expiresAt sql.NullTime
	err := s.repository.db.QueryRow(`
		SELECT u.id::text, c.id::text, c.title, c.description, u.coins_awarded, c.valid_until
		FROM user_scratch_cards u
		JOIN admin_scratch_cards c ON c.id = u.scratch_card_id
		WHERE u.user_type = $1 AND u.user_id = $2 AND u.is_scratched = FALSE
		  AND c.is_active = TRUE AND c.valid_from <= NOW()
		  AND (c.valid_until IS NULL OR c.valid_until > NOW())
		ORDER BY u.created_at ASC
		LIMIT 1
	`, userType, userID).Scan(&card.ID, &card.CampaignID, &card.Title, &description, &card.CoinAmount, &expiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load available scratch card: %w", err)
	}
	if description.Valid {
		card.Description = description.String
	}
	if expiresAt.Valid {
		card.ExpiresAt = &expiresAt.Time
	}
	return &card, nil
}

func (s *Service) ClaimScratchCard(userType string, userID int, cardID string) (*ScratchClaimResult, error) {
	if userType != UserTypeCustomer && userType != UserTypeDriver {
		return nil, ErrInvalidUserType
	}
	if userID <= 0 {
		return nil, ErrInvalidUserID
	}
	cardID = strings.TrimSpace(cardID)
	if !validScratchCardID(cardID) {
		return nil, ErrScratchCardNotFound
	}

	tx, err := s.repository.db.Begin()
	if err != nil {
		return nil, fmt.Errorf("begin scratch card claim: %w", err)
	}
	defer tx.Rollback()

	var campaignID string
	var amount int
	var isScratched bool
	var isActive bool
	var validFrom time.Time
	var validUntil sql.NullTime
	err = tx.QueryRow(`
		SELECT u.scratch_card_id::text, u.coins_awarded, u.is_scratched,
		       c.is_active, c.valid_from, c.valid_until
		FROM user_scratch_cards u
		JOIN admin_scratch_cards c ON c.id = u.scratch_card_id
		WHERE u.id = $1::uuid AND u.user_type = $2 AND u.user_id = $3
		FOR UPDATE OF u, c
	`, cardID, userType, userID).Scan(&campaignID, &amount, &isScratched, &isActive, &validFrom, &validUntil)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrScratchCardNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("lock scratch card: %w", err)
	}
	if isScratched {
		return nil, ErrScratchCardClaimed
	}
	now := time.Now()
	if !isActive || now.Before(validFrom) || (validUntil.Valid && !now.Before(validUntil.Time)) {
		return nil, ErrScratchCardNotFound
	}

	if err := s.repository.EnsureAccount(tx, userType, userID); err != nil {
		return nil, fmt.Errorf("ensure coin account for scratch claim: %w", err)
	}
	account, err := s.repository.GetAccountForUpdate(tx, userType, userID)
	if err != nil {
		return nil, fmt.Errorf("lock coin account for scratch claim: %w", err)
	}
	newBalance := account.Balance + amount
	if _, err := tx.Exec(`
		UPDATE coin_accounts
		SET balance = $1, lifetime_earned = lifetime_earned + $2, updated_at = NOW()
		WHERE id = $3
	`, newBalance, amount, account.ID); err != nil {
		return nil, fmt.Errorf("credit scratch card coins: %w", err)
	}
	eventType := "SCRATCH_CARD"
	referenceType := "scratch_card"
	eventID := "scratch-card:" + cardID
	metadata := map[string]interface{}{"scratch_card_id": cardID, "campaign_id": campaignID}
	if _, err := s.repository.InsertTransaction(tx, &Transaction{
		AccountID: account.ID, Amount: amount, BalanceAfter: newBalance,
		Reason: "Scratch Card Reward", EventType: &eventType,
		ReferenceType: &referenceType, EventID: &eventID, Metadata: metadata,
	}); err != nil {
		return nil, fmt.Errorf("record scratch card coin transaction: %w", err)
	}
	if _, err := tx.Exec(`
		UPDATE user_scratch_cards
		SET is_scratched = TRUE, scratched_at = NOW()
		WHERE id = $1::uuid AND is_scratched = FALSE
	`, cardID); err != nil {
		return nil, fmt.Errorf("mark scratch card claimed: %w", err)
	}
	level, levelErr := s.repository.DetermineLevel(tx, userType, account.LifetimeEarned+amount)
	if levelErr != nil && !errors.Is(levelErr, sql.ErrNoRows) {
		return nil, fmt.Errorf("determine coin level after scratch claim: %w", levelErr)
	}
	if level != nil {
		if err := s.repository.UpdateAccountLevel(tx, account.ID, level.ID); err != nil {
			return nil, fmt.Errorf("update coin level after scratch claim: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit scratch card claim: %w", err)
	}

	finalAccount, err := s.repository.GetAccount(userType, userID)
	if err != nil {
		return nil, fmt.Errorf("read coin balance after scratch claim: %w", err)
	}
	return &ScratchClaimResult{
		CardID: cardID, CoinsAwarded: amount,
		NewBalance: finalAccount.Balance, TotalEarned: finalAccount.LifetimeEarned,
	}, nil
}

func validScratchCardID(value string) bool {
	if len(value) != 36 || value[8] != '-' || value[13] != '-' || value[18] != '-' || value[23] != '-' {
		return false
	}
	compact := strings.ReplaceAll(value, "-", "")
	if len(compact) != 32 {
		return false
	}
	_, err := hex.DecodeString(compact)
	return err == nil
}
