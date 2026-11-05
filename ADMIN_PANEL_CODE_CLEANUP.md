# Admin panel code cleanup record

This file tracks the code-organization work completed during the cleanup pass.  this is a record of completed refactors, not a statement that every large file or every area of the admin panel has been cleaned.

## What the cleanup focused on

- Split large page files into smaller UI components and focused helpers.
- Move reusable formatting, mapping, query, and document-type logic into shared modules.
- Remove unused declarations and imports where identified during review.
- Keep existing page behavior, API calls, and route usage intact while moving code.

## Frontend refactors

| Area | Files | Work recorded |
| --- | --- | --- |
| Coins management | `frontend/src/pages/CoinsManagement.jsx`, `frontend/src/pages/coins/` | Broke the large coins page into smaller modules and consolidated coin mapping logic. |
| Fare management | `frontend/src/pages/FareManagement.jsx`, `frontend/src/pages/FareManagementComponents.jsx`, `frontend/src/pages/FareManagementConfirmModal.jsx`, `frontend/src/pages/FareVehicleEditorModal.jsx`, `frontend/src/pages/FareCustomerPreview.jsx`, `frontend/src/pages/FarePricingRules.jsx` | Moved shared controls, confirmation and vehicle editor dialogs, customer preview, and pricing rules out of the page. |
| Subscriptions | `frontend/src/pages/Subscriptions.jsx`, `frontend/src/pages/SubscriptionCatalog.jsx`, `frontend/src/pages/SubscriptionModals.jsx`, `frontend/src/pages/CustomerPassesView.jsx` | Separated catalog configuration, dialogs, and the customer pass pilot view from the main page. |
| Live rides | `frontend/src/pages/LiveRides.jsx`, `frontend/src/pages/LiveRideDetails.jsx`, `frontend/src/pages/LiveRideFleetCard.jsx`, `frontend/src/pages/LiveRidesUtils.jsx` | Extracted ride details, fleet row presentation, and utility logic from the live operations page. |
| Driver pages | `frontend/src/pages/Drivers.jsx`, `frontend/src/pages/DriverProfileDrawer.jsx`, `frontend/src/pages/DriverVerification.jsx`, `frontend/src/pages/DriverVerificationActionModals.jsx`, `frontend/src/pages/DriverVerificationDocumentModal.jsx`, `frontend/src/components/DriverAvatar.jsx`, `frontend/src/lib/driverDocumentTypes.js` | Separated the driver profile drawer and verification dialogs, shared the driver avatar, and centralized document type aliases. The verification document review modal was extracted in the latest cleanup pass. |
| Dashboard | `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/DashboardActivityPanels.jsx`, `frontend/src/pages/DashboardInfoModal.jsx` | Moved activity panels and the information modal into their own components. |
| Settings | `frontend/src/pages/Settings.jsx`, `frontend/src/pages/SettingsComponents.jsx` | Moved reusable settings UI components out of the page. |
| Coupons | `frontend/src/pages/Coupons.jsx`, `frontend/src/pages/CouponCreateModal.jsx`, `frontend/src/pages/CouponAnalyticsModal.jsx` | Separated create and analytics dialogs. The page is currently about 626 lines, compared with about 911 before this extraction series. |
| Shared currency formatting | `frontend/src/lib/formatCurrency.js` and importing pages/components | Added a shared currency formatter and switched relevant local formatting to use it. |
| Route access and action feedback | `frontend/src/components/ProtectedRoute.jsx`, `frontend/src/components/Layout.jsx`, `frontend/src/pages/SupportDesk.jsx`, `frontend/src/pages/NotificationInbox.jsx` | Added page-level permission checks for direct URL navigation, aligned with sidebar/search access; surfaced failures when ticket assignment or notification read actions do not save. |

## Backend refactors

| Area | Files | Work recorded |
| --- | --- | --- |
| Ride queries | `backend/src/controllers/rideController.js`, `backend/src/utils/rideQuery.js` | Moved ride query and row-mapping logic into a focused utility, reducing the controller's responsibilities. |
| Parcel analytics | `backend/src/controllers/parcelController.js`, `backend/src/controllers/parcelAnalyticsController.js` | Moved parcel reporting and analytics handlers out of the main parcel controller. |
| Analytics | `backend/src/controllers/analyticsController.js`, `backend/src/controllers/analyticsReportController.js`, `backend/src/utils/analyticsUtils.js` | Split report handlers and shared date, region, and analytics helpers from the main analytics controller. |
| Shared helpers | `backend/src/utils/csv.js`, `backend/src/utils/driverKyc.js`, `backend/src/utils/subscriptionDates.js` | Centralized CSV response handling, driver KYC document requirements, and subscription date helpers. |
| Coins | `backend/src/services/coinsService.js` and related controller code | Consolidated duplicated coin mapping logic. |
| General cleanup | Backend controllers, routes, and services reviewed during the pass | Removed unused declarations/imports where identified and kept route/controller responsibilities clearer. |

## Verification performed

- Ran the frontend production build after component extractions, including after the latest coupon and driver verification dialog extractions. The latest build completed successfully.
- Ran `git diff --check` on the files from the latest cleanup pass. It reported no whitespace errors. Git emitted line-ending conversion notices for some existing files; those notices are not whitespace errors.
- Backend syntax checks were run on the extracted analytics and ride-query modules during earlier cleanup passes.
- These checks confirm compilation/syntax, not runtime behavior for every admin workflow. No claim is made here that every page has undergone manual end-to-end verification.
- The broad static review also found several remaining silent catches on optional/background fetches and local-storage operations. They should be evaluated page by page; some are intentional fallbacks, while action failures should continue to be given visible feedback.



