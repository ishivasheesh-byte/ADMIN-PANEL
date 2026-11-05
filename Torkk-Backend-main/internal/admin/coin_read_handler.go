package admin

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
)

func coinPage(r *http.Request) (int, int) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit < 1 || limit > 100 {
		limit = 100
	}
	return page, limit
}

func coinAccountsQuery(db *sql.DB, r *http.Request, userType, onlyID string) ([]map[string]interface{}, error) {
	page, limit := coinPage(r)
	search := strings.TrimSpace(r.URL.Query().Get("search"))
	args := []interface{}{}
	conditions := []string{}
	if userType == "customer" || userType == "driver" {
		args = append(args, userType)
		conditions = append(conditions, "ca.user_type = $"+strconv.Itoa(len(args)))
	}
	if onlyID != "" {
		id, err := strconv.Atoi(onlyID)
		if err != nil || id < 1 {
			return nil, sql.ErrNoRows
		}
		args = append(args, id)
		conditions = append(conditions, "ca.id = $"+strconv.Itoa(len(args)))
	}
	if search != "" {
		args = append(args, "%"+search+"%")
		n := strconv.Itoa(len(args))
		conditions = append(conditions, "(u.full_name ILIKE $"+n+" OR u.phone ILIKE $"+n+" OR d.full_name ILIKE $"+n+" OR d.phone ILIKE $"+n+" OR ca.user_id::text ILIKE $"+n+")")
	}
	if status := strings.TrimSpace(r.URL.Query().Get("status")); status != "" && status != "all" {
		args = append(args, status)
		conditions = append(conditions, "ca.status = $"+strconv.Itoa(len(args)))
	}
	if level := strings.TrimSpace(r.URL.Query().Get("level")); level != "" && level != "all" {
		if strings.EqualFold(level, "starter") {
			conditions = append(conditions, "ca.level_id IS NULL")
		} else {
			args = append(args, "%"+level+"%")
			conditions = append(conditions, "cl.name ILIKE $"+strconv.Itoa(len(args)))
		}
	}
	if vehicle := strings.TrimSpace(r.URL.Query().Get("vehicleType")); vehicle != "" && vehicle != "all" && userType == "driver" {
		args = append(args, "%"+vehicle+"%")
		conditions = append(conditions, "d.vehicle_type ILIKE $"+strconv.Itoa(len(args)))
	}
	where := ""
	if len(conditions) > 0 {
		where = " WHERE " + strings.Join(conditions, " AND ")
	}
	args = append(args, limit, (page-1)*limit)
	query := `SELECT ca.id, ca.user_type, ca.user_id, ca.balance, ca.lifetime_earned, ca.lifetime_redeemed, ca.lifetime_expired, ca.status, ca.level_id,
      ca.created_at, ca.updated_at, COALESCE(NULLIF(u.full_name,''), NULLIF(d.full_name,''), INITCAP(ca.user_type)||' #'||ca.user_id::text) AS owner_name,
      COALESCE(u.phone,d.phone,'') AS owner_phone, COALESCE(u.email,d.email,'') AS owner_email,
      COALESCE(cl.name,'Starter') AS level_name
    FROM coin_accounts ca
    LEFT JOIN users u ON ca.user_type='customer' AND ca.user_id=u.id
    LEFT JOIN drivers d ON ca.user_type='driver' AND ca.user_id=d.id
    LEFT JOIN coin_levels cl ON cl.id=ca.level_id` + where + ` ORDER BY ca.updated_at DESC LIMIT $` + strconv.Itoa(len(args)-1) + ` OFFSET $` + strconv.Itoa(len(args))
	rows, err := db.QueryContext(r.Context(), query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]interface{}{}
	for rows.Next() {
		var id, userID int
		var typ, name, phone, email, level, status string
		var balance, earned, redeemed, expired int
		var levelID sql.NullInt64
		var created, updated interface{}
		if err := rows.Scan(&id, &typ, &userID, &balance, &earned, &redeemed, &expired, &status, &levelID, &created, &updated, &name, &phone, &email, &level); err != nil {
			return nil, err
		}
		var customerID, driverID interface{}
		if typ == "customer" {
			customerID = userID
		} else {
			driverID = userID
		}
		items = append(items, map[string]interface{}{"id": id, "userId": userID, "userType": typ, "customerId": customerID, "driverId": driverID, "ownerType": typ, "ownerName": name, "ownerPhone": phone, "ownerEmail": email, "currentBalance": balance, "lifetimeEarned": earned, "lifetimeRedeemed": redeemed, "lifetimeExpired": expired, "levelId": nullableInt(levelID), "levelName": level, "levelCode": strings.ToLower(strings.ReplaceAll(level, " ", "_")), "status": status, "createdAt": created, "updatedAt": updated})
	}
	return items, rows.Err()
}

