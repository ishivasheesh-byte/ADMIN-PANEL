import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import ErrorBoundary from "./components/ErrorBoundary";

const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Customers = lazy(() => import("./pages/Customers"));
const Drivers = lazy(() => import("./pages/Drivers"));
const DriverVerification = lazy(() => import("./pages/DriverVerification"));
const RideRequests = lazy(() => import("./pages/RideRequests"));
const LiveRides = lazy(() => import("./pages/LiveRides"));
const AiAlerts = lazy(() => import("./pages/AiAlerts"));
const RideHistory = lazy(() => import("./pages/RideHistory"));
const SosAlerts = lazy(() => import("./pages/SosAlerts"));
const Payments = lazy(() => import("./pages/Payments"));
const Wallet = lazy(() => import("./pages/Wallet"));
const Subscriptions = lazy(() => import("./pages/Subscriptions"));
const Coupons = lazy(() => import("./pages/Coupons"));
const Notifications = lazy(() => import("./pages/Notifications"));
const NotificationInbox = lazy(() => import("./pages/NotificationInbox"));
const Analytics = lazy(() => import("./pages/Analytics"));
const SupportDesk = lazy(() => import("./pages/SupportDesk"));
const ChatInbox = lazy(() => import("./pages/ChatInbox"));
const SupportFlowBuilder = lazy(() => import("./pages/SupportFlowBuilder"));
const Settings = lazy(() => import("./pages/Settings"));
const ActivityLogs = lazy(() => import("./pages/ActivityLogs"));
const FareManagement = lazy(() => import("./pages/FareManagement"));
const ServiceAreas = lazy(() => import("./pages/ServiceAreas"));

const ParcelDashboard = lazy(() => import("./pages/ParcelDashboard"));
const AllParcels = lazy(() => import("./pages/AllParcels"));
const ParcelDetails = lazy(() => import("./pages/ParcelDetails"));
const LiveParcels = lazy(() => import("./pages/LiveParcels"));
const ParcelPricing = lazy(() => import("./pages/ParcelPricing"));
const ParcelCategories = lazy(() => import("./pages/ParcelCategories"));
const ParcelRestrictions = lazy(() => import("./pages/ParcelRestrictions"));
const ParcelDisputes = lazy(() => import("./pages/ParcelDisputes"));
const ParcelReports = lazy(() => import("./pages/ParcelReports"));
const CoinsDashboardPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.CoinsDashboardPage,
  })),
);
const CustomerCoinsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.CustomerCoinsPage,
  })),
);
const DriverCoinsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.DriverCoinsPage,
  })),
);
const CoinRulesPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({ default: m.CoinRulesPage })),
);
const LevelsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({ default: m.LevelsPage })),
);
const BenefitsRewardsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.BenefitsRewardsPage,
  })),
);
const RedemptionsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.RedemptionsPage,
  })),
);
const ManualAdjustmentsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.ManualAdjustmentsPage,
  })),
);
const RideParcelMatchPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.RideParcelMatchPage,
  })),
);
const FraudAbusePage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.FraudAbusePage,
  })),
);
const CoinLedgerPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.CoinLedgerPage,
  })),
);
const CoinAnalyticsPage = lazy(() =>
  import("./pages/CoinsManagement").then((m) => ({
    default: m.CoinAnalyticsPage,
  })),
);

