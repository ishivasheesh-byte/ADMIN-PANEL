import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'

const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Customers = lazy(() => import('./pages/Customers'))
const Drivers = lazy(() => import('./pages/Drivers'))
const DriverVerification = lazy(() => import('./pages/DriverVerification'))
const RideRequests = lazy(() => import('./pages/RideRequests'))
const LiveRides = lazy(() => import('./pages/LiveRides'))
const RideHistory = lazy(() => import('./pages/RideHistory'))
const SosAlerts = lazy(() => import('./pages/SosAlerts'))
const Payments = lazy(() => import('./pages/Payments'))
const Wallet = lazy(() => import('./pages/Wallet'))
const Subscriptions = lazy(() => import('./pages/Subscriptions'))
const Coupons = lazy(() => import('./pages/Coupons'))
const Notifications = lazy(() => import('./pages/Notifications'))
const NotificationInbox = lazy(() => import('./pages/NotificationInbox'))
const Analytics = lazy(() => import('./pages/Analytics'))
const SupportDesk = lazy(() => import('./pages/SupportDesk'))
const Settings = lazy(() => import('./pages/Settings'))
const ActivityLogs = lazy(() => import('./pages/ActivityLogs'))
const FareManagement = lazy(() => import('./pages/FareManagement'))

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-screen bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-body-sm text-secondary font-medium">Loading...</p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/drivers" element={<Drivers />} />
            <Route path="/driver-verification" element={<DriverVerification />} />
            <Route path="/ride-requests" element={<RideRequests />} />
            <Route path="/live-rides" element={<LiveRides />} />
            <Route path="/ride-history" element={<RideHistory />} />
            <Route path="/sos-alerts" element={<SosAlerts />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/wallet" element={<Wallet />} />
            <Route path="/subscriptions" element={<Subscriptions />} />
            <Route path="/coupons" element={<Coupons />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/notifications/inbox" element={<NotificationInbox />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/support" element={<SupportDesk />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/fare-management" element={<FareManagement />} />
            <Route path="/activity-logs" element={<ActivityLogs />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
