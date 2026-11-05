package admin

import (
	"database/sql"
	"encoding/json"
	"net/http"
)

// ApproveKycRequest defines the input payload for approving KYC document(s).
type ApproveKycRequest struct {
	DocID      int    `json:"docId"`
	All        bool   `json:"all"`
	ApprovedBy string `json:"approvedBy"`
}

// RejectKycRequest defines the input payload for rejecting KYC document(s).
type RejectKycRequest struct {
	DocID      int    `json:"docId"`
	All        bool   `json:"all"`
	Status     string `json:"status"` // "REJECTED" (default) or "PENDING" (for re-upload requests)
	Reason     string `json:"reason"`
	RejectedBy string `json:"rejectedBy"`
}

// ApproveKycHandler processes document approval and driver verification.
func ApproveKycHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var req ApproveKycRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}

		// Ensure driver exists
		var driverExists bool
		err = db.QueryRowContext(r.Context(), "SELECT EXISTS(SELECT 1 FROM drivers WHERE id = $1)", driverID).Scan(&driverExists)
		if err != nil || !driverExists {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}

		if req.DocID > 0 {
			res, err := db.ExecContext(r.Context(),
				"UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW() WHERE doc_id = $1 AND driver_id = $2",
				req.DocID, driverID,
			)
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to approve document")
				return
			}
			rows, _ := res.RowsAffected()
			if rows == 0 {
				Error(w, r, http.StatusNotFound, "DOCUMENT_NOT_FOUND", "Document not found for this driver")
				return
			}
		} else if req.All {
			_, err = db.ExecContext(r.Context(),
				"UPDATE driver_documents SET verification_status = 'APPROVED', uploaded_at = NOW() WHERE driver_id = $1",
				driverID,
			)
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to approve documents")
				return
			}
		}

		// Check if required documents are all approved
		var approvedCount int
		_ = db.QueryRowContext(r.Context(),
			`SELECT COUNT(DISTINCT CASE
				WHEN UPPER(doc_type) IN ('DRIVING_LICENCE', 'DRIVING_LICENSE', 'LICENSE') THEN 'license'
				WHEN UPPER(doc_type) IN ('AADHAAR', 'AADHAR') THEN 'aadhaar'
				WHEN UPPER(doc_type) IN ('RC_BOOK', 'RC') THEN 'rc'
				WHEN UPPER(doc_type) IN ('PAN', 'PAN_CARD') THEN 'pan'
				WHEN UPPER(doc_type) IN ('INSURANCE', 'VEHICLE_INSURANCE', 'INSURANCE_CERTIFICATE') THEN 'insurance'
				WHEN UPPER(doc_type) IN ('VEHICLE_PHOTO', 'VEHICLE_PHOTOS', 'VEHICLE_IMAGE', 'VEHICLE_IMAGES') THEN 'vehicle_photos'
				ELSE NULL
			END) FROM driver_documents WHERE driver_id = $1 AND verification_status = 'APPROVED'`,
			driverID,
		).Scan(&approvedCount)

		isFullyVerified := approvedCount >= 6
		_, _ = db.ExecContext(r.Context(), "UPDATE drivers SET is_verified = $1, kyc_status = CASE WHEN $1 THEN 'approved' ELSE 'pending' END WHERE id = $2", isFullyVerified, driverID)

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId":        driverID,
			"docId":           req.DocID,
			"isFullyVerified": isFullyVerified,
			"status":          "APPROVED",
		}, "KYC document approved successfully")
	}
}

// RejectKycHandler marks document(s) as rejected and resets driver verification status.
func RejectKycHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
			return
		}

		driverID, err := extractDriverID(r)
		if err != nil {
			Error(w, r, http.StatusBadRequest, "INVALID_DRIVER_ID", "Invalid driver ID format")
			return
		}

		var req RejectKycRequest
		if r.Body != nil {
			_ = json.NewDecoder(r.Body).Decode(&req)
		}

		// Ensure driver exists
		var driverExists bool
		err = db.QueryRowContext(r.Context(), "SELECT EXISTS(SELECT 1 FROM drivers WHERE id = $1)", driverID).Scan(&driverExists)
		if err != nil || !driverExists {
			Error(w, r, http.StatusNotFound, "DRIVER_NOT_FOUND", "Driver not found")
			return
		}

		targetStatus := req.Status
		if targetStatus == "" {
			targetStatus = "REJECTED"
		}

		if req.DocID > 0 {
			res, err := db.ExecContext(r.Context(),
				"UPDATE driver_documents SET verification_status = $1, uploaded_at = NOW() WHERE doc_id = $2 AND driver_id = $3",
				targetStatus, req.DocID, driverID,
			)
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to update document status")
				return
			}
			rows, _ := res.RowsAffected()
			if rows == 0 {
				Error(w, r, http.StatusNotFound, "DOCUMENT_NOT_FOUND", "Document not found for this driver")
				return
			}
		} else {
			_, err = db.ExecContext(r.Context(),
				"UPDATE driver_documents SET verification_status = $1, uploaded_at = NOW() WHERE driver_id = $2",
				targetStatus, driverID,
			)
			if err != nil {
				Error(w, r, http.StatusInternalServerError, "DB_UPDATE_FAILED", "Failed to update document status")
				return
			}
		}

		// A rejected or re-uploaded required document invalidates full verification.
		_, _ = db.ExecContext(r.Context(), "UPDATE drivers SET is_verified = FALSE, kyc_status = CASE WHEN UPPER($1) = 'REJECTED' THEN 'rejected' ELSE 'pending' END WHERE id = $2", targetStatus, driverID)

		JSON(w, r, http.StatusOK, map[string]interface{}{
			"driverId":   driverID,
			"docId":      req.DocID,
			"isVerified": false,
			"status":     targetStatus,
			"reason":     req.Reason,
		}, "KYC document updated successfully")
	}
}
