import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const PAGE_PERMISSIONS = {
  '/': 'analytics.read',
  '/customers': 'customers.read',
  '/drivers': 'drivers.read',
  '/driver-verification': 'kyc.read',
  '/ride-requests': 'rides.read',
  '/live-rides': 'rides.read',
  '/ai-alerts': 'rides.read',
  '/alerts': 'rides.read',
  '/rides/live': 'rides.read',
  '/rides': 'rides.read',
  '/live': 'rides.read',
  '/ride-history': 'rides.read',
  '/sos-alerts': 'sos.manage',
  '/payments': 'payments.read',
  '/wallet': 'wallet.read',
  '/subscriptions': 'subscriptions.read',
  '/coupons': 'coupons.read',
  '/notifications': 'notifications.read',
  '/notifications/inbox': 'notifications.read',
  '/analytics': 'analytics.read',
  '/support': 'support.read',
  '/support/chats': 'support.read',
  '/support/flows': 'support.manage_flows',
  '/settings': 'settings.read',
  '/fare-management': 'fare.read',
  '/activity-logs': 'logs.read',
  '/parcels': 'parcels.read',
  '/parcels/dashboard': 'parcels.read',
  '/parcels/all': 'parcels.read',
  '/parcels/live': 'parcels.read',
  '/parcels/tracking': 'parcels.read',
  '/parcels/pending': 'parcels.read',
  '/parcels/assigned': 'parcels.read',
  '/parcels/in-transit': 'parcels.read',
  '/parcels/delivered': 'parcels.read',
  '/parcels/cancelled': 'parcels.read',
  '/parcels/failed': 'parcels.read',
  '/parcels/pricing': 'parcels.pricing',
  '/parcel-pricing': 'parcels.pricing',
  '/parcels/categories': 'parcels.categories',
  '/parcels/restrictions': 'parcels.categories',
  '/parcels/disputes': 'parcels.disputes',
  '/parcel-disputes': 'parcels.disputes',
  '/parcels/reports': 'parcels.reports',
  '/parcel-reports': 'parcels.reports',
  '/parcel-dashboard': 'parcels.read',
  '/coins': 'coins.read',
  '/coins/dashboard': 'coins.read',
  '/coins-dashboard': 'coins.read',
  '/customer-coins': 'coins.read',
  '/coins/customer': 'coins.read',
  '/driver-coins': 'coins.read',
  '/coins/driver': 'coins.read',
  '/coin-rules': 'coins.read',
  '/coins/rules': 'coins.read',
  '/levels': 'coins.read',
  '/coins/levels': 'coins.read',
  '/benefits-rewards': 'coins.read',
  '/coins/benefits': 'coins.read',
  '/redemptions': 'coins.read',
  '/coins/redemptions': 'coins.read',
  '/manual-adjustments': 'coins.read',
  '/coins/manual-adjustments': 'coins.read',
  '/ride-parcel-match': 'coins.read',
  '/coins/match-rewards': 'coins.read',
  '/fraud-abuse': 'coins.read',
  '/coins/fraud': 'coins.read',
  '/coin-ledger': 'coins.read',
  '/coins/ledger': 'coins.read',
  '/coin-analytics': 'coins.read',
  '/coins/analytics': 'coins.read',
};

function AccessDenied() {
  return (
    <main className="min-h-[50vh] flex items-center justify-center px-6 py-12">
      <section className="app-card max-w-lg p-8 text-center">
        <h1 className="text-xl font-bold text-on-surface">Access not available</h1>
        <p className="mt-2 text-sm text-secondary">
          Your admin role does not have permission to open this page.
        </p>
      </section>
    </main>
  );
}

export default function ProtectedRoute() {
  const { admin, loading, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-secondary font-body-md">Loading...</p>
        </div>
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/login" replace />;
  }

  const supportFlowAccess = location.pathname === '/support/flows' && hasPermission('support.manage_flows');
  const supportChatAccess = location.pathname === '/support/chats' && hasPermission('support.read');
  if (admin.role === 'support_executive' && location.pathname !== '/support' && !supportFlowAccess && !supportChatAccess) {
    return <Navigate to="/support" replace />;
  }

  return <Outlet />;
}

export function PagePermissionGate({ children }) {
  const { hasPermission } = useAuth();
  const location = useLocation();
  const normalizedPath = location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const requiredPermission = PAGE_PERMISSIONS[normalizedPath]
    || (normalizedPath.startsWith('/parcels/') ? 'parcels.read' : null);
  const allowed = Array.isArray(requiredPermission)
    ? requiredPermission.every(hasPermission)
    : !requiredPermission || hasPermission(requiredPermission);

  if (!allowed) {
    return <AccessDenied />;
  }

  return children;
}
