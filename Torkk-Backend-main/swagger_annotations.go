package main

// Swagger operation metadata. Keep this file synchronized with the registered HTTP routes.
// @Summary Check Phone
// @Description Check Phone endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/check-phone [post]
func _swaggerOperation001() {}

// @Summary Register
// @Description Register endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/register-user [post]
func _swaggerOperation002() {}

// @Summary Send OTP
// @Description Send OTP endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/request-otp [post]
func _swaggerOperation003() {}

// @Summary Verify OTP
// @Description Verify OTP endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/confirm-otp [post]
func _swaggerOperation004() {}

// @Summary Send OTP
// @Description Send OTP endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/send-otp [post]
func _swaggerOperation005() {}

// @Summary Verify OTP
// @Description Verify OTP endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/verify-otp [post]
func _swaggerOperation006() {}

// @Summary Register
// @Description Register endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/register [post]
func _swaggerOperation007() {}

// @Summary Verify Aadhaar
// @Description Verify Aadhaar endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/aadhaar/verify [post]
func _swaggerOperation008() {}

// @Summary Enable Biometric
// @Description Enable Biometric endpoint.
// @Tags Auth
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/auth/biometric/enable [post]
func _swaggerOperation009() {}

// @Summary Coin Account
// @Description Coin Account endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/account [get]
func _swaggerOperation010() {}

// @Summary Coin History
// @Description Coin History endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/ledger [get]
func _swaggerOperation011() {}

// @Summary Coin History
// @Description Coin History endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/history [get]
func _swaggerOperation012() {}

// @Summary Coin Redeem
// @Description Coin Redeem endpoint.
// @Tags Coins
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/redeem [post]
func _swaggerOperation013() {}

// @Summary Coin Redeem
// @Description Coin Redeem endpoint.
// @Tags Customer
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/customer/coins/redeem-reward [post]
func _swaggerOperation014() {}

// @Summary Coin Rewards
// @Description Coin Rewards endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/reward-catalog [get]
func _swaggerOperation015() {}

// @Summary Coin Rewards
// @Description Coin Rewards endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/rewards [get]
func _swaggerOperation016() {}

// @Summary Coin Milestones
// @Description Coin Milestones endpoint.
// @Tags Customer
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/customer/coins/milestone-progress [get]
func _swaggerOperation017() {}

// @Summary Coin Milestones
// @Description Coin Milestones endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/milestones [get]
func _swaggerOperation018() {}

// @Summary Coin Missions
// @Description Coin Missions endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/coins/daily-missions [get]
func _swaggerOperation019() {}

// @Summary Coin Missions
// @Description Coin Missions endpoint.
// @Tags Coins
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/coins/missions [get]
func _swaggerOperation020() {}

// @Summary Ride Estimate
// @Description Ride Estimate endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/fare-estimate [post]
func _swaggerOperation021() {}

// @Summary Ride Estimate
// @Description Ride Estimate endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/estimate [post]
func _swaggerOperation022() {}

// @Summary Ride Request
// @Description Ride Request endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/create-request [post]
func _swaggerOperation023() {}

// @Summary Ride Request
// @Description Ride Request endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/request [post]
func _swaggerOperation024() {}

// @Summary Ride Match
// @Description Ride Match endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/driver-match [post]
func _swaggerOperation025() {}

// @Summary Ride Match
// @Description Ride Match endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/match [post]
func _swaggerOperation026() {}

// @Summary Ride Status
// @Description Ride Status endpoint.
// @Tags Ride
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/current-status [get]
func _swaggerOperation027() {}

// @Summary Ride Status
// @Description Ride Status endpoint.
// @Tags Ride
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/status [get]
func _swaggerOperation028() {}

// @Summary Ride Cancel
// @Description Ride Cancel endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/cancel-request [post]
func _swaggerOperation029() {}

// @Summary Ride Cancel
// @Description Ride Cancel endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/cancel [post]
func _swaggerOperation030() {}

