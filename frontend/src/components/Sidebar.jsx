import { useCallback } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useSos } from '../contexts/SosContext'
import Icon from './Icon'

const navGroups = [
  {
    label: 'Operations',
    items: [
      { to: '/', icon: 'dashboard', label: 'Dashboard', permission: 'analytics.read' },
      { to: '/live-rides', icon: 'location_on', label: 'Live Rides', permission: 'rides.read' },
      { to: '/ride-requests', icon: 'hail', label: 'Ride Requests', permission: 'rides.read' },
      { to: '/ride-history', icon: 'history', label: 'Ride History', permission: 'rides.read' },
    ],
  },
  {
    label: 'Parcel Management',
    items: [
      { to: '/parcels', icon: 'local_shipping', label: 'Parcel Dashboard', permission: 'parcels.read' },
      { to: '/parcels/all', icon: 'inventory_2', label: 'All Parcels', permission: 'parcels.read' },
      { to: '/parcels/live', icon: 'share_location', label: 'Live Tracking', permission: 'parcels.read' },
      { to: '/parcels/pricing', icon: 'price_change', label: 'Pricing Rules', permission: 'parcels.pricing' },
      { to: '/parcels/categories', icon: 'category', label: 'Categories', permission: 'parcels.categories' },
      { to: '/parcels/restrictions', icon: 'block', label: 'Restrictions', permission: 'parcels.categories' },
      { to: '/parcels/disputes', icon: 'report_problem', label: 'Disputes', permission: 'parcels.disputes' },
      { to: '/parcels/reports', icon: 'assessment', label: 'Reports', permission: 'parcels.reports' },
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
    label: 'Safety & Support',
    items: [
      { to: '/sos-alerts', icon: 'emergency', label: 'SOS Alerts', permission: 'sos.manage' },
      { to: '/support', icon: 'support_agent', label: 'Support Tickets', permission: 'support.read' },
      { to: '/notifications', icon: 'notifications', label: 'Notifications', permission: 'notifications.read' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/payments', icon: 'payments', label: 'Payments', permission: 'payments.read' },
      { to: '/wallet', icon: 'account_balance_wallet', label: 'Driver Wallet', permission: 'wallet.read' },
      { to: '/subscriptions', icon: 'card_membership', label: 'Subscriptions', permission: 'subscriptions.read' },
      { to: '/fare-management', icon: 'currency_rupee', label: 'Fare Management', permission: 'fare.read' },
      { to: '/coupons', icon: 'local_offer', label: 'Coupons', permission: 'coupons.read' },
    ],
  },
  {
    label: 'Coins & Rewards',
    items: [
      { to: '/coins', icon: 'currency_rupee', label: 'Coins Dashboard', permission: 'coins.read' },
      { to: '/customer-coins', icon: 'group', label: 'Customer Coins', permission: 'coins.read' },
      { to: '/driver-coins', icon: 'directions_car', label: 'Driver Coins', permission: 'coins.read' },
      { to: '/coin-rules', icon: 'rule', label: 'Coin Rules', permission: 'coins.read' },
      { to: '/levels', icon: 'military_tech', label: 'Levels', permission: 'coins.read' },
      { to: '/benefits-rewards', icon: 'local_offer', label: 'Benefits & Rewards', permission: 'coins.read' },
      { to: '/redemptions', icon: 'redeem', label: 'Redemptions', permission: 'coins.read' },
      { to: '/manual-adjustments', icon: 'edit_note', label: 'Manual Adjustments', permission: 'coins.read' },
      { to: '/ride-parcel-match', icon: 'merge', label: 'Ride + Parcel Match', permission: 'coins.read' },
      { to: '/fraud-abuse', icon: 'security', label: 'Fraud & Abuse', permission: 'coins.read' },
      { to: '/coin-ledger', icon: 'receipt_long', label: 'Coin Ledger', permission: 'coins.read' },
      { to: '/coin-analytics', icon: 'analytics', label: 'Coin Analytics', permission: 'coins.read' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/analytics', icon: 'analytics', label: 'Analytics', permission: 'analytics.read' },
      { to: '/activity-logs', icon: 'manage_search', label: 'Activity Logs', permission: 'logs.read' },
      { to: '/settings', icon: 'settings', label: 'Settings', permission: 'settings.read' },
    ],
  },
]

export default function Sidebar({ open, onClose }) {
  const { admin, logout, hasPermission } = useAuth()
  const { activeCount } = useSos()

  const initials = admin?.name
    ? admin.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'TA'

  const roleDisplay = admin?.role?.replace(/_/g, ' ') || 'Admin'

  const location = useLocation()
  const pathname = location.pathname

  const isItemActive = useCallback((itemTo) => {
    if (itemTo === '/') {
      return pathname === '/'
    }
    if (itemTo === '/parcels') {
      return pathname === '/parcels' || pathname === '/parcels/dashboard'
    }
    if (itemTo === '/parcels/live') {
      return pathname === '/parcels/live' || pathname === '/parcels/tracking'
    }
    if (itemTo === '/parcels/all') {
      const parcelStatusTabs = [
        '/parcels/all',
        '/parcels/pending',
        '/parcels/assigned',
        '/parcels/in-transit',
        '/parcels/delivered',
        '/parcels/cancelled',
        '/parcels/failed',
      ]
      if (parcelStatusTabs.includes(pathname)) return true
      const staticParcelRoutes = [
        '/parcels/dashboard',
        '/parcels/pricing',
        '/parcels/categories',
        '/parcels/restrictions',
        '/parcels/disputes',
        '/parcels/reports',
        '/parcels/live',
        '/parcels/tracking',
      ]
      if (pathname.startsWith('/parcels/') && !staticParcelRoutes.some(r => pathname.startsWith(r))) {
        return true
      }
      return false
    }
    if (pathname === itemTo) return true
    if (pathname.startsWith(itemTo + '/') && itemTo !== '/parcels') {
      return true
    }
    return false
  }, [pathname])

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 lg:hidden backdrop-blur-xs transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 z-50 flex h-dvh-safe w-[260px] max-w-[85vw] flex-col border-r border-outline-variant bg-surface p-4 transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Mobile close button */}
        <button
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-3 top-3.5 z-10 lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-surface-container-high transition-colors"
        >
          <Icon name="close" size={20} />
        </button>

        {/* Brand header */}
        <div className="mb-4 flex items-center gap-3 px-2 pt-1">
          <div className="brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-[2px] shadow-soft">
            <img
              src="/torkk-brand-logo.jpg"
              alt="Torkk"
              className="h-full w-full rounded-[10px] object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold tracking-tight text-on-surface">
              Torkk Admin
            </h1>
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-400">
              Operations Control
            </p>
          </div>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 space-y-4 overflow-y-auto custom-scrollbar pr-1 py-1">
          {navGroups.map((group) => {
            const items = group.items.filter((item) => hasPermission(item.permission))
            if (!items.length) return null
            return (
              <div key={group.label}>
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-600 dark:text-slate-400">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const isSos = item.to === '/sos-alerts'
                    const hasActiveSos = isSos && activeCount > 0
                    const active = isItemActive(item.to)

                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] leading-5 font-medium transition-all duration-150 active:scale-[0.98] ${
                          active
                            ? 'brand-gradient text-white shadow-soft brand-glow font-semibold'
                            : hasActiveSos
                            ? 'bg-red-950/25 border border-red-500/40 text-red-400 hover:bg-red-900/30 hover:text-red-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-surface-container hover:text-on-surface'
                        }`}
                      >
                        {active && (
                          <span className="absolute left-1 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-white" />
                        )}
                        {hasActiveSos ? (
                          <span className="shrink-0 text-sm animate-bounce">🚨</span>
                        ) : (
                          <Icon
                            name={item.icon}
                            size={18}
                            className={`shrink-0 transition-colors ${
                              active ? 'text-white' : 'text-slate-700 dark:text-slate-300 group-hover:text-primary'
                            }`}
                          />
                        )}
                        <span className={`truncate ${hasActiveSos && !active ? 'text-red-400 font-bold' : ''}`}>
                          {item.label}
                        </span>
                        {hasActiveSos && (
                          <span className="ml-auto inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full text-[10px] font-black bg-red-600 text-white shadow-sm animate-pulse tracking-wide tabular-nums">
                            [{activeCount}]
                          </span>
                        )}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        {/* User profile & logout footer */}
        <div className="mt-auto pt-3 border-t border-outline-variant/70">
          <div className="flex items-center gap-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low p-2.5">
            {admin?.avatarUrl ? (
              <img
                src={admin.avatarUrl}
                alt=""
                className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
              />
            ) : (
              <div className="brand-gradient w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-soft">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-on-surface truncate">
                {admin?.name || 'Admin User'}
              </p>
              <p className="text-[10px] text-slate-600 dark:text-slate-400 truncate capitalize">
                {roleDisplay}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-300 hover:text-error hover:bg-surface-container transition-colors shrink-0"
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
