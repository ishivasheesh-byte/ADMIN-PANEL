package routes

import (
	"net/http"
	"path/filepath"

	httpSwagger "github.com/swaggo/http-swagger"
)

// Handlers defines the bound HTTP handler functions across all backend modules.
type Handlers struct {
	CheckPhone          http.HandlerFunc
	Register            http.HandlerFunc
	SendOTP             http.HandlerFunc
	VerifyOTP           http.HandlerFunc
	CoinAccount         http.HandlerFunc
	CoinHistory         http.HandlerFunc
	CoinRedeem          http.HandlerFunc
	CoinRewards         http.HandlerFunc
	CoinMilestones      http.HandlerFunc
	CoinMissions        http.HandlerFunc
	VerifyAadhaar       http.HandlerFunc
	EnableBiometric     http.HandlerFunc
	RideEstimate        http.HandlerFunc
	RideRequest         http.HandlerFunc
	RideMatch           http.HandlerFunc
	RideStatus          http.HandlerFunc
	RideCancel          http.HandlerFunc
	RidePayment         http.HandlerFunc
	PaymentsCreateOrder http.HandlerFunc
	PaymentsVerify      http.HandlerFunc
	LivenessVerify      http.HandlerFunc
	AadhaarGenerateOTP  http.HandlerFunc
	AadhaarSubmitOTP    http.HandlerFunc
	DigilockerInitialize http.HandlerFunc
	DigilockerDownload  http.HandlerFunc
	WalletBalance       http.HandlerFunc
	WalletTransactions  http.HandlerFunc
	WalletAddMoney      http.HandlerFunc
	WalletVerifyPayment http.HandlerFunc
	WalletPayRide       http.HandlerFunc
	SOS                 http.HandlerFunc
	GetContacts         http.HandlerFunc
	SaveContacts        http.HandlerFunc
	RideHistory         http.HandlerFunc
	UpdateCurrentLocation http.HandlerFunc

	DriverRegister           http.HandlerFunc
	DriverCheckPhone         http.HandlerFunc
	DriverActiveRides        http.HandlerFunc
	DriverAcceptRide         http.HandlerFunc
	DriverUpdateLocation     http.HandlerFunc
	FCMToken                 http.HandlerFunc
	DriverOnlineStatus       http.HandlerFunc
	DriverUploadProfilePhoto http.HandlerFunc
	DriverUpdateVehicleType  http.HandlerFunc
	DriverVerifyOTP          http.HandlerFunc
	DriverVerifyDL           http.HandlerFunc
	DriverVerifyRC           http.HandlerFunc
	DriverStartRide          http.HandlerFunc
	DriverPickupCustomer     http.HandlerFunc
	DriverCompleteRide       http.HandlerFunc
	DriverReached            http.HandlerFunc
	DriverSetPaymentMethod   http.HandlerFunc
	DriverTrips              http.HandlerFunc
	DriverEarnings           http.HandlerFunc
	DriverWallet             http.HandlerFunc
	DriverProfile            http.HandlerFunc
	DriverRide               http.HandlerFunc
}

// RouteBindings is an alias for Handlers.
type RouteBindings = Handlers