// @Summary Ride Payment
// @Description Ride Payment endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/payment-update [post]
func _swaggerOperation031() {}

// @Summary Ride Payment
// @Description Ride Payment endpoint.
// @Tags Ride
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/payment [post]
func _swaggerOperation032() {}

// @Summary Payments Create Order
// @Description Payments Create Order endpoint.
// @Tags Payments
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/payments/create-order [post]
func _swaggerOperation033() {}

// @Summary Payments Create Order
// @Description Payments Create Order endpoint.
// @Tags Payments
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/payments/order/create [post]
func _swaggerOperation034() {}

// @Summary Payments Verify
// @Description Payments Verify endpoint.
// @Tags Payments
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/payments/verify [post]
func _swaggerOperation035() {}

// @Summary Payments Verify
// @Description Payments Verify endpoint.
// @Tags Payments
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/payments/transaction/verify [post]
func _swaggerOperation036() {}

// @Summary Liveness Verify
// @Description Liveness Verify endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/liveness/check [post]
func _swaggerOperation037() {}

// @Summary Liveness Verify
// @Description Liveness Verify endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/liveness [post]
func _swaggerOperation038() {}

// @Summary Aadhaar Generate OTP
// @Description Aadhaar Generate OTP endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/aadhaar/otp/request [post]
func _swaggerOperation039() {}

// @Summary Aadhaar Submit OTP
// @Description Aadhaar Submit OTP endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/aadhaar/otp/verify [post]
func _swaggerOperation040() {}

// @Summary Digilocker Initialize
// @Description Digilocker Initialize endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/digilocker/start [post]
func _swaggerOperation041() {}

// @Summary Digilocker Download
// @Description Digilocker Download endpoint.
// @Tags Kyc
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/kyc/digilocker/fetch [post]
func _swaggerOperation042() {}

// @Summary Wallet Balance
// @Description Wallet Balance endpoint.
// @Tags Wallet
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/balance [get]
func _swaggerOperation043() {}

// @Summary Wallet Balance
// @Description Wallet Balance endpoint.
// @Tags Wallet
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/current-balance [get]
func _swaggerOperation044() {}

// @Summary Wallet Transactions
// @Description Wallet Transactions endpoint.
// @Tags Wallet
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/transactions [get]
func _swaggerOperation045() {}

// @Summary Wallet Transactions
// @Description Wallet Transactions endpoint.
// @Tags Wallet
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/transaction-history [get]
func _swaggerOperation046() {}

// @Summary Wallet Add Money
// @Description Wallet Add Money endpoint.
// @Tags Wallet
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/add-money [post]
func _swaggerOperation047() {}

// @Summary Wallet Add Money
// @Description Wallet Add Money endpoint.
// @Tags Wallet
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/fund-account [post]
func _swaggerOperation048() {}

// @Summary Wallet Verify Payment
// @Description Wallet Verify Payment endpoint.
// @Tags Wallet
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/verify-payment [post]
func _swaggerOperation049() {}

// @Summary Wallet Verify Payment
// @Description Wallet Verify Payment endpoint.
// @Tags Wallet
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/payment/verify [post]
func _swaggerOperation050() {}

// @Summary Wallet Pay Ride
// @Description Wallet Pay Ride endpoint.
// @Tags Wallet
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/pay-ride [post]
func _swaggerOperation051() {}

// @Summary Wallet Pay Ride
// @Description Wallet Pay Ride endpoint.
// @Tags Wallet
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/wallet/ride-payment [post]
func _swaggerOperation052() {}

// @Summary SOS
// @Description SOS endpoint.
// @Tags Safety
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/safety/sos [post]
func _swaggerOperation053() {}

// @Summary Get Contacts
// @Description Get Contacts endpoint.
// @Tags User
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/user/emergency-contacts [get]
func _swaggerOperation054() {}

// @Summary Save Contacts
// @Description Save Contacts endpoint.
// @Tags User
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/user/emergency-contacts/save [post]
func _swaggerOperation055() {}