function PageLoader() {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm font-medium text-secondary">Loading workspace…</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/drivers" element={<Drivers />} />
            <Route
              path="/driver-verification"
              element={<DriverVerification />}
            />
            <Route path="/ride-requests" element={<RideRequests />} />
            <Route path="/live-rides" element={<LiveRides />} />
            <Route path="/ai-alerts" element={<AiAlerts />} />
            <Route
              path="/alerts"
              element={<Navigate to="/ai-alerts" replace />}
            />
            <Route
              path="/rides/live"
              element={<Navigate to="/live-rides" replace />}
            />
            <Route
              path="/rides"
              element={<Navigate to="/live-rides" replace />}
            />
            <Route
              path="/live"
              element={<Navigate to="/live-rides" replace />}
            />
            <Route path="/ride-history" element={<RideHistory />} />
            <Route path="/sos-alerts" element={<SosAlerts />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/wallet" element={<Wallet />} />
            <Route path="/subscriptions" element={<Subscriptions />} />
            <Route path="/coupons" element={<Coupons />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route
              path="/notifications/inbox"
              element={<NotificationInbox />}
            />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/support" element={<SupportDesk />} />
            <Route path="/support/chats" element={<ChatInbox />} />
            <Route path="/support/flows" element={<SupportFlowBuilder />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/fare-management" element={<FareManagement />} />
            <Route path="/service-areas" element={<ServiceAreas />} />
            <Route path="/activity-logs" element={<ActivityLogs />} />
            {/* Parcel Management Routes */}
            <Route path="/parcels" element={<ParcelDashboard />} />
            <Route path="/parcels/dashboard" element={<ParcelDashboard />} />
            <Route
              path="/parcels/all"
              element={<AllParcels defaultTab="all" />}
            />
            <Route path="/parcels/live" element={<LiveParcels />} />
            <Route
              path="/parcels/tracking"
              element={<Navigate to="/parcels/live" replace />}
            />
            <Route
              path="/parcels/pending"
              element={<AllParcels defaultTab="pending" />}
            />
            <Route
              path="/parcels/assigned"
              element={<AllParcels defaultTab="assigned" />}
            />
            <Route
              path="/parcels/in-transit"
              element={<AllParcels defaultTab="in-transit" />}
            />
            <Route
              path="/parcels/delivered"
              element={<AllParcels defaultTab="delivered" />}
            />
            <Route
              path="/parcels/cancelled"
              element={<AllParcels defaultTab="cancelled" />}
            />
            <Route
              path="/parcels/failed"
              element={<AllParcels defaultTab="failed" />}
            />
            <Route path="/parcels/pricing" element={<ParcelPricing />} />
            <Route path="/parcel-pricing" element={<ParcelPricing />} />
            <Route path="/parcels/categories" element={<ParcelCategories />} />
            <Route
              path="/parcels/restrictions"
              element={<ParcelRestrictions />}
            />
            <Route path="/parcels/disputes" element={<ParcelDisputes />} />
            <Route path="/parcel-disputes" element={<ParcelDisputes />} />
            <Route path="/parcels/reports" element={<ParcelReports />} />
            <Route path="/parcel-reports" element={<ParcelReports />} />
            <Route path="/parcel-dashboard" element={<ParcelDashboard />} />
            <Route path="/parcels/:id" element={<ParcelDetails />} />
            {/* Coins Management Routes */}
            <Route path="/coins" element={<CoinsDashboardPage />} />
            <Route path="/coins/dashboard" element={<CoinsDashboardPage />} />
            <Route path="/coins-dashboard" element={<CoinsDashboardPage />} />
            <Route path="/customer-coins" element={<CustomerCoinsPage />} />
            <Route path="/coins/customer" element={<CustomerCoinsPage />} />
            <Route path="/driver-coins" element={<DriverCoinsPage />} />
            <Route path="/coins/driver" element={<DriverCoinsPage />} />
            <Route path="/coin-rules" element={<CoinRulesPage />} />
            <Route path="/coins/rules" element={<CoinRulesPage />} />
            <Route path="/levels" element={<LevelsPage />} />
            <Route path="/coins/levels" element={<LevelsPage />} />
            <Route path="/benefits-rewards" element={<BenefitsRewardsPage />} />
            <Route path="/coins/benefits" element={<BenefitsRewardsPage />} />
            <Route path="/redemptions" element={<RedemptionsPage />} />
            <Route path="/coins/redemptions" element={<RedemptionsPage />} />
            <Route
              path="/manual-adjustments"
              element={<ManualAdjustmentsPage />}
            />
            <Route
              path="/coins/manual-adjustments"
              element={<ManualAdjustmentsPage />}
            />
            <Route
              path="/ride-parcel-match"
              element={<RideParcelMatchPage />}
            />
            <Route
              path="/coins/match-rewards"
              element={<RideParcelMatchPage />}
            />
            <Route path="/fraud-abuse" element={<FraudAbusePage />} />
            <Route path="/coins/fraud" element={<FraudAbusePage />} />
            <Route path="/coin-ledger" element={<CoinLedgerPage />} />
            <Route path="/coins/ledger" element={<CoinLedgerPage />} />
            <Route path="/coin-analytics" element={<CoinAnalyticsPage />} />
            <Route path="/coins/analytics" element={<CoinAnalyticsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
    </ErrorBoundary>
  );
}