// Register mounts all API routes to the default HTTP ServeMux.
func Register(h Handlers) {
	// Customer Auth
	http.HandleFunc("/api/auth/check-phone", h.CheckPhone)
	http.HandleFunc("/api/auth/register-user", h.Register)
	http.HandleFunc("/api/auth/request-otp", h.SendOTP)
	http.HandleFunc("/api/auth/confirm-otp", h.VerifyOTP)
	http.HandleFunc("/api/auth/send-otp", h.SendOTP)
	http.HandleFunc("/api/auth/verify-otp", h.VerifyOTP)
	http.HandleFunc("/api/auth/register", h.Register)
	http.HandleFunc("/api/kyc/aadhaar/verify", h.VerifyAadhaar)
	http.HandleFunc("/api/auth/biometric/enable", h.EnableBiometric)

	// Coins
	http.HandleFunc("/api/coins/account", h.CoinAccount)
	http.HandleFunc("/api/coins/ledger", h.CoinHistory)
	http.HandleFunc("/api/coins/history", h.CoinHistory)
	http.HandleFunc("/api/coins/redeem", h.CoinRedeem)
	http.HandleFunc("/api/customer/coins/redeem-reward", h.CoinRedeem)
	http.HandleFunc("/api/coins/reward-catalog", h.CoinRewards)
	http.HandleFunc("/api/coins/rewards", h.CoinRewards)
	http.HandleFunc("/api/customer/coins/milestone-progress", h.CoinMilestones)
	http.HandleFunc("/api/coins/milestones", h.CoinMilestones)
	http.HandleFunc("/api/driver/coins/daily-missions", h.CoinMissions)
	http.HandleFunc("/api/coins/missions", h.CoinMissions)

	// Rides
	http.HandleFunc("/api/ride/fare-estimate", h.RideEstimate)
	http.HandleFunc("/api/ride/estimate", h.RideEstimate)
	http.HandleFunc("/api/ride/create-request", h.RideRequest)
	http.HandleFunc("/api/ride/request", h.RideRequest)
	http.HandleFunc("/api/ride/driver-match", h.RideMatch)
	http.HandleFunc("/api/ride/match", h.RideMatch)
	http.HandleFunc("/api/ride/current-status", h.RideStatus)
	http.HandleFunc("/api/ride/status", h.RideStatus)
	http.HandleFunc("/api/ride/cancel-request", h.RideCancel)
	http.HandleFunc("/api/ride/cancel", h.RideCancel)
	http.HandleFunc("/api/ride/payment-update", h.RidePayment)
	http.HandleFunc("/api/ride/payment", h.RidePayment)

	// Payments
	http.HandleFunc("/api/payments/create-order", h.PaymentsCreateOrder)
	http.HandleFunc("/api/payments/order/create", h.PaymentsCreateOrder)
	http.HandleFunc("/api/payments/verify", h.PaymentsVerify)
	http.HandleFunc("/api/payments/transaction/verify", h.PaymentsVerify)

	// KYC
	http.HandleFunc("/api/kyc/liveness/check", h.LivenessVerify)
	http.HandleFunc("/api/kyc/liveness", h.LivenessVerify)
	http.HandleFunc("/api/kyc/aadhaar/otp/request", h.AadhaarGenerateOTP)
	http.HandleFunc("/api/kyc/aadhaar/otp/verify", h.AadhaarSubmitOTP)
	http.HandleFunc("/api/kyc/digilocker/start", h.DigilockerInitialize)
	http.HandleFunc("/api/kyc/digilocker/fetch", h.DigilockerDownload)

	// Wallet
	http.HandleFunc("/api/wallet/balance", h.WalletBalance)
	http.HandleFunc("/api/wallet/current-balance", h.WalletBalance)
	http.HandleFunc("/api/wallet/transactions", h.WalletTransactions)
	http.HandleFunc("/api/wallet/transaction-history", h.WalletTransactions)
	http.HandleFunc("/api/wallet/add-money", h.WalletAddMoney)
	http.HandleFunc("/api/wallet/fund-account", h.WalletAddMoney)
	http.HandleFunc("/api/wallet/verify-payment", h.WalletVerifyPayment)
	http.HandleFunc("/api/wallet/payment/verify", h.WalletVerifyPayment)
	http.HandleFunc("/api/wallet/pay-ride", h.WalletPayRide)
	http.HandleFunc("/api/wallet/ride-payment", h.WalletPayRide)

	// Customer Safety & Location
	http.HandleFunc("/api/safety/sos", h.SOS)
	http.HandleFunc("/api/user/emergency-contacts", h.GetContacts)
	http.HandleFunc("/api/user/emergency-contacts/save", h.SaveContacts)
	http.HandleFunc("/api/ride/past-trips", h.RideHistory)
	http.HandleFunc("/api/customer/rides", h.RideHistory)
	http.HandleFunc("/api/user/location/current", h.UpdateCurrentLocation)

	// Driver APIs
	http.HandleFunc("/api/driver/register", h.DriverRegister)
	http.HandleFunc("/api/driver/onboarding/register", h.DriverRegister)
	http.HandleFunc("/api/driver/check-phone", h.DriverCheckPhone)
	http.HandleFunc("/api/driver/auth/check-phone", h.DriverCheckPhone)
	http.HandleFunc("/api/driver/rides/active", h.DriverActiveRides)
	http.HandleFunc("/api/driver/active-rides", h.DriverActiveRides)
	http.HandleFunc("/api/driver/accept-ride", h.DriverAcceptRide)
	http.HandleFunc("/api/driver/ride/accept", h.DriverAcceptRide)
	http.HandleFunc("/api/driver/location/update", h.DriverUpdateLocation)
	http.HandleFunc("/api/driver/update-location", h.DriverUpdateLocation)
	http.HandleFunc("/api/notifications/fcm-token", h.FCMToken)
	http.HandleFunc("/api/driver/status/online", h.DriverOnlineStatus)
	http.HandleFunc("/api/driver/online-status", h.DriverOnlineStatus)
	http.HandleFunc("/api/driver/profile/photo", h.DriverUploadProfilePhoto)
	http.HandleFunc("/api/driver/upload-photo", h.DriverUploadProfilePhoto)
	http.HandleFunc("/api/driver/vehicle/type", h.DriverUpdateVehicleType)
	http.HandleFunc("/api/driver/update-vehicle", h.DriverUpdateVehicleType)
	http.HandleFunc("/api/driver/auth/verify-otp", h.DriverVerifyOTP)
	http.HandleFunc("/api/driver/verify-otp", h.DriverVerifyOTP)
	http.HandleFunc("/api/driver/documents/license/verify", h.DriverVerifyDL)
	http.HandleFunc("/api/driver/verify-dl", h.DriverVerifyDL)
	http.HandleFunc("/api/driver/documents/rc/verify", h.DriverVerifyRC)
	http.HandleFunc("/api/driver/verify-rc", h.DriverVerifyRC)
	http.HandleFunc("/api/driver/ride/start", h.DriverStartRide)
	http.HandleFunc("/api/driver/start-ride", h.DriverStartRide)
	http.HandleFunc("/api/driver/ride/pickup", h.DriverPickupCustomer)
	http.HandleFunc("/api/driver/pickup-customer", h.DriverPickupCustomer)
	http.HandleFunc("/api/driver/ride/complete", h.DriverCompleteRide)
	http.HandleFunc("/api/driver/complete-ride", h.DriverCompleteRide)
	http.HandleFunc("/api/driver/ride/reached-pickup", h.DriverReached)
	http.HandleFunc("/api/driver/reached", h.DriverReached)
	http.HandleFunc("/api/driver/payment/method", h.DriverSetPaymentMethod)
	http.HandleFunc("/api/driver/set-payment-method", h.DriverSetPaymentMethod)
	http.HandleFunc("/api/driver/trips/history", h.DriverTrips)
	http.HandleFunc("/api/driver/trips", h.DriverTrips)
	http.HandleFunc("/api/driver/earnings/summary", h.DriverEarnings)
	http.HandleFunc("/api/driver/earnings", h.DriverEarnings)
	http.HandleFunc("/api/driver/wallet/balance", h.DriverWallet)
	http.HandleFunc("/api/driver/wallet", h.DriverWallet)
	http.HandleFunc("/api/driver/profile/details", h.DriverProfile)
	http.HandleFunc("/api/driver/profile", h.DriverProfile)
	http.HandleFunc("/api/driver/ride/details", h.DriverRide)
	http.HandleFunc("/api/driver/ride", h.DriverRide)

	// Swagger
	http.Handle("/swagger/", httpSwagger.WrapHandler)

	// Attachments File Server
	root := filepath.Clean("attachments")
	http.Handle("/files/attachments/", http.StripPrefix("/files/attachments", http.FileServer(http.Dir(root))))
}

// Install alias for Register.
func Install(h Handlers) {
	Register(h)
}

// Mount alias for Register.
func Mount(h Handlers) {
	Register(h)
}