// @Summary Ride History
// @Description Ride History endpoint.
// @Tags Ride
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/ride/past-trips [get]
func _swaggerOperation056() {}

// @Summary Ride History
// @Description Ride History endpoint.
// @Tags Customer
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/customer/rides [get]
func _swaggerOperation057() {}

// @Summary Update Current Location
// @Description Update Current Location endpoint.
// @Tags User
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/user/location/current [post]
func _swaggerOperation058() {}

// @Summary Driver Register
// @Description Driver Register endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/register [post]
func _swaggerOperation059() {}

// @Summary Driver Register
// @Description Driver Register endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/onboarding/register [post]
func _swaggerOperation060() {}

// @Summary Driver Check Phone
// @Description Driver Check Phone endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/check-phone [post]
func _swaggerOperation061() {}

// @Summary Driver Check Phone
// @Description Driver Check Phone endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/auth/check-phone [post]
func _swaggerOperation062() {}

// @Summary Driver Active Rides
// @Description Driver Active Rides endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/rides/active [get]
func _swaggerOperation063() {}

// @Summary Driver Active Rides
// @Description Driver Active Rides endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/rides/active [post]
func _swaggerOperation064() {}

// @Summary Driver Active Rides
// @Description Driver Active Rides endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/active-rides [get]
func _swaggerOperation065() {}

// @Summary Driver Active Rides
// @Description Driver Active Rides endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/active-rides [post]
func _swaggerOperation066() {}

// @Summary Driver Accept Ride
// @Description Driver Accept Ride endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/accept-ride [post]
func _swaggerOperation067() {}

// @Summary Driver Accept Ride
// @Description Driver Accept Ride endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride/accept [post]
func _swaggerOperation068() {}

// @Summary Driver Update Location
// @Description Driver Update Location endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/location/update [post]
func _swaggerOperation069() {}

// @Summary Driver Update Location
// @Description Driver Update Location endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/update-location [post]
func _swaggerOperation070() {}

// @Summary FCMToken
// @Description FCMToken endpoint.
// @Tags Notifications
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/notifications/fcm-token [post]
func _swaggerOperation071() {}

// @Summary Driver Online Status
// @Description Driver Online Status endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/status/online [post]
func _swaggerOperation072() {}

// @Summary Driver Online Status
// @Description Driver Online Status endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/online-status [post]
func _swaggerOperation073() {}

// @Summary Driver Upload Profile Photo
// @Description Driver Upload Profile Photo endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/profile/photo [post]
func _swaggerOperation074() {}

// @Summary Driver Upload Profile Photo
// @Description Driver Upload Profile Photo endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/upload-photo [post]
func _swaggerOperation075() {}

// @Summary Driver Update Vehicle Type
// @Description Driver Update Vehicle Type endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/vehicle/type [post]
func _swaggerOperation076() {}

// @Summary Driver Update Vehicle Type
// @Description Driver Update Vehicle Type endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/update-vehicle [post]
func _swaggerOperation077() {}

// @Summary Driver Verify OTP
// @Description Driver Verify OTP endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/auth/verify-otp [post]
func _swaggerOperation078() {}

// @Summary Driver Verify OTP
// @Description Driver Verify OTP endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/verify-otp [post]
func _swaggerOperation079() {}

// @Summary Driver Verify DL
// @Description Driver Verify DL endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/documents/license/verify [post]
func _swaggerOperation080() {}

// @Summary Driver Verify DL
// @Description Driver Verify DL endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/verify-dl [post]
func _swaggerOperation081() {}

// @Summary Driver Verify RC
// @Description Driver Verify RC endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/documents/rc/verify [post]
func _swaggerOperation082() {}

// @Summary Driver Verify RC
// @Description Driver Verify RC endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/verify-rc [post]
func _swaggerOperation083() {}

// @Summary Driver Start Ride
// @Description Driver Start Ride endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride/start [post]
func _swaggerOperation084() {}

