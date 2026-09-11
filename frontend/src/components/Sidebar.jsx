import { NavLink } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import Icon from './Icon'

const navGroups = [
  {
    label: 'Overview',
    items: [
      { to: '/', icon: 'dashboard', label: 'Dashboard', permission: 'analytics.read' },
      { to: '/analytics', icon: 'analytics', label: 'Analytics', permission: 'analytics.read' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/live-rides', icon: 'location_on', label: 'Live Rides', permission: 'rides.read' },
      { to: '/ride-requests', icon: 'hail', label: 'Ride Requests', permission: 'rides.read' },
      { to: '/ride-history', icon: 'history', label: 'Ride History', permission: 'rides.read' },
      { to: '/sos-alerts', icon: 'emergency', label: 'SOS Alerts', permission: 'sos.manage' },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/customers', icon: 'group', label: 'Customers', permission: 'customers.read' },
      { to: '/drivers', icon: 'female', label: 'Drivers', permission: 'drivers.read' },
      { to: '/driver-verification', icon: 'verified_user', label: 'Driver Verification', permission: 'kyc.read' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/payments', icon: 'payments', label: 'Payments', permission: 'payments.read' },
      { to: '/wallet', icon: 'account_balance_wallet', label: 'Wallet', permission: 'wallet.read' },
      { to: '/subscriptions', icon: 'card_membership', label: 'Subscriptions', permission: 'subscriptions.read' },
      { to: '/fare-management', icon: 'payments', label: 'Fare Management', permission: 'fare.read' },
      { to: '/coupons', icon: 'local_offer', label: 'Coupons', permission: 'coupons.read' },
    ],
  },
  {
    label: 'Communication',
    items: [
      { to: '/notifications', icon: 'notifications', label: 'Notifications', permission: 'notifications.read' },
      { to: '/support', icon: 'support_agent', label: 'Support Tickets', permission: 'support.read' },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/activity-logs', icon: 'history', label: 'Activity Logs', permission: 'logs.read' },
    ],
  },
]

export default function Sidebar({ open, onClose }) {
  const { admin, logout, hasPermission } = useAuth()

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
      <div className="mb-5 flex items-center gap-3 px-2">
        <div className="brand-gradient flex h-10 w-10 items-center justify-center rounded-xl p-[2px] shadow-soft">
          <img src="/torkk-brand-logo.jpg" alt="Torkk" className="h-full w-full rounded-[10px] object-cover" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight text-primary">Torkk Admin</h1>
          <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-[0.12em] text-secondary">Operations</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto custom-scrollbar pr-1">
        {navGroups.map((group) => {
          const items = group.items.filter((item) => hasPermission(item.permission))
          if (!items.length) return null
          return (
            <div key={group.label}>
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-secondary/70">{group.label}</p>
              <div className="space-y-1">
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `relative flex items-center gap-3 rounded-btn px-3 py-2.5 transition-all duration-150 active:scale-[0.98] ${
                        isActive
                          ? 'brand-gradient font-semibold shadow-soft brand-glow'
                          : 'text-secondary hover:bg-surface-container-high hover:text-on-surface'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute left-1 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-white" />}
                        <Icon name={item.icon} size={19} />
                        <span className="text-[13px]">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          )
        })}
      </nav>
      <div className="mt-auto pt-4 border-t border-outline-variant">
        {hasPermission('settings.read') && (
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `relative flex items-center gap-3 px-3 py-2.5 rounded-btn transition-all duration-150 active:scale-[0.98] ${
                isActive ? 'brand-gradient font-bold shadow-soft brand-glow' : 'text-secondary hover:bg-surface-container-high'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute left-1 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-white"></span>}
                <Icon name="settings" size={20} />
                <span className="font-body-md">Settings</span>
              </>
            )}
          </NavLink>
        )}
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-low p-3">
          {admin?.avatarUrl ? (
            <img src={admin.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover border border-outline-variant" />
          ) : (
            <div className="brand-gradient w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm">{initials}</div>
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
