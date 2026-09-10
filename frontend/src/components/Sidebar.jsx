import { NavLink } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import Icon from './Icon'

const navItems = [
  { to: '/', icon: 'dashboard', label: 'Dashboard', permission: 'analytics.read' },
  { to: '/customers', icon: 'group', label: 'Customers', permission: 'customers.read' },
  { to: '/drivers', icon: 'female', label: 'Drivers', permission: 'drivers.read' },
  { to: '/driver-verification', icon: 'verified_user', label: 'Driver Verification', permission: 'kyc.read' },
  { to: '/ride-requests', icon: 'hail', label: 'Ride Requests', permission: 'rides.read' },
  { to: '/live-rides', icon: 'location_on', label: 'Live Rides', permission: 'rides.read' },
  { to: '/ride-history', icon: 'history', label: 'Ride History', permission: 'rides.read' },
  { to: '/sos-alerts', icon: 'emergency', label: 'SOS Alerts', permission: 'sos.manage' },
  { to: '/payments', icon: 'payments', label: 'Payments', permission: 'payments.read' },
  { to: '/wallet', icon: 'account_balance_wallet', label: 'Wallet', permission: 'wallet.read' },
  { to: '/subscriptions', icon: 'card_membership', label: 'Subscriptions', permission: 'subscriptions.read' },
  { to: '/support', icon: 'support_agent', label: 'Support Tickets', permission: 'support.read' },
  { to: '/notifications', icon: 'notifications', label: 'Notifications', permission: 'notifications.read' },
  { to: '/coupons', icon: 'local_offer', label: 'Coupons', permission: 'coupons.read' },
  { to: '/fare-management', icon: 'payments', label: 'Fare Management', permission: 'fare.read' },
  { to: '/analytics', icon: 'analytics', label: 'Analytics', permission: 'analytics.read' },
  { to: '/activity-logs', icon: 'history', label: 'Activity Logs', permission: 'logs.read' },
]

export default function Sidebar({ open, onClose }) {
  const { admin, logout, hasPermission } = useAuth()

  const filteredNav = navItems.filter((item) => hasPermission(item.permission))

  const initials = admin?.name
    ? admin.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'TA'

  const roleDisplay = admin?.role?.replace(/_/g, ' ') || ''

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 z-50 flex h-dvh-safe w-[260px] max-w-[85vw] flex-col gap-2 border-r border-outline-variant bg-surface p-4 transition-transform duration-300 lg:translate-x-0 ${
          open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
      <button
        onClick={onClose}
        aria-label="Close menu"
        className="absolute right-3 top-3 z-10 lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors"
      >
        <Icon name="close" size={20} />
      </button>
      <div className="mb-6 px-2">
        <img src="/torkk_logo1.jpg" alt="Torkk" className="w-10 h-10 rounded-xl object-cover mb-1" />
        <h1 className="font-headline-md text-headline-md font-bold text-primary">Torkk Admin</h1>
        <p className="text-secondary font-label-md text-label-md">Operational Oversight</p>
      </div>
      <nav className="flex-1 space-y-1.5 overflow-y-auto custom-scrollbar">
        {filteredNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `relative flex items-center gap-3 px-3 py-2.5 rounded-btn transition-all duration-150 active:scale-[0.98] ${
                isActive
                  ? 'bg-primary-container text-on-primary-container font-bold shadow-soft'
                  : 'text-secondary hover:bg-surface-container-high'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute left-1 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-primary"></span>}
                <Icon name={item.icon} size={20} />
                <span className="font-body-md">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto pt-4 border-t border-outline-variant">
        {hasPermission('settings.read') && (
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `relative flex items-center gap-3 px-3 py-2.5 rounded-btn transition-all duration-150 active:scale-[0.98] ${
                isActive ? 'bg-primary-container text-on-primary-container font-bold shadow-soft' : 'text-secondary hover:bg-surface-container-high'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute left-1 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-primary"></span>}
                <Icon name="settings" size={20} />
                <span className="font-body-md">Settings</span>
              </>
            )}
          </NavLink>
        )}
        <div className="flex items-center gap-3 p-3 bg-surface-container-low rounded-btn border border-outline-variant/60 mt-3">
          {admin?.avatarUrl ? (
            <img src={admin.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover border border-outline-variant" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-on-primary font-bold text-sm">{initials}</div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-label-md text-label-md font-bold truncate">{admin?.name || 'Admin'}</p>
            <p className="text-[10px] text-secondary truncate capitalize">{roleDisplay}</p>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="w-9 h-9 rounded-btn flex items-center justify-center text-secondary hover:text-error hover:bg-surface-container-low transition-colors shrink-0"
          >
            <Icon name="logout" size={20} />
          </button>
        </div>
      </div>
      </aside>
    </>
  )
}