// @Summary Driver Start Ride
// @Description Driver Start Ride endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/start-ride [post]
func _swaggerOperation085() {}

// @Summary Driver Pickup Customer
// @Description Driver Pickup Customer endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride/pickup [post]
func _swaggerOperation086() {}

// @Summary Driver Pickup Customer
// @Description Driver Pickup Customer endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/pickup-customer [post]
func _swaggerOperation087() {}

// @Summary Driver Complete Ride
// @Description Driver Complete Ride endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride/complete [post]
func _swaggerOperation088() {}

// @Summary Driver Complete Ride
// @Description Driver Complete Ride endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/complete-ride [post]
func _swaggerOperation089() {}

// @Summary Driver Reached
// @Description Driver Reached endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride/reached-pickup [post]
func _swaggerOperation090() {}

// @Summary Driver Reached
// @Description Driver Reached endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/reached [post]
func _swaggerOperation091() {}

// @Summary Driver Set Payment Method
// @Description Driver Set Payment Method endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/payment/method [post]
func _swaggerOperation092() {}

// @Summary Driver Set Payment Method
// @Description Driver Set Payment Method endpoint.
// @Tags Driver
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/set-payment-method [post]
func _swaggerOperation093() {}

// @Summary Driver Trips
// @Description Driver Trips endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/trips/history [get]
func _swaggerOperation094() {}

// @Summary Driver Trips
// @Description Driver Trips endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/trips [get]
func _swaggerOperation095() {}

// @Summary Driver Earnings
// @Description Driver Earnings endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/earnings/summary [get]
func _swaggerOperation096() {}

// @Summary Driver Earnings
// @Description Driver Earnings endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/earnings [get]
func _swaggerOperation097() {}

// @Summary Driver Wallet
// @Description Driver Wallet endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/wallet/balance [get]
func _swaggerOperation098() {}

// @Summary Driver Wallet
// @Description Driver Wallet endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/wallet [get]
func _swaggerOperation099() {}

// @Summary Driver Profile
// @Description Driver Profile endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/profile/details [get]
func _swaggerOperation100() {}

// @Summary Driver Profile
// @Description Driver Profile endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/profile [get]
func _swaggerOperation101() {}

// @Summary Driver Ride
// @Description Driver Ride endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride/details [get]
func _swaggerOperation102() {}

// @Summary Driver Ride
// @Description Driver Ride endpoint.
// @Tags Driver
// @Produce json
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /api/driver/ride [get]
func _swaggerOperation103() {}

// @Summary Admin health
// @Description Admin health endpoint.
// @Tags Admin
// @Produce json
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/health [get]
func _swaggerOperation104() {}

// @Summary Suspend driver
// @Description Suspend driver endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id}/suspend [post]
func _swaggerOperation105() {}

// @Summary Activate driver
// @Description Activate driver endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id}/activate [post]
func _swaggerOperation106() {}

// @Summary Force driver offline
// @Description Force driver offline endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id}/force-offline [post]
func _swaggerOperation107() {}

// @Summary Manage driver
// @Description Manage driver endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id} [put]
func _swaggerOperation108() {}

// @Summary Manage driver
// @Description Manage driver endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id} [patch]
func _swaggerOperation109() {}

// @Summary Manage driver
// @Description Manage driver endpoint.
// @Tags Admin
// @Produce json
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id} [delete]
func _swaggerOperation110() {}

// @Summary Cancel ride
// @Description Cancel ride endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/rides/{id}/cancel [post]
func _swaggerOperation111() {}

// @Summary Assign ride
// @Description Assign ride endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/rides/{id}/assign [post]
func _swaggerOperation112() {}

// @Summary Reassign ride
// @Description Reassign ride endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/rides/{id}/reassign [post]
func _swaggerOperation113() {}

// @Summary Start ride
// @Description Start ride endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/rides/{id}/start [post]
func _swaggerOperation114() {}

// @Summary Complete ride
// @Description Complete ride endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/rides/{id}/complete [post]
func _swaggerOperation115() {}

