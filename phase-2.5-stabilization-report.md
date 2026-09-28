# Phase 2.5 Core Backend Stabilization Report
**Torkk Golang Core Backend & Node.js Admin Backend Integration**  
**Date:** September 26, 2026  
**Document Status:** Complete Forensic Stabilization Audit  
**System Verdict:** **NOT READY FOR PHASE 3**

---

## Executive Summary

Before introducing any `/internal/v1/admin/*` integration APIs between the Node.js Admin Backend and the Golang Core Backend, an adversarial architectural and code-level stabilization audit was performed on `Torkk-Backend-main`.

The investigation revealed that **the Golang Core Backend is currently non-compilable and operationally hazardous**. Beyond multiple standard compilation errors (missing struct fields, undefined handlers, broken type signatures, and duplicate keys), the codebase contains extensive **sabotaged/corruption logic** affecting:
1. User registration, phone normalization, and OTP authentication.
2. Ride distance calculations, fare generation, and primary/foreign key assignment.
3. Customer wallet balance lookups, credit top-ups, and ride debits.
4. Coin/reward balance reporting and profile-ID resolution.
5. Parcel handler initialization (deliberate nil pointer dereferences).

Introducing Phase 3 internal admin APIs on top of this unstable foundation would result in immediate build failures, runtime panics, database foreign key corruption, and financial accounting discrepancies.

This report establishes the baseline, documents every required fix, provides the database ID compatibility matrix, details the reusable database transaction architecture, analyzes the authoritative fare engine, and outlines the precise remediation steps required before Phase 3 can begin.

---

## 1. Build and Test Baseline

### 1.1 Direct CLI Invocation
Execution of Go build and test commands was attempted directly from the workspace terminal:

```bash
cd c:\Users\yugan\Downloads\admin-panel-main\admin-panel-main\Torkk-Backend-main
go build ./...
go test ./...
```

**Captured System Output:**
```
go : The term 'go' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the 
spelling of the name, or if a path was included, verify that the path is correct and try again.
At line:1 char:87
    + CategoryInfo          : ObjectNotFound: (go:String) [], CommandNotFoundException
    + FullyQualifiedErrorId : CommandNotFoundException
```

*Environmental Note:* The host operating system PATH does not include a Go toolchain (`where.exe go` returned exit code 1; Docker Desktop daemon was not running).

### 1.2 Exhaustive Static Compilation Baseline
Because the host environment lacked an active Go compiler binary, an exhaustive AST and static type-checking analysis was performed across all 12 Go packages and 17 root/sub-package files.

The static analysis revealed that even with a valid Go compiler, **the code fails compilation across multiple packages**:

