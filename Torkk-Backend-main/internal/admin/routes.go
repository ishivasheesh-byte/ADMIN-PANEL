package admin

import (
	"database/sql"
	"net/http"

	"backend/internal/coin"
	"backend/internal/middleware"
)

// RegisterInternalRoutes registers all /internal/v1/admin/* routes onto the provided ServeMux.
// All internal endpoints are wrapped with the ServiceAuth middleware requiring a valid GO_SERVICE_TOKEN.
func RegisterInternalRoutes(mux *http.ServeMux, db *sql.DB, serviceToken string, version string, coinServices ...*coin.Service) {
	if mux == nil {
		mux = http.DefaultServeMux
	}

	authWrapper := middleware.ServiceAuth(serviceToken)
	// AI chatbot handoff endpoints used by the Node admin API proxy.
	mux.Handle("/admin/chat/conversations", authWrapper(http.HandlerFunc(ChatConversationsHandler(db))))
	mux.Handle("/admin/chat/{id}/history", authWrapper(http.HandlerFunc(ChatHistoryHandler(db))))
	mux.Handle("/admin/chat/{id}/assign", authWrapper(http.HandlerFunc(AssignChatHandler(db))))
	mux.Handle("/admin/chat/{id}/message", authWrapper(http.HandlerFunc(SendChatMessageHandler(db))))
	mux.Handle("/admin/chat/{id}/close", authWrapper(http.HandlerFunc(CloseChatHandler(db))))

	var coinService *coin.Service
	if len(coinServices) > 0 {
		coinService = coinServices[0]
	}

	// GET /internal/v1/admin/health
	healthHandler := http.HandlerFunc(HealthHandler(db, version))
	mux.Handle("/internal/v1/admin/health", authWrapper(healthHandler))

	// Driver Lifecycle Endpoints
	mux.Handle("/internal/v1/admin/drivers/{id}/suspend", authWrapper(http.HandlerFunc(SuspendDriverHandler(db))))
	mux.Handle("/internal/v1/admin/drivers/{id}/activate", authWrapper(http.HandlerFunc(ActivateDriverHandler(db))))
	mux.Handle("/internal/v1/admin/drivers/{id}/force-offline", authWrapper(http.HandlerFunc(ForceOfflineDriverHandler(db))))
	mux.Handle("/internal/v1/admin/drivers/{id}", authWrapper(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodDelete {
			DeleteDriverHandler(db)(w, r)
		} else {
			UpdateDriverHandler(db)(w, r)
		}
	})))

	// Ride Lifecycle Endpoints
	mux.Handle("/internal/v1/admin/rides/{id}/cancel", authWrapper(http.HandlerFunc(CancelRideHandler(db))))
	mux.Handle("/internal/v1/admin/rides/{id}/assign", authWrapper(http.HandlerFunc(AssignRideHandler(db))))
	mux.Handle("/internal/v1/admin/rides/{id}/reassign", authWrapper(http.HandlerFunc(ReassignRideHandler(db))))
	mux.Handle("/internal/v1/admin/rides/{id}/start", authWrapper(http.HandlerFunc(StartRideHandler(db))))
	mux.Handle("/internal/v1/admin/rides/{id}/complete", authWrapper(http.HandlerFunc(CompleteRideHandler(db))))

	// Customer Management Endpoints
	mux.Handle("/internal/v1/admin/customers/{id}/suspend", authWrapper(http.HandlerFunc(SuspendCustomerHandler(db))))
	mux.Handle("/internal/v1/admin/customers/{id}/activate", authWrapper(http.HandlerFunc(ActivateCustomerHandler(db))))
	mux.Handle("/internal/v1/admin/customers/{id}/block", authWrapper(http.HandlerFunc(BlockCustomerHandler(db))))
	mux.Handle("/internal/v1/admin/customers/{id}", authWrapper(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodDelete {
			DeleteCustomerHandler(db)(w, r)
		} else {
			UpdateCustomerHandler(db)(w, r)
		}
	})))

	// Driver KYC Endpoints
	mux.Handle("/internal/v1/admin/drivers/{id}/kyc/approve", authWrapper(http.HandlerFunc(ApproveKycHandler(db))))
	mux.Handle("/internal/v1/admin/drivers/{id}/kyc/reject", authWrapper(http.HandlerFunc(RejectKycHandler(db))))

	// Wallet & Financial Ledger Endpoints
	mux.Handle("/internal/v1/admin/wallet/customer/credit", authWrapper(http.HandlerFunc(CreditCustomerWalletHandler(db))))
	mux.Handle("/internal/v1/admin/wallet/customer/debit", authWrapper(http.HandlerFunc(DebitCustomerWalletHandler(db))))
	mux.Handle("/internal/v1/admin/wallet/driver/credit", authWrapper(http.HandlerFunc(CreditDriverWalletHandler(db))))
	mux.Handle("/internal/v1/admin/wallet/driver/debit", authWrapper(http.HandlerFunc(DebitDriverWalletHandler(db))))
	mux.Handle("/internal/v1/admin/wallet/refund", authWrapper(http.HandlerFunc(RefundWalletHandler(db))))

	// Pricing Endpoints
	mux.Handle("/internal/v1/admin/pricing", authWrapper(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			GetPricingHandler(db)(w, r)
		} else {
			UpdatePricingHandler(db)(w, r)
		}
	})))

	// Subscription Endpoints
	mux.Handle("/internal/v1/admin/subscriptions/assign", authWrapper(http.HandlerFunc(AssignSubscriptionHandler(db))))
	mux.Handle("/internal/v1/admin/subscriptions/cancel", authWrapper(http.HandlerFunc(CancelSubscriptionHandler(db))))

	// Parcel Endpoints
	mux.Handle("/internal/v1/admin/parcels/{id}/cancel", authWrapper(http.HandlerFunc(CancelParcelHandler(db))))
	mux.Handle("/internal/v1/admin/parcel-categories/{id}", authWrapper(http.HandlerFunc(UpdateParcelCategoryHandler(db))))
	mux.Handle("/internal/v1/admin/parcel-pricing/{id}", authWrapper(http.HandlerFunc(UpdateParcelPricingHandler(db))))

	// Authoritative Dashboard Stats Endpoint
	mux.Handle("/internal/v1/admin/dashboard", authWrapper(http.HandlerFunc(DashboardStatsHandler(db))))

	// SOS State Transition & Trigger Endpoints
	mux.Handle("/internal/v1/admin/sos/trigger", authWrapper(http.HandlerFunc(TriggerSosHandler(db))))
	mux.Handle("/internal/v1/admin/sos/{id}/status", authWrapper(http.HandlerFunc(UpdateSosStatusHandler(db))))

	// Customer/driver Coin ledger administration.
	mux.Handle("/internal/v1/admin/coins/credit", authWrapper(CreditCoinsHandler(coinService)))
	mux.Handle("/internal/v1/admin/coins/adjustments", authWrapper(CreditCoinsHandler(coinService)))
	mux.Handle("/internal/v1/admin/coins/dashboard", authWrapper(CoinDashboardHandler(db)))
	mux.Handle("/internal/v1/admin/coins/accounts", authWrapper(CoinAccountsHandler(db)))
	mux.Handle("/internal/v1/admin/coins/accounts/", authWrapper(CoinAccountHandler(db)))
	mux.Handle("/internal/v1/admin/coins/ledger", authWrapper(CoinLedgerHandler(db)))
	mux.Handle("/internal/v1/admin/coins/adjustments/history", authWrapper(CoinAdjustmentsHandler(db)))
}