func nullableInt(value sql.NullInt64) interface{} {
	if value.Valid {
		return value.Int64
	}
	return nil
}

func CoinAccountsHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}
		rows, err := coinAccountsQuery(db, r, r.URL.Query().Get("audience"), "")
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "COIN_ACCOUNTS_FAILED", err.Error())
			return
		}
		JSON(w, r, http.StatusOK, map[string]interface{}{"rows": rows}, "Coin accounts retrieved")
	}
}

func CoinAccountHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}
		id := strings.Trim(strings.TrimPrefix(r.URL.Path, "/internal/v1/admin/coins/accounts/"), "/")
		parts := strings.Split(id, "/")
		rows, err := coinAccountsQuery(db, r, "", parts[0])
		if err != nil || len(rows) == 0 {
			Error(w, r, http.StatusNotFound, "COIN_ACCOUNT_NOT_FOUND", "Coin account not found")
			return
		}
		account := rows[0]
		if len(parts) > 1 && parts[1] == "ledger" {
			ledger, ledgerErr := coinLedgerRows(db, r, parts[0])
			if ledgerErr != nil {
				Error(w, r, http.StatusInternalServerError, "COIN_LEDGER_FAILED", ledgerErr.Error())
				return
			}
			JSON(w, r, http.StatusOK, map[string]interface{}{"rows": ledger}, "Coin account ledger retrieved")
			return
		}
		ledger, _ := coinLedgerRows(db, r, parts[0])
		account["recentLedger"] = ledger
		JSON(w, r, http.StatusOK, account, "Coin account retrieved")
	}
}

func coinLedgerRows(db *sql.DB, r *http.Request, accountID string) ([]map[string]interface{}, error) {
	page, limit := coinPage(r)
	args := []interface{}{}
	where := ""
	if accountID != "" {
		id, err := strconv.Atoi(accountID)
		if err != nil {
			return nil, sql.ErrNoRows
		}
		args = append(args, id)
		where = " WHERE t.account_id=$1"
	}
	args = append(args, limit, (page-1)*limit)
	query := `SELECT t.id,t.account_id,ca.user_type,ca.user_id,t.transaction_type,t.amount,t.balance_after,t.reason,t.event_type,t.reference_type,t.reference_id,t.event_id,t.metadata,t.created_at,
	      COALESCE(NULLIF(u.full_name,''),NULLIF(d.full_name,''),INITCAP(ca.user_type)||' #'||ca.user_id::text) AS owner_name, COALESCE(u.phone,d.phone,'') AS owner_phone
    FROM coin_transactions t JOIN coin_accounts ca ON ca.id=t.account_id
    LEFT JOIN users u ON ca.user_type='customer' AND ca.user_id=u.id LEFT JOIN drivers d ON ca.user_type='driver' AND ca.user_id=d.id` + where + ` ORDER BY t.created_at DESC LIMIT $` + strconv.Itoa(len(args)-1) + ` OFFSET $` + strconv.Itoa(len(args))
	rows, err := db.QueryContext(r.Context(), query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, accountID, userID, amount, balance int
		var typ, txType, reason, name, phone string
		var eventType, refType, eventID sql.NullString
		var refID sql.NullInt64
		var metadata []byte
		var created interface{}
		if err := rows.Scan(&id, &accountID, &typ, &userID, &txType, &amount, &balance, &reason, &eventType, &refType, &refID, &eventID, &metadata, &created, &name, &phone); err != nil {
			return nil, err
		}
		delta := amount
		entry := strings.ToUpper(txType)
		if txType == "debit" {
			delta = -amount
		}
		switch strings.ToUpper(eventType.String) {
		case "ADMIN_CREDIT", "ADMIN_DEBIT", "ADMIN_ADJUSTMENT":
			entry = "ADMIN_ADJUSTMENT"
		case "REDEMPTION":
			entry = "REDEMPTION"
		case "EXPIRY":
			entry = "EXPIRY"
		case "MATCH_REWARD":
			entry = "MATCH_REWARD"
		case "RULE_REWARD":
			entry = "RULE_REWARD"
		}
		meta := map[string]interface{}{}
		_ = json.Unmarshal(metadata, &meta)
		adminNote := ""
		displayReason := reason
		if value, ok := meta["adminNote"].(string); ok {
			adminNote = value
		}
		if strings.Contains(reason, " | Admin note: ") {
			parts := strings.SplitN(reason, " | Admin note: ", 2)
			displayReason = parts[0]
			adminNote = parts[1]
		}
		out = append(out, map[string]interface{}{"id": id, "accountId": accountID, "ownerName": name, "ownerPhone": phone, "ownerType": typ, "userId": userID, "eventKey": eventID.String, "entryType": entry, "adjustmentType": strings.ToUpper(txType), "amount": amount, "delta": delta, "signedDelta": delta, "balanceAfter": balance, "balanceBefore": balance - delta, "source": eventType.String, "referenceType": refType.String, "referenceId": refID.Int64, "actorType": "admin", "actorId": meta["admin_id"], "adminName": meta["admin_id"], "adminNote": adminNote, "metadata": meta, "createdAt": created, "reason": displayReason})
	}
	return out, rows.Err()
}

func CoinLedgerHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}
		rows, err := coinLedgerRows(db, r, "")
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "COIN_LEDGER_FAILED", err.Error())
			return
		}
		JSON(w, r, http.StatusOK, map[string]interface{}{"rows": rows}, "Coin ledger retrieved")
	}
}

func CoinAdjustmentsHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}
		rows, err := coinLedgerRows(db, r, "")
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "COIN_ADJUSTMENTS_FAILED", err.Error())
			return
		}
		out := []map[string]interface{}{}
		for _, row := range rows {
			if row["source"] == "ADMIN_CREDIT" || row["source"] == "ADMIN_DEBIT" || row["source"] == "ADMIN_ADJUSTMENT" {
				out = append(out, row)
			}
		}
		JSON(w, r, http.StatusOK, map[string]interface{}{"rows": out}, "Coin adjustments retrieved")
	}
}

func CoinDashboardHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}
		var accounts, customers, drivers, held, issued, redeemed, expired, today, month, redemptions int
		err := db.QueryRowContext(r.Context(), `SELECT COUNT(*) FILTER(WHERE status='active'),COUNT(*) FILTER(WHERE user_type='customer'),COUNT(*) FILTER(WHERE user_type='driver'),COALESCE(SUM(balance),0) FROM coin_accounts`).Scan(&accounts, &customers, &drivers, &held)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "COIN_DASHBOARD_FAILED", err.Error())
			return
		}
		err = db.QueryRowContext(r.Context(), `SELECT
          COALESCE(SUM(amount) FILTER(WHERE transaction_type='credit'),0),
          COALESCE(SUM(amount) FILTER(WHERE transaction_type='debit' AND COALESCE(event_type,'')<>'EXPIRY'),0),
          COALESCE(SUM(amount) FILTER(WHERE transaction_type='debit' AND event_type='EXPIRY'),0),
          COALESCE(SUM(amount) FILTER(WHERE transaction_type='credit' AND created_at>=CURRENT_DATE),0),
          COALESCE(SUM(amount) FILTER(WHERE transaction_type='credit' AND created_at>=date_trunc('month',CURRENT_DATE)),0),
          COUNT(*) FILTER(WHERE transaction_type='debit' AND COALESCE(event_type,'')<>'EXPIRY')
        FROM coin_transactions`).Scan(&issued, &redeemed, &expired, &today, &month, &redemptions)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "COIN_DASHBOARD_FAILED", err.Error())
			return
		}
		data := map[string]interface{}{"totalCoinsIssued": issued, "totalCoinsHeld": held, "totalCoinsRedeemed": redeemed, "totalCoinsExpired": expired, "customerCoins": customers, "driverCoins": drivers, "coinsIssuedToday": today, "coinsIssuedThisMonth": month, "activeCoinUsers": accounts, "totalRedemptions": redemptions, "topCustomers": []interface{}{}, "topDrivers": []interface{}{}, "levelDistribution": []interface{}{}}
		JSON(w, r, http.StatusOK, data, "Coin dashboard retrieved")
	}
}
