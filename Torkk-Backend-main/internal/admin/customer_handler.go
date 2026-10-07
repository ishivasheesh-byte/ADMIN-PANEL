package admin

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
)

// UpdateCustomerRequest defines the input payload for updating customer profile details.
type UpdateCustomerRequest struct {
	Name   string `json:"name"`
	Email  string `json:"email"`
	Phone  string `json:"phone"`
	City   string `json:"city"`
	Status string `json:"status"` // "active" or "suspended"
}

// CustomerActionRequest defines the payload for customer moderation (reason, admin tracking).
type CustomerActionRequest struct {
	Reason    string `json:"reason"`
	ActionBy  string `json:"actionBy"`
}

// extractCustomerID parses customer ID from URL path or path value.
func extractCustomerID(r *http.Request) (int, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		for i, part := range parts {
			if part == "customers" && i+1 < len(parts) {
				idStr = parts[i+1]
				break
			}
		}
	}

	id, err := strconv.Atoi(idStr)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid customer ID format")
	}
	return id, nil
}

// SuspendCustomerHandler suspends an active customer.
func SuspendCustomerHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost && r.Method != http.MethodPut {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractCustomerID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_CUSTOMER_ID", "Invalid customer ID format")
			return
		}

		var (
			phone    string
			fullName sql.NullString
			isActive sql.NullBool
		)
		err = db.QueryRowContext(r.Context(),
			"SELECT phone, full_name, is_active FROM users WHERE id = $1", id,
		).Scan(&phone, &fullName, &isActive)
		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "CUSTOMER_NOT_FOUND", "Customer not found")
			return
		} else if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_ERROR", fmt.Sprintf("Database query error: %v", err))
			return
		}

		if isActive.Valid && !isActive.Bool {
			Error(w, r, http.StatusConflict, "CUSTOMER_ALREADY_SUSPENDED", "Customer is already suspended")
			return
		}

		// Ensure customer has no active rides in progress
		var activeRides int
		err = db.QueryRowContext(r.Context(),
			"SELECT COUNT(*) FROM rides WHERE customer_phone = $1 AND status IN ('requested', 'accepted', 'in_progress')",
			phone,
		).Scan(&activeRides)
		if err == nil && activeRides > 0 {
			Error(w, r, http.StatusConflict, "CUSTOMER_ACTIVE_ON_RIDE", "Cannot suspend customer while a ride is active or in progress")
			return
		}

		_, err = db.ExecContext(r.Context(), "UPDATE users SET is_active = FALSE WHERE id = $1", id)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to update customer status")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":     id,
			"phone":  phone,
			"name":   fullName.String,
			"status": "suspended",
		}, "Customer suspended successfully")
	}
}

// ActivateCustomerHandler reactivates a suspended customer.
func ActivateCustomerHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost && r.Method != http.MethodPut {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractCustomerID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_CUSTOMER_ID", "Invalid customer ID format")
			return
		}

		var (
			phone    string
			fullName sql.NullString
			isActive sql.NullBool
		)
		err = db.QueryRowContext(r.Context(),
			"SELECT phone, full_name, is_active FROM users WHERE id = $1", id,
		).Scan(&phone, &fullName, &isActive)
		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "CUSTOMER_NOT_FOUND", "Customer not found")
			return
		} else if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_ERROR", fmt.Sprintf("Database query error: %v", err))
			return
		}

		if isActive.Valid && isActive.Bool {
			Error(w, r, http.StatusConflict, "CUSTOMER_ALREADY_ACTIVE", "Customer is already active")
			return
		}

		_, err = db.ExecContext(r.Context(), "UPDATE users SET is_active = TRUE WHERE id = $1", id)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to reactivate customer")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":     id,
			"phone":  phone,
			"name":   fullName.String,
			"status": "active",
		}, "Customer activated successfully")
	}
}

// BlockCustomerHandler blocks a customer from using the platform.
func BlockCustomerHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost && r.Method != http.MethodPut {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractCustomerID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_CUSTOMER_ID", "Invalid customer ID format")
			return
		}

		res, err := db.ExecContext(r.Context(), "UPDATE users SET is_active = FALSE WHERE id = $1", id)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to block customer")
			return
		}
		rows, _ := res.RowsAffected()
		if rows == 0 {
			Error(w, r, http.StatusNotFound, "CUSTOMER_NOT_FOUND", "Customer not found")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":     id,
			"status": "suspended",
		}, "Customer blocked successfully")
	}
}

// UpdateCustomerHandler updates customer profile fields (name, email, phone, status).
func UpdateCustomerHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut && r.Method != http.MethodPatch {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractCustomerID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_CUSTOMER_ID", "Invalid customer ID format")
			return
		}

		var req UpdateCustomerRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
			return
		}

		sets := []string{}
		params := []interface{}{}

		if req.Name != "" {
			params = append(params, req.Name)
			sets = append(sets, fmt.Sprintf("full_name = $%d", len(params)))
		}
		if req.Email != "" {
			params = append(params, req.Email)
			sets = append(sets, fmt.Sprintf("email = $%d", len(params)))
		}
		if req.Phone != "" {
			params = append(params, req.Phone)
			sets = append(sets, fmt.Sprintf("phone = $%d", len(params)))
		}
		if req.City != "" {
			params = append(params, req.City)
			sets = append(sets, fmt.Sprintf("city = $%d", len(params)))
		}
		if req.Status == "active" || req.Status == "suspended" {
			params = append(params, req.Status == "active")
			sets = append(sets, fmt.Sprintf("is_active = $%d", len(params)))
		}

		if len(sets) == 0 {
			Error(w, r, http.StatusBadRequest, "NO_FIELDS_TO_UPDATE", "No fields provided to update")
			return
		}

		params = append(params, id)
		query := fmt.Sprintf(`
			UPDATE users 
			SET %s 
			WHERE id = $%d 
			RETURNING id, full_name, email, phone, COALESCE(city, '') AS city,
				CASE WHEN COALESCE(is_active, TRUE) THEN 'active' ELSE 'suspended' END AS status
		`, strings.Join(sets, ", "), len(params))

		var (
			retID, retName, retEmail, retPhone, retCity, retStatus sql.NullString
		)
		err = db.QueryRowContext(r.Context(), query, params...).Scan(&retID, &retName, &retEmail, &retPhone, &retCity, &retStatus)
		if err == sql.ErrNoRows {
			Error(w, r, http.StatusNotFound, "CUSTOMER_NOT_FOUND", "Customer not found")
			return
		} else if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", fmt.Sprintf("Database update failed: %v", err))
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id":     id,
			"name":   retName.String,
			"email":  retEmail.String,
			"phone":  retPhone.String,
			"city":   retCity.String,
			"status": retStatus.String,
		}, "Customer profile updated successfully")
	}
}

// DeleteCustomerHandler soft-deletes a customer account.
func DeleteCustomerHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodDelete {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		id, err := extractCustomerID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_CUSTOMER_ID", "Invalid customer ID format")
			return
		}

		res, err := db.ExecContext(r.Context(), `
			UPDATE users 
			SET is_active = FALSE, full_name = COALESCE(full_name, '') || ' (deleted)' 
			WHERE id = $1
		`, id)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "DB_DELETE_FAILED", "Failed to delete customer")
			return
		}
		rows, _ := res.RowsAffected()
		if rows == 0 {
			Error(w, r, http.StatusNotFound, "CUSTOMER_NOT_FOUND", "Customer not found")
			return
		}

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"id": id,
		}, "Customer deleted successfully")
	}
}