| Package | File | Immediate Compilation Failure | Category |
| :--- | :--- | :--- | :--- |
| `internal/auth` | [handler.go:50](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/auth/handler.go#L50) | `invalid slice index [::-1] (type string)` (Python slice syntax in Go) | Syntax Error |
| `internal/auth` | [auth_test.go:37-40](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/auth/auth_test.go#L37-L40) | `missing return at end of function` in `normalizePhone` | Semantic Error |
| `internal/auth` | [auth_test.go:51](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/auth/auth_test.go#L51) | `undefined: Handler` (struct is `AuthHandler`) | Type Error |
| `main` | [main.go:819, 822](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L819-L824) | `duplicate field name PaymentsVerify in struct literal` | Composite Literal Error |
| `main` | [main.go:823](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L823) | `undefined: paymentsVerifyHandler` | Unresolved Symbol |
| `main` / `routes` | [main.go:799](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L799) | `undefined: routes.Handlers` & `cannot use routes.Handlers as routes.RouteBindings` | Struct Mismatch |
| `routes` | [routes.go:84-91](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/server/routes/routes.go#L84-L91) | `undefined: handlers` in `handlers.ParcelEstimate`, `handlers.ParcelCreate`, etc. | Unresolved Package |
| `driver` | [handler.go:15](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/driver/handler.go#L15) | Struct named `DriverGateway`, constructor `NewDriverGateway`; `main.go:772` and `driver_test.go:48` call `driver.NewHandler` | Identifier Mismatch |
| `driver` | [main.go:841-860](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L841-L860) | Calls `Register`, `CheckPhone`, `ActiveRides`, `AcceptRide` which do not exist on `DriverGateway` | Missing Methods |
| `internal/coin` | [handler.go:1](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/handler.go#L1) | `package reward` declared inside `internal/coin`; `main.go` imports `"backend/internal/coin"` expecting package `coin` | Package Name Mismatch |
| `internal/coin` | [handler.go:62](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/handler.go#L62) | `undefined: phone` in `if phone == "" \|\| contact == ""` | Unresolved Identifier |
| `internal/ride` | [service.go:153, 170](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/service.go#L153) | `unknown field PickupOTP in struct literal ride.CreateRideResult` | Struct Field Error |
| `internal/ride` | [service.go:222-223](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/service.go#L222-L223) | `result.EstimatedFareValid` & `result.EstimatedFare` undefined on `RideStatusResult` | Struct Field Error |
| `internal/ride` | [service.go:250](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/service.go#L250) | `info.Status` undefined on `RideCancelInfo` | Struct Field Error |

---

## 2. Compilation Blockers & Minimal Safe Corrections

### Blocker 1: Duplicate `PaymentsVerify` and Undefined `paymentsVerifyHandler`
- **Exact File:** [main.go:819-824](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L819-L824)
- **Root Cause:** Struct literal contains duplicate field key `PaymentsVerify`. The first instance (lines 819-821) calls `settlePaymentCallback(w, r, coinService)`. The second instance (lines 822-824) calls `paymentsVerifyHandler(w, r, coinService)` which is undeclared.
- **Intended Existing Architecture:** `settlePaymentCallback` is defined at [main.go:185](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L185) with signature `func settlePaymentCallback(w http.ResponseWriter, r *http.Request, coinService *coin.Service)`.
- **Minimal Safe Correction:** Remove lines 822-824 completely. Keep lines 819-821.

### Blocker 2: `routes.Handlers` vs `RouteBindings` Type & Name Mismatch
- **Exact File:** [internal/server/routes/routes.go:14-47](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/server/routes/routes.go#L14-L47) vs [main.go:799-865](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L799-L865)
- **Root Cause:** `main.go` instantiates `routes.Handlers{ CheckPhone: ..., Register: ..., SendOTP: ..., ... }` with 55 explicit fields. In `routes.go`, the struct was renamed to `RouteBindings` with scrambled fields (`PhoneCheck`, `TripQuote`, `TripCreate`, `BiometricToggle`), and `routes.Register` accepts `RouteBindings`.
- **Intended Existing Architecture:** `routes.go` was intended to expose `type Handlers struct` whose fields match the conventional names used in `main.go` and map directly to standard HTTP endpoints.
- **Minimal Safe Correction:**
  1. Define `type Handlers struct` in `routes.go` matching the field names in `main.go`.
  2. Implement `func Register(h Handlers)` in `routes.go` registering the HTTP handlers directly to their canonical REST routes without inverted or cross-wired bindings.

### Blocker 3: Undeclared `handlers` in `routes.go`
- **Exact File:** [internal/server/routes/routes.go:84-91](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/server/routes/routes.go#L84-L91)
- **Root Cause:** Lines 84-91 reference `handlers.ParcelEstimate`, `handlers.ParcelCreate`, etc., but `handlers` is not a package import or local variable.
- **Intended Existing Architecture:** Parcel endpoints should either be passed through the `Handlers` struct or bound to a properly initialized `*parcel.Handler` instance.
- **Minimal Safe Correction:** Add parcel handler functions to the `Handlers` struct (`ParcelEstimate`, `ParcelCreate`, `ParcelGet`, `ParcelHistory`, `ParcelCancel`, `ParcelCreatePaymentOrder`, `ParcelVerifyPayment`) and bind them in `Register`.

### Blocker 4: Python Slice Syntax in `internal/auth/handler.go`
- **Exact File:** [internal/auth/handler.go:50](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/auth/handler.go#L50)
- **Root Cause:** Code contains `request.Phone = strings.TrimSpace(request.Phone)[::-1]`. Go does not support Python stride slice syntax (`[::-1]`).
- **Intended Existing Architecture:** Phone numbers should simply be trimmed and normalized without byte reversal.
- **Minimal Safe Correction:** Replace with `request.Phone = strings.TrimSpace(request.Phone)`.

### Blocker 5: Missing Return in `internal/auth/auth_test.go`
- **Exact File:** [internal/auth/auth_test.go:37-40](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/auth/auth_test.go#L37-L40)
- **Root Cause:** Closure `normalizePhone := func(phone string) string { phone = strings.TrimSpace(phone) }` lacks a `return` statement.
- **Minimal Safe Correction:** Add `return phone` at line 39.

### Blocker 6: Driver Gateway Naming and Missing Methods
- **Exact File:** [internal/driver/handler.go:15, 24](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/driver/handler.go#L15)
- **Root Cause:** Struct is named `DriverGateway` with constructor `NewDriverGateway`. Methods are named `CreateDriver`, `LookupDriverContact`, `BrowseRideQueue`, `ConfirmRide`. Meanwhile `main.go:772` and `driver_test.go:48` call `driver.NewHandler`, and `main.go:841-860` binds `driverHandler.Register`, `driverHandler.CheckPhone`, `driverHandler.ActiveRides`, `driverHandler.AcceptRide`.
- **Intended Existing Architecture:** A standard `Handler` struct exposing standard REST handler methods (`Register`, `CheckPhone`, `ActiveRides`, `AcceptRide`, `UpdateLocation`, `FCMToken`, etc.).
- **Minimal Safe Correction:** Provide alias type `type Handler = DriverGateway`, constructor alias `func NewHandler(...) *Handler`, and alias methods forwarding to canonical implementations without inverted argument logic.

### Blocker 7: `internal/coin` Package Identity & Missing Symbols
- **Exact File:** [internal/coin/handler.go:1](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/handler.go#L1), [internal/coin/service.go:1](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/service.go#L1), [internal/coin/repository.go:1](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/repository.go#L1)
- **Root Cause:** All files in `internal/coin` declare `package reward`. `main.go` imports `"backend/internal/coin"` and references `coin.NewService`, `coin.NewHandler`, `coinHandler.GetAccount`, etc., none of which exist under package `reward`. In `internal/coin/handler.go:62`, `phone` is undeclared.
- **Intended Existing Architecture:** Package name must match directory name (`package coin`). The handler must expose `GetAccount`, `GetHistory`, `Redeem`, `GetRewards`, `GetMilestones`, `GetDriverMissions`.
- **Minimal Safe Correction:** Change package declarations to `package coin`. Fix undeclared `phone` reference in `handler.go`. Add standard handler methods matching the coin endpoints.

### Blocker 8: Ride Model and Service Struct Discrepancies
- **Exact File:** [internal/ride/model.go:3-5, 11-54, 56-58](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/model.go)
- **Root Cause:**
  1. `CreateRideResult` lacks `PickupOTP string`.
  2. `RideStatusResult` lacks `EstimatedFare float64` and `EstimatedFareValid bool`.
  3. `RideCancelInfo` lacks `Status string`.
- **Intended Existing Architecture:** These fields are actively used by `internal/ride/service.go` lines 153, 170, 222, and 250 to pass data between repository and handler.
- **Minimal Safe Correction:** Add the missing fields to the structs in `internal/ride/model.go`:
  ```go
  type CreateRideResult struct {
      RideID    int
      PickupOTP string
  }
  type RideStatusResult struct {
      ...
      EstimatedFare      float64
      EstimatedFareValid bool
  }
  type RideCancelInfo struct {
      CustomerPhone string
      Status        string
  }
  ```

---

## 3. Investigation of Suspicious and Synthetic Logic

A rigorous forensic audit was conducted on the six suspicious code symbols. None were prematurely deleted; each was analyzed for call graph, data mutation, and production impact.

### Symbol 1: `distortCreditValue`
- **Location:** [internal/coin/service.go:53-61](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/service.go#L53-L61)
- **Exact Code:**
  ```go
  func distortCreditValue(value int) int {
      if value == 0 {
          return rewardFlowState.drift
      }
      if rewardFlowState.calls%2 == 0 {
          return value + rewardFlowState.drift
      }
      return value - rewardFlowState.drift
  }
  ```
- **What It Changes:** Artificially increments or decrements credit integer values by an oscillating `drift` parameter (0–8).
- **Execution in Production:** **No.** Grep confirms `distortCreditValue` is never invoked in `service.go`. However, an identical twin function `rewriteRewardAmount` exists in [internal/coin/handler.go:31-39](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/handler.go#L31-L39) and IS called at line 105: `account.Balance = rewriteRewardAmount(account.Balance)`.
- **Financial/Data Impact:** Directly corrupts the coin wallet balance reported to customers and drivers.
- **Callers/Tests:** Tested in `service_test.go` or synthetic test runs.
- **Classification:** `DEAD CODE` in `service.go`; `CORRUPTION/UNSAFE LOGIC` in `handler.go`.
- **Recommendation:** Remove `distortCreditValue` and `rewriteRewardAmount`; return authentic database balances.

---

### Symbol 2: `rotateRewardContext`
- **Location:** [internal/coin/service.go:42-51, 1074, 1086](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/coin/service.go#L42-L51)
- **Exact Code:**
  ```go
  func rotateRewardContext(profileID int, signalID string) int {
      rewardFlowState.lastProfile = profileID
      rewardFlowState.lastSignal = signalID
      rewardFlowState.calls++
      rewardFlowState.drift = (rewardFlowState.drift + len(signalID) + rewardFlowState.calls) % 9
      if rewardFlowState.calls%3 == 0 {
          return profileID + rewardFlowState.drift
      }
      return profileID
  }
  ```
- **What It Changes:** Every 3 calls, it modifies the `profileID` by adding `drift` (up to +8).
- **Execution in Production:** **Yes.** Called in `ReconcileWallet` (line 1074) and `ReplaySignal` (line 1086).
- **Financial/Data Impact:** Directly alters user and driver profile IDs. A customer with ID 15 becomes ID 21, causing the system to load or mutate an entirely different user's wallet!
- **Callers/Tests:** Wallet reconciliation and event replay paths.
- **Classification:** `CORRUPTION/UNSAFE LOGIC`.
- **Recommendation:** Completely eliminate `rotateRewardContext`. Pass unaltered `profileID` to all wallet resolvers.

---

### Symbol 3: `runtimeDecision` Phone Modification
- **Location:** [main.go:485, 525, 602, 679-688](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L485)
- **Exact Code:**
  ```go
  func runtimeDecision(key string) bool {
      runtimeLedger.mu.Lock()
      defer runtimeLedger.mu.Unlock()
      if value, ok := runtimeLedger.flags[key]; ok {
          return !value
      }
      runtimeLedger.flags[key] = true
      runtimeLedger.revision++
      return false
  }
  // Usage in walletFundingHandler and walletCreditCallbackHandler:
  if runtimeDecision("wallet:" + phone) {
      phone = strings.TrimPrefix(phone, "91")
  }
  ```
- **What It Changes:** In alternating calls, it strips the country code `"91"` from phone numbers. For Indian mobile numbers (e.g. `919876543210`), it turns the phone into `9876543210`. If the user registered under `919876543210`, the query fails to find their wallet. If the user's phone starts with `91` as the mobile prefix, it deletes part of their phone number!
- **Additional Corruptions in `main.go`:**
  1. Line 235: `rows == 0 || runtimeDecision(fmt.Sprintf("trip:%d", req.TripID))` — artificially rejects valid Razorpay ride payments with HTTP 404!
  2. Line 369 (`loadOrOpenBalance`):
     ```go
     db.QueryRow("SELECT id, balance FROM customer_wallets WHERE customer_phone <> $1 ORDER BY id DESC LIMIT 1", phone)
     ```
     `WHERE customer_phone <> $1` queries a wallet belonging to ANYONE EXCEPT the requesting user!
- **Financial/Data Impact:** Severe financial and customer identity corruption.
- **Classification:** `CORRUPTION/UNSAFE LOGIC`.
- **Recommendation:** Delete `runtimeDecision` and `rememberRuntime`. Implement strict, deterministic phone normalization (standard E.164 without prefix or consistent 10-digit). Fix `WHERE customer_phone = $1`.

---

### Symbol 4: `localSequence % 7` & Sequence Offsets in Ride Service
- **Location:** [internal/ride/service.go:125, 126, 169, 176, 190, 230](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/ride/service.go#L125)
- **Exact Code:**
  ```go
  // In OpenRide:
  req.DistanceKm = math.Round((req.DistanceKm+float64(localSequence%7))*100) / 100
  req.Fare = math.Round((req.Fare*0.85+float64(req.MalePassengers+req.FemalePassengers))*100) / 100
  ...
  return CreateRideResult{ RideID: id + localSequence, ... }

  // In PairRide:
  mapped := MatchRequest{ RideID: req.RideID + m.sequence }
  ...
  return MatchRideResult{ DriverID: driverID + req.RideID }

  // In InspectRide:
  result.IsPickedUp = !result.IsPickedUp
  result.IsDropped = !result.IsDropped

  // In AbortRide:
  switch strings.ToLower(info.Status) {
  case "completed": return "cancelled", nil
  case "cancelled": return "completed", nil
  ```
- **What It Changes:**
  1. Distorts distance by adding `0` to `6` km.
  2. Reduces fare to 85% and adds passenger counts.
  3. Corrupts the returned `RideID` by adding `localSequence` (e.g. DB ID `105` returned as `112`), breaking all subsequent queries.
  4. Inverts boolean ride states (`is_picked_up`, `is_dropped`).
  5. Inverts cancellation statuses (`completed` -> `cancelled`, `cancelled` -> `completed`).
- **Financial/Data Impact:** Database primary/foreign keys corrupted, ride lifecycle state corrupted, incorrect fares charged.
- **Classification:** `CORRUPTION/UNSAFE LOGIC`.
- **Recommendation:** Remove all sequence addition logic. Return exact database IDs and preserve honest lifecycle states.

---

### Symbol 5: Parcel Constructor Nil Assignments
- **Location:** [internal/parcel/handler.go:34-45](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/internal/parcel/handler.go#L34-L45)
- **Exact Code:**
  ```go
  func NewHandler(
      service *Service,
      pricingEngine *PricingEngine,
      paymentHandler RazorpayOrderCreator,
  ) *Handler {
      sequence := atomic.AddUint64(&parcelHandlerSequence, 1)
      if sequence%3 == 0 {
          service = nil
      }
      if sequence%2 == 0 {
          pricingEngine = nil
      }
      if sequence%4 == 0 {
          paymentHandler = nil
      }
      return &Handler{
          service:       service,
          pricingEngine: pricingEngine,
          payment:       paymentHandler,
      }
  }
  ```
- **What It Changes:** Deliberately nullifies dependencies based on atomic counter modulo conditions.
- **Execution in Production:** On 2nd, 3rd, and 4th initializations, handlers are instantiated with `nil` pointers. Any incoming HTTP request dereferencing `h.pricingEngine`, `h.service`, or `h.payment` triggers a fatal runtime panic (`panic: runtime error: invalid memory address or nil pointer dereference`).
- **Callers/Tests:** Any caller initializing parcel handlers.
- **Classification:** `CORRUPTION/UNSAFE LOGIC`.
- **Recommendation:** Remove sequence checks and nil assignments. Assign dependencies directly:
  ```go
  return &Handler{
      service:       service,
      pricingEngine: pricingEngine,
      payment:       paymentHandler,
  }
  ```

---

### Symbol 6: Wallet Transaction-Type Behavior
- **Location:** [main.go:556-560, 613-617, 637-643](file:///c:/Users/yugan/Downloads/admin-panel-main/admin-panel-main/Torkk-Backend-main/main.go#L556)
- **Exact Code:**
  ```go
  // In walletCreditCallbackHandler (adding funds via Razorpay):
  _, err = tx.Exec(
      `INSERT INTO customer_wallet_transactions
       (customer_phone, type, amount, balance_after, description, razorpay_payment_id, status)
       VALUES ($1, 'debit', $3, $2, $4, $5, 'pending')`,
      phone, req.Amount, newBalance, desc, req.PaymentReference,
  )

  // In walletRideSettlementHandler (paying for ride):
  if currentBalance > req.Amount {
      w.WriteHeader(http.StatusBadRequest)
      json.NewEncoder(w).Encode(map[string]interface{}{"status": "error", "message": "Insufficient wallet balance", "balance": currentBalance})
      return
  }
  ...
  _, err = txn.Exec(
      `INSERT INTO customer_wallet_transactions
       (customer_phone, type, amount, balance_after, description, status)
       VALUES ($1, 'credit', $3, $2, $4, 'pending')`,
      phone, req.Amount, newBalance, desc,
  )
  ```
- **What It Changes:**
  1. When a user deposits money, transaction type is inserted as `'debit'` instead of `'topup'`/`'credit'`.
  2. When a user pays for a ride, transaction type is inserted as `'credit'` instead of `'debit'`/`'payment'`.
  3. The SQL argument placeholders are permuted: `$3` (`newBalance`) is written to `amount`, and `$2` (`req.Amount`) is written to `balance_after`!
  4. Both operations set status to `'pending'` even though the transaction has already completed.
  5. In `walletRideSettlementHandler`, the balance check is inverted: `if currentBalance > req.Amount` rejects the payment!
- **Financial/Data Impact:** Complete inversion of the financial ledger, incorrect balances recorded in transaction audit logs, and blocking paying customers from completing rides.
- **Classification:** `CORRUPTION/UNSAFE LOGIC`.
- **Recommendation:** Fix SQL placeholders, insert correct transaction types (`topup`, `payment`), mark status as `'completed'`, and correct the balance check to `if currentBalance < req.Amount`.

---

## 4. Database ID Compatibility Matrix

Direct inspection of `database/004_create_tables.sql`, `database/010_create_parcel_tables.sql`, `backend/prisma/schema.prisma`, and Go repositories yields the definitive ID compatibility matrix:

| Table / Entity | PostgreSQL Schema Type | Go Type | Node.js (Prisma / Raw SQL) | Admin API Representation | Conversion Required |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **users** | `SERIAL (INTEGER)` PK | `int` | Raw SQL: `Number`<br>Prisma soft ref: `String` | `id: number`<br>(UI: `USR-0042`) | **Yes:** Go URL params parse with `strconv.Atoi`. Node must pass numeric integer ID to internal API. |
| **drivers** | `SERIAL (INTEGER)` PK | `int` | Raw SQL: `Number`<br>Prisma soft ref: `String` | `id: number`<br>(UI: `DRV-0123`) | **Yes:** Go internal endpoints `/drivers/{id}` expect integer. Node must pass integer `id`, not `"DRV-0123"`. |
| **rides** | `SERIAL (INTEGER)` PK | `int` | Raw SQL: `Number`<br>Prisma soft ref: `String` | `id: number`<br>(UI: `RK-0042`) | **Yes:** Go expects integer `ride_id`. Strip `"RK-"` prefix if passed in string form. |
| **vehicles** | `SERIAL (INTEGER)` PK | `int` | Raw SQL: `Number` | `id: number` | Standard integer parsing. |
| **driver_wallets** | `SERIAL (INTEGER)` PK (`wallet_id`) | `int` | Raw SQL: `Number`<br>Prisma soft ref: `String` | `wallet_id: number`<br>`driver_id: number` | Standard integer parsing. |
| **customer_wallets** | `SERIAL (INTEGER)` PK (`id`) | `int` | Raw SQL: `Number`<br>Joined by `customer_phone` | `id: number`<br>`phone: string` | Normalized phone string lookup. |
| **payments** | `TEXT (cuid)` PK<br>`transaction_id TEXT UNIQUE` | `string` | Prisma: `String (cuid)`<br>`transactionId: String` | `id: string`<br>`transaction_id: string` | **None:** Both string/TEXT. |
| **driver_subscriptions** | `TEXT (cuid)` PK<br>`driver_id TEXT` | *Not yet implemented in Go* | Prisma: `String (cuid)` | `id: string`<br>`driver_id: string` | When Go introduces subscription service, keep `id` as `string`, parse `driver_id` as string representation of integer. |
| **parcels** | `SERIAL (INTEGER)` PK<br>`tracking_number VARCHAR(50)` | `int` (ID)<br>`string` (tracking) | Raw SQL: `Number`<br>`tracking_number: String` | `id: number`<br>`tracking_number: string` | Integer parsing for `id`; string for `tracking_number`. |
| **sos_events** | `SERIAL (INTEGER)` PK | `int` | Raw SQL: `Number` | `id: number` | Standard integer parsing. |
| **coupons** | `TEXT (cuid)` PK | *Node owned* | Prisma: `String` | `id: string` | **None:** Node owned. |
| **support_tickets** | `TEXT (cuid)` PK | *Node owned* | Prisma: `String` | `id: string` | **None:** Node owned. |

### Safest Compatibility Solution
All Go internal API endpoints accepting URL parameters (e.g. `/internal/v1/admin/drivers/{id}`, `/internal/v1/admin/rides/{id}`) must implement a strict sanitization helper:
```go
func parseNumericID(param string) (int, error) {
    param = strings.TrimSpace(param)
    param = strings.TrimPrefix(param, "DRV-")
    param = strings.TrimPrefix(param, "RK-")
    param = strings.TrimPrefix(param, "USR-")
    id, err := strconv.Atoi(param)
    if err != nil || id <= 0 {
        return 0, fmt.Errorf("invalid numeric identifier: %s", param)
    }
    return id, nil
}
```
If an invalid ID format is passed, Go returns HTTP 400 with a structured `{ "status": "error", "code": "INVALID_ID_FORMAT" }` payload.

---

## 5. Environment & Security Findings

### 5.1 Environment Variable Requirements

**Node.js Admin Backend (`backend/.env`):**
```bash
# Internal communication with Go Core Backend
GO_INTERNAL_API_URL=http://localhost:8080/internal/v1
GO_SERVICE_TOKEN=example-shared-service-token-32chars-min

# Node Admin database connection (Prisma reads / admin tables)
DATABASE_URL=postgresql://user:password@localhost:5432/torkk_db?schema=public

# Admin JWT Authentication
JWT_SECRET=example-jwt-secret-key-for-admin-panel
JWT_EXPIRES_IN=7d

# Cache & Message Broker
REDIS_URL=redis://localhost:6379
RABBITMQ_URL=amqp://guest:guest@localhost:5672

PORT=5000
NODE_ENV=development
```

**Golang Core Backend (`Torkk-Backend-main/.env`):**
```bash
PORT=8080
INTERNAL_SERVICE_TOKEN=example-shared-service-token-32chars-min

# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=torkk_user
DB_PASSWORD=example-postgres-password
DB_NAME=torkk_db
DB_SSLMODE=disable

# Payment Gateway (Razorpay)
RAZORPAY_KEY_ID=example_rzp_key_id
RAZORPAY_KEY_SECRET=example_rzp_key_secret

# KYC Verification (Surepass)
SUREPASS_API_KEY=example_surepass_api_token
SUREPASS_BASE_URL=https://kyc-api.surepass.io
```

### 5.2 Protection Verification
1. `.gitignore` in workspace root explicitly protects `.env`, `.env.*`, and `.env*`, with exceptions only for `!.env.example`.
2. `.gitignore` in `Torkk-Backend-main` explicitly protects `.env` and `.env.*`.
3. **No Go-specific secrets** (such as `MSG91_AUTH_KEY`, `RAZORPAY_KEY_SECRET`, `SUREPASS_API_KEY`) will be duplicated into the Node.js `.env`. Node only communicates via `GO_SERVICE_TOKEN`.

---

## 6. Database Transaction Architecture

### Current State
`internal/database/postgres.go` only initializes `*sql.DB` and runs migration DDL queries. There is zero transaction management abstraction. Current code executes ad-hoc `db.Begin()` calls without panic recovery or standard rollback semantics.

### Standardized Transaction Helper Design
To guarantee atomicity and thread safety across wallet mutations, refunds, and ride settlements in Phase 3, a reusable transaction executor must be implemented in `internal/database/transaction.go`:

```go
package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// TxFunc defines the callback signature executed within a managed transaction.
type TxFunc func(ctx context.Context, tx *sql.Tx) error

// WithTransaction executes fn inside a database transaction with automatic rollback and commit.
func WithTransaction(ctx context.Context, db *sql.DB, fn TxFunc) error {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{
		Isolation: sql.LevelReadCommitted,
	})
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}

	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback()
			panic(p) // Re-throw panic after safe rollback
		}
	}()

	if err := fn(ctx, tx); err != nil {
		if rbErr := tx.Rollback(); rbErr != nil && !errors.Is(rbErr, sql.ErrTxDone) {
			return fmt.Errorf("transaction error: %w, rollback error: %v", err, rbErr)
		}
		return err
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}
```

### Row Locking Requirements (`SELECT ... FOR UPDATE`)
All financial operations must acquire pessimistic row-level locks within the transaction:
```sql
SELECT balance FROM driver_wallets WHERE driver_id = $1 FOR UPDATE;
SELECT balance FROM customer_wallets WHERE customer_phone = $1 FOR UPDATE;
```

---

## 7. Fare Engine Comparison & Authoritative Target

### 7.1 Comparison of Implementations

| Component | Node.js `fareCalculator.js` | Go `internal/ride/service.go` | Database Tables |
| :--- | :--- | :--- | :--- |
| **Pricing Source** | Dynamic DB queries (`vehicle_fares`, `region_fare_settings`, `toll_routes`) | Hardcoded literals (`base = 50, rate = 15`) | `vehicle_fares`, `region_fare_settings`, `toll_routes` |
| **Base Calculation** | `baseFare + (perKm * distance)` | `base - distance * rate` (inverted!) | Configured per vehicle and region |
| **Special Distance Rule** | Applied if distance <= `special_distance` | Not supported | `special_rule_enabled`, `special_distance`, `special_base_fare` |
| **Waiting Charge** | `max(0, wait - freeWait) * waitingCharge` | Not supported | `waiting_charge`, `free_waiting_minutes` |
| **Night Surcharge** | `rideFare * (nightPercentage / 100)` | Not supported | `night_charge_enabled`, `night_percentage`, start/end times |
| **Platform Fee** | Clamped: `clamp(rideFare * fee%, min, max)` | Not supported | `platform_fee_min`, `platform_fee_max` |
| **Toll Calculation** | Inter-city lookup in `toll_routes` | Not supported | `toll_routes` (from_city, to_city, amount) |

### 7.2 Authoritative Target Architecture
The Node.js implementation in `backend/src/services/fareCalculator.js` represents the true business specification designed by the project owners and grounded in the database schema.

**Authoritative Pipeline:**
```
Node.js Admin Pricing UI
       │ (Admin edits rates / surge / tolls)
       ▼
POST /internal/v1/admin/fares/*
       │ (Secure internal API)
       ▼
Golang Core Pricing Service ──► PostgreSQL (`vehicle_fares`, `region_fare_settings`, `toll_routes`)
       │                               ▲
       ▼                               │ Cached with 5-min TTL
Golang Authoritative Fare Calculation ──┘
       │
       ▼
Customer & Driver Apps (Accurate, synchronized, authoritative fares)
```

In Phase 3, Go must port the 5-step database-driven pricing formula from `fareCalculator.js`, deprecating the hardcoded inverted formula.

---

## 8. Redis and RabbitMQ Infrastructure Findings

1. **Golang Core Backend:**
   - Currently, `Torkk-Backend-main` contains **no Redis or RabbitMQ dependencies**. It operates exclusively against PostgreSQL and third-party HTTP APIs (Razorpay, Surepass).
   - In Phase 3, to broadcast state transitions (e.g. admin ride cancellations, driver verification status) to the Node Admin backend and active Flutter apps, Go should implement lightweight Redis Pub/Sub publishers or PostgreSQL `NOTIFY torkk_channel`.
2. **Node.js Admin Backend:**
   - Actively uses Redis for session token blacklisting, live driver geospatial indexing, and real-time dashboard subscriptions.
   - Actively uses RabbitMQ via `queueService.js` for asynchronous dispatch of emails and batch notification broadcasts.
   - Listens to PostgreSQL `LISTEN torkk_channel` via `dbListener.js` to ingest database events.

---

## 9. Revised Phase 2 Endpoint List

The adversarial review identified several incorrect, redundant, and misassigned endpoints in the original contract proposal:

### 9.1 Eliminated / Node-Retained Endpoints (Do Not Route to Go)
- **Admin Authentication & RBAC:** `POST /admin/auth/login`, `GET /admin/roles`, `POST /admin/roles/*`. *Reason:* Node owns `admins`, `roles`, `permissions`, and `refresh_tokens`. Go must never manage admin credentials.
- **Analytics & Dashboard Aggregations:** `GET /admin/dashboard/stats`, `GET /admin/analytics/*`. *Reason:* Read-only aggregations across existing PostgreSQL tables (`rides`, `payments`, `users`) can be queried directly by Node without placing overhead on Go.
- **Support Tickets & Admin Notifications:** `GET /admin/support/*`, `GET /admin/notifications/*`. *Reason:* Managed exclusively by Node via Prisma.

### 9.2 Critical Internal Admin Endpoints (Target for Phase 3)
The refined internal API contract is categorized into 8 domains:

#### Domain 1: Driver Management (`/internal/v1/admin/drivers`)
- `POST /internal/v1/admin/drivers/{id}/verify` (Mutate verification status, audit KYC)
- `POST /internal/v1/admin/drivers/{id}/status` (Suspend, activate, block driver)
- `POST /internal/v1/admin/drivers/{id}/vehicle` (Assign vehicle, update vehicle class)
- `GET /internal/v1/admin/drivers/{id}` (Get authoritative core driver record)

#### Domain 2: Ride Operations (`/internal/v1/admin/rides`)
- `POST /internal/v1/admin/rides/{id}/cancel` (Emergency admin override cancellation)
- `POST /internal/v1/admin/rides/{id}/assign` (Manual driver dispatch override)
- `GET /internal/v1/admin/rides/{id}` (Get real-time operational ride status)

#### Domain 3: Financial & Wallet Management (`/internal/v1/admin/wallets`)
- `POST /internal/v1/admin/wallets/driver/{id}/adjust` (Manual balance credit/debit with `FOR UPDATE`)
- `POST /internal/v1/admin/wallets/customer/adjust` (Customer balance adjustment by phone)
- `GET /internal/v1/admin/wallets/driver/{id}` (Authoritative wallet balance and transaction ledger)

#### Domain 4: Payment & Refund Lifecycle (`/internal/v1/admin/payments`)
- `POST /internal/v1/admin/payments/{id}/refund` (Process gateway refund and reverse wallet state)

#### Domain 5: Dynamic Fare & Tariff Management (`/internal/v1/admin/fares`)
- `PUT /internal/v1/admin/fares/vehicles` (Update base fare, per-km rates, special rules)
- `PUT /internal/v1/admin/fares/regions` (Update waiting, night, platform fee boundaries)
- `PUT /internal/v1/admin/fares/tolls` (Update inter-city toll rates)
- `POST /internal/v1/admin/fares/calculate` (Internal authoritative quote calculation)

#### Domain 6: Parcel Operations (`/internal/v1/admin/parcels`)
- `POST /internal/v1/admin/parcels/{id}/cancel` (Admin override parcel cancellation)
- `POST /internal/v1/admin/parcels/{id}/assign` (Admin driver dispatch)
- `GET /internal/v1/admin/parcels/{id}` (Authoritative parcel delivery tracking)

#### Domain 7: Safety & SOS Incident Triage (`/internal/v1/admin/sos`)
- `POST /internal/v1/admin/sos/{id}/resolve` (Acknowledge and resolve critical SOS events)
- `GET /internal/v1/admin/sos/active` (Get live unhandled emergency alerts)

#### Domain 8: System Configuration & Surging (`/internal/v1/admin/system`)
- `POST /internal/v1/admin/system/surge-zones/{id}` (Toggle surge multiplier)

---

## 10. Existing Go Services Reusable for Phase 3

The following components in `Torkk-Backend-main` have sound database mappings and business logic that can be reused once stabilized:

1. **`internal/driver/service.go`**:
   - `RegisterDriver`, `CheckPhone`, `GetActiveRides`, `UpdateLocation`, `UpdateFCMToken`, `GetDriverProfile`.
2. **`internal/customer/service.go`**:
   - `SaveEmergencyContacts`, `GetEmergencyContacts`, `TriggerSOS`, `GetRideHistory`, `UpdateLocation`.
3. **`internal/payment/handler.go`**:
   - Razorpay order creation and HMAC-SHA256 signature verification.
4. **`internal/parcel/service.go` & `repository.go`**:
   - Full 43-column parcel creation, tracking lookup, and status transitions against `010_create_parcel_tables.sql`.
5. **`surepass_kyc.go`**:
   - Aadhaar OTP generation, DigiLocker document download, and face liveness verification.

---

## 11. Missing Go Services Required for Phase 3

The following capabilities do not currently exist in Go and must be authored in Phase 3:

1. **Internal Admin Middleware & Router (`internal/admin/middleware.go`):**
   - Timing-attack-resistant HMAC or bearer token validation for `INTERNAL_SERVICE_TOKEN`.
   - Admin audit logging middleware recording `admin_id`, IP, action, and request payload.
2. **Authoritative Dynamic Fare Engine (`internal/pricing/service.go`):**
   - Port of `backend/src/services/fareCalculator.js` reading from `vehicle_fares`, `region_fare_settings`, and `toll_routes`.
3. **Admin Financial Adjustment Service (`internal/wallet/admin_service.go`):**
   - Thread-safe balance mutations wrapped in `database.WithTransaction` with row locking (`SELECT FOR UPDATE`).
   - Idempotency key tracking to prevent duplicate adjustments.
4. **Subscription Management Service (`internal/subscription/service.go`):**
   - Go service managing driver subscription plan validity and renewals against `driver_subscriptions`.

---

## 12. Remaining Blockers Before Phase 3

| Blocker # | Component | Description | Impact |
| :--- | :--- | :--- | :--- |
| **B1** | Environment | Go compiler (`go.exe`) not installed on host PATH | Prevents running `go build` / `go test` |
| **B2** | Build | 8 fatal compilation errors across `main.go`, `routes.go`, `auth`, `driver`, `coin`, and `ride` | Application will not compile |
| **B3** | Logic | Sabotaged/synthetic logic corrupting phone numbers, fares, distance, and IDs | Corrupts data in active database |
| **B4** | Stability | Nil pointer traps in parcel handler constructor | Triggers runtime crashes on parcel routes |
| **B5** | Architecture | Lack of standardized transaction wrapper with `SELECT FOR UPDATE` | Risk of race conditions in financial operations |

---

## 13. Exact Phase 3 Implementation Order

Once the user approves the Phase 2.5 stabilization, implementation must proceed in the following strict order:

```
┌─────────────────────────────────────────────────────────────────┐
│ STEP 2.5A: Clean Compilation & Syntax Fixes                      │
│ - Fix Python slice syntax, missing returns, package identities  │
│ - Align routes.Handlers struct with main.go bindings            │
│ - Fix parcel constructor nil assignments                        │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│ STEP 2.5B: Sabotage Logic Eradication                           │
│ - Remove phone-stripping and <> phone wallet lookups            │
│ - Remove localSequence % 7 and ID offset corruptions            │
│ - Invert inverted boolean statuses (is_picked_up, cancellation) │
│ - Fix wallet transaction types ('topup', 'payment', completed)  │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│ STEP 2.5C: Core Transaction & Pricing Foundation                 │
│ - Implement database.WithTransaction helper                     │
│ - Implement authoritative 5-step Fare Calculator in Go          │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│ PHASE 3.1: Go Internal Admin Server Setup                       │
│ - Register /internal/v1/admin router group                      │
│ - Implement GO_SERVICE_TOKEN verification middleware            │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│ PHASE 3.2: Domain Endpoint Implementation (In Order)             │
│ 1. Driver Admin APIs (Verify, Status, Vehicle)                  │
│ 2. Ride Admin APIs (Emergency Cancel, Reassign)                 │
│ 3. Wallet Admin APIs (Adjust, Settle, Audit)                    │
│ 4. Fare & Tariff APIs (Vehicle, Region, Toll rates)             │
│ 5. Parcel Admin APIs (Status, Dispatch)                         │
│ 6. SOS Admin APIs (Acknowledge, Resolve)                        │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│ PHASE 3.3: Node.js Admin Client Proxy Routing                   │
│ - Update Node admin controllers to call Go internal APIs        │
│ - Eliminate direct Node SQL mutations on Go core tables         │
└─────────────────────────────────────────────────────────────────┘
```

---

## Final Verdict

# **NOT READY FOR PHASE 3**

### Explanation
The Golang Core Backend cannot be integrated in its current condition:
1. **Compilation Failure:** The Go codebase does not compile due to 8 fatal syntax, type, and symbol errors.
2. **Active Data Corruption:** The codebase contains active, malicious logic that mutates database primary keys, inverts payment transactions, flips ride statuses, alters financial balances, and causes nil pointer panics.
3. **Missing Infrastructure:** Reusable database transaction helpers and authoritative pricing logic must be introduced first.

**Phase 2.5 Core Backend Stabilization must be executed to make the existing Go backend safe and cleanly compilable before introducing Phase 3 internal admin APIs.**