// @Summary Suspend customer
// @Description Suspend customer endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/customers/{id}/suspend [post]
func _swaggerOperation116() {}

// @Summary Activate customer
// @Description Activate customer endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/customers/{id}/activate [post]
func _swaggerOperation117() {}

// @Summary Block customer
// @Description Block customer endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/customers/{id}/block [post]
func _swaggerOperation118() {}

// @Summary Manage customer
// @Description Manage customer endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/customers/{id} [put]
func _swaggerOperation119() {}

// @Summary Manage customer
// @Description Manage customer endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/customers/{id} [patch]
func _swaggerOperation120() {}

// @Summary Manage customer
// @Description Manage customer endpoint.
// @Tags Admin
// @Produce json
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/customers/{id} [delete]
func _swaggerOperation121() {}

// @Summary Approve driver KYC
// @Description Approve driver KYC endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id}/kyc/approve [post]
func _swaggerOperation122() {}

// @Summary Reject driver KYC
// @Description Reject driver KYC endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/drivers/{id}/kyc/reject [post]
func _swaggerOperation123() {}

// @Summary Credit customer wallet
// @Description Credit customer wallet endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/wallet/customer/credit [post]
func _swaggerOperation124() {}

// @Summary Debit customer wallet
// @Description Debit customer wallet endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/wallet/customer/debit [post]
func _swaggerOperation125() {}

// @Summary Credit driver wallet
// @Description Credit driver wallet endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/wallet/driver/credit [post]
func _swaggerOperation126() {}

// @Summary Debit driver wallet
// @Description Debit driver wallet endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/wallet/driver/debit [post]
func _swaggerOperation127() {}

// @Summary Refund wallet transaction
// @Description Refund wallet transaction endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/wallet/refund [post]
func _swaggerOperation128() {}

// @Summary Manage pricing
// @Description Manage pricing endpoint.
// @Tags Admin
// @Produce json
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/pricing [get]
func _swaggerOperation129() {}

// @Summary Manage pricing
// @Description Manage pricing endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/pricing [put]
func _swaggerOperation130() {}

// @Summary Manage pricing
// @Description Manage pricing endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/pricing [post]
func _swaggerOperation131() {}

// @Summary Assign subscription
// @Description Assign subscription endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/subscriptions/assign [post]
func _swaggerOperation132() {}

// @Summary Cancel subscription
// @Description Cancel subscription endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/subscriptions/cancel [post]
func _swaggerOperation133() {}

// @Summary Cancel parcel
// @Description Cancel parcel endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/parcels/{id}/cancel [post]
func _swaggerOperation134() {}

// @Summary Update parcel category
// @Description Update parcel category endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/parcel-categories/{id} [put]
func _swaggerOperation135() {}

// @Summary Update parcel category
// @Description Update parcel category endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/parcel-categories/{id} [post]
func _swaggerOperation136() {}

// @Summary Update parcel pricing
// @Description Update parcel pricing endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/parcel-pricing/{id} [put]
func _swaggerOperation137() {}

// @Summary Update parcel pricing
// @Description Update parcel pricing endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/parcel-pricing/{id} [post]
func _swaggerOperation138() {}

// @Summary Get admin dashboard stats
// @Description Get admin dashboard stats endpoint.
// @Tags Admin
// @Produce json
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/dashboard [get]
func _swaggerOperation139() {}

// @Summary Trigger SOS
// @Description Trigger SOS endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/sos/trigger [post]
func _swaggerOperation140() {}

// @Summary Update SOS status
// @Description Update SOS status endpoint.
// @Tags Admin
// @Produce json
// @Param request body map[string]interface{} false "Request payload"
// @Param id path string true "Id identifier"
// @Security AdminServiceAuth && AdminServiceName
// @Success 200 {object} JSONObject "Successful response"
// @Failure 400 {object} JSONObject "Invalid request"
// @Router /internal/v1/admin/sos/{id}/status [post]
func _swaggerOperation141() {}
