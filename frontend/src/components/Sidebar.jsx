import { useState, useEffect, useCallback } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useSos } from '../contexts/SosContext'
import { useSocket } from '../contexts/SocketContext'
import { useSidebar } from '../contexts/SidebarContext'
import Icon from './Icon'

const navGroups = [
  {
    label: 'Operations',
    items: [
      { to: '/', icon: 'dashboard', label: 'Dashboard', permission: 'analytics.read' },
      { to: '/live-rides', icon: 'location_on', label: 'Live Rides', permission: 'rides.read' },
      { to: '/service-areas', icon: 'map', label: 'Service Areas', permission: 'service_areas.read' },
      { to: '/ai-alerts', icon: 'psychology', label: 'AI Safety Alerts', permission: 'rides.read' },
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
      { to: '/drivers', icon: 'group', label: 'Drivers', permission: 'drivers.read' },
      { to: '/driver-verification', icon: 'verified_user', label: 'Driver Verification', permission: 'kyc.read' },
    ],
  },
  {
    label: 'Safety & Support',
    items: [
      { to: '/sos-alerts', icon: 'emergency', label: 'SOS Alerts', permission: 'sos.manage' },
      { to: '/support', icon: 'support_agent', label: 'Support Tickets', permission: 'support.read' },
      { to: '/support/chats', icon: 'forum', label: 'AI Chat Inbox', permission: 'support.read' },
      { to: '/support/flows', icon: 'account_tree', label: 'Flow & FAQ Builder', permission: 'support.manage_flows' },
      { to: '/notifications', icon: 'notifications', label: 'Notification Center', permission: 'notifications.read' },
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
  const { unreadAiAlertCount } = useSocket()
  const { isCollapsed, toggleSidebar } = useSidebar()

  const initials = admin?.name
    ? admin.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'TA'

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
    if (itemTo === '/support') {
      return pathname === '/support'
    }
    // The bell's inbox is a separate destination from the notification center.
    if (itemTo === '/notifications') {
      return pathname === '/notifications'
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

  // Independent accordion state for all 7 sections
  const [openSections, setOpenSections] = useState(() => {
    const initial = {
      'OPERATIONS': true,
      'PARCEL MANAGEMENT': false,
      'PEOPLE': false,
      'SAFETY & SUPPORT': false,
      'FINANCE': false,
      'COINS & REWARDS': false,
      'ADMINISTRATION': false,
    }
    // Determine which section contains the initial active route
    const activeSection = navGroups.find((group) =>
      group.items.some((item) => isItemActive(item.to))
    )
    if (activeSection) {
      initial[activeSection.label.toUpperCase()] = true
    }
    return initial
  })

  // Reusable toggle function
  const toggleSection = useCallback((sectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }))
  }, [])

  // Automatically expand the section containing the current active route whenever pathname changes
  useEffect(() => {
    const activeSection = navGroups.find((group) =>
      group.items.some((item) => isItemActive(item.to))
    )
    if (activeSection) {
      const key = activeSection.label.toUpperCase()
      setOpenSections((prev) => {
        if (prev[key]) return prev
        return { ...prev, [key]: true }
      })
    }
  }, [pathname, isItemActive])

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
        className={`fixed left-0 top-0 z-50 flex h-dvh-safe max-w-[85vw] flex-col border-r border-[#172147] bg-[#0b112c] text-white transition-all duration-300 ease-in-out lg:translate-x-0 ${
          open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        } ${
          isCollapsed ? 'w-64 lg:w-20 p-4 lg:px-2.5 lg:py-4' : 'w-64 lg:w-64 p-4'
        }`}
      >
        {/* Modern Sidebar Collapse / Expand Toggle Button (Desktop) */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="group absolute -right-3 top-6 z-30 hidden lg:flex items-center justify-center w-6 h-6 rounded-full border border-slate-700 bg-[#0b112c] text-slate-300 shadow-md hover:border-blue-500/60 hover:bg-[#151f4d] hover:text-white transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 active:scale-95"
        >
          {isCollapsed ? (
            <svg
              className="w-3.5 h-3.5 text-slate-300 group-hover:text-white transition-transform duration-200 group-hover:translate-x-0.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          ) : (
            <svg
              className="w-3.5 h-3.5 text-slate-300 group-hover:text-white transition-transform duration-200 group-hover:-translate-x-0.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          )}
        </button>

        {/* Mobile close button */}
        <button
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-3 top-3.5 z-10 lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors"
        >
          <Icon name="close" size={20} />
        </button>

        {/* Brand header */}
        <div
          className={`mb-4 flex items-center pt-1 transition-all duration-300 ${
            isCollapsed ? 'lg:justify-center lg:px-0 px-2 gap-3' : 'px-2 gap-3'
          }`}
          title={isCollapsed ? 'Operations · Control Center' : undefined}
        >
          <div className="brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-[2px] shadow-soft">
            <img
              src="/torkk-brand-logo.webp"
              alt="Torkk"
              className="h-full w-full rounded-[10px] object-cover"
            />
          </div>
          <div className={`min-w-0 flex-1 transition-opacity duration-200 ${isCollapsed ? 'lg:hidden' : ''}`}>
            <h1 className="truncate text-base font-bold tracking-tight text-white leading-none">
              Operations
            </h1>
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 mt-1">
              Control Center
            </p>
          </div>
        </div>

        {/* Navigation list */}
        <nav
          className={`flex-1 overflow-y-auto custom-scrollbar py-1 transition-all duration-300 ${
            isCollapsed ? 'lg:px-0.5 space-y-2 lg:space-y-2 pr-1' : 'space-y-2 pr-1'
          }`}
        >
          {navGroups.map((group, groupIndex) => {
            const items = group.items.filter((item) => (
              Array.isArray(item.permission)
                ? item.permission.every(hasPermission)
                : hasPermission(item.permission)
            ))
            if (!items.length) return null

            const sectionKey = group.label.toUpperCase()
            const isOpen = !!openSections[sectionKey]
            const sectionSlug = group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')

            return (
              <div key={group.label} className={isCollapsed ? 'space-y-1' : ''}>
                {/* Collapsible Section Header Button */}
                <button
                  type="button"
                  id={`sidebar-header-${sectionSlug}`}
                  onClick={() => toggleSection(sectionKey)}
                  aria-expanded={isOpen}
                  aria-controls={`sidebar-section-${sectionSlug}`}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-[15px] font-semibold uppercase tracking-[0.04em] text-slate-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors focus:outline-none select-none cursor-pointer ${
                    isCollapsed ? 'lg:hidden' : ''
                  }`}
                  style={{ fontSize: '15px', lineHeight: '22px', letterSpacing: '0.04em' }}
                >
                  <span className="truncate">{group.label}</span>
                  <Icon
                    name="expand_more"
                    size={17}
                    className={`inline-block shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {/* Subtle divider in compact desktop rail */}
                {isCollapsed && groupIndex > 0 && (
                  <div className="hidden lg:block my-2 mx-2 border-t border-white/10" />
                )}

                {/* Animated Accordion Container */}
                <div
                  id={`sidebar-section-${sectionSlug}`}
                  role="region"
                  aria-labelledby={`sidebar-header-${sectionSlug}`}
                  className={`overflow-hidden transition-all duration-200 ease-in-out ${
                    isCollapsed
                      ? 'lg:max-h-[1000px] lg:opacity-100 lg:pointer-events-auto'
                      : ''
                  } ${
                    isOpen
                      ? 'max-h-[1000px] opacity-100'
                      : 'max-h-0 opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="space-y-0.5 pt-0.5">
                  {items.map((item) => {
                    const isSos = item.to === '/sos-alerts'
                    const isAiAlerts = item.to === '/ai-alerts'
                    const hasActiveSos = isSos && activeCount > 0
                    const hasActiveAiAlerts = isAiAlerts && unreadAiAlertCount > 0
                    const active = isItemActive(item.to)

                    const tooltipText = isCollapsed
                      ? (hasActiveSos ? `${item.label} (${activeCount} active SOS)` : hasActiveAiAlerts ? `${item.label} (${unreadAiAlertCount} active)` : item.label)
                      : undefined

                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        title={tooltipText}
                        aria-label={item.label}
                        className={`group relative flex items-center rounded-xl text-sm leading-5 font-medium transition-all duration-200 active:scale-[0.98] ${
                          isCollapsed
                            ? 'lg:justify-center lg:w-11 lg:h-11 lg:mx-auto lg:p-0 px-3 py-2 gap-3'
                            : 'gap-3 px-3 py-2'
                        } ${
                          active
                            ? 'brand-gradient text-white shadow-soft brand-glow font-bold'
                            : hasActiveSos
                            ? 'bg-red-950/40 border border-red-500/40 text-red-300 hover:bg-red-900/40 hover:text-white font-semibold'
                            : hasActiveAiAlerts
                            ? 'bg-amber-950/40 border border-amber-500/40 text-amber-300 hover:bg-amber-900/40 font-semibold'
                            : 'text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        {active && (
                          <span
                            className={`absolute left-1 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-white ${
                              isCollapsed ? 'lg:hidden' : ''
                            }`}
                          />
                        )}
                        {hasActiveSos ? (
                          <span className="shrink-0 text-base animate-bounce">🚨</span>
                        ) : (
                          <Icon
                            name={item.icon}
                            size={19}
                            className={`shrink-0 transition-colors ${
                              active ? 'text-white' : hasActiveAiAlerts ? 'text-amber-400' : 'text-slate-400 group-hover:text-white'
                            }`}
                          />
                        )}
                        {/* Menu Item Label (Hidden when collapsed) */}
                        <span
                          className={`truncate ${hasActiveSos && !active ? 'text-red-300 font-bold' : hasActiveAiAlerts && !active ? 'text-amber-300 font-bold' : ''} ${
                            isCollapsed ? 'lg:hidden' : ''
                          }`}
                        >
                          {item.label}
                        </span>
                        {/* Expanded Alert Counts */}
                        {hasActiveSos && (
                          <span
                            className={`ml-auto inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full text-xs font-black bg-red-600 text-white shadow-sm animate-pulse tracking-wide tabular-nums ${
                              isCollapsed ? 'lg:hidden' : ''
                            }`}
                          >
                            [{activeCount}]
                          </span>
                        )}
                        {hasActiveAiAlerts && !hasActiveSos && (
                          <span
                            className={`ml-auto inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full text-[10px] font-bold bg-amber-500 text-white shadow-sm tracking-wide tabular-nums ${
                              isCollapsed ? 'lg:hidden' : ''
                            }`}
                          >
                            {unreadAiAlertCount}
                          </span>
                        )}
                        {/* Collapsed Pulsing Alert Badge */}
                        {hasActiveSos && isCollapsed && (
                          <span className="hidden lg:flex absolute top-1 right-1 h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
                          </span>
                        )}
                        {hasActiveAiAlerts && isCollapsed && !hasActiveSos && (
                          <span className="hidden lg:flex absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-500" />
                        )}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
        </nav>

        {/* User profile & logout footer */}
        <div className="mt-auto pt-3 border-t border-white/10">
          {/* Collapsed View (Desktop Icon Rail) */}
          {isCollapsed ? (
            <div className="hidden lg:flex flex-col items-center gap-2 py-1">
              <div
                title={admin?.name || 'Admin User'}
                className="cursor-pointer"
              >
                {admin?.avatarUrl ? (
                  <img
                    src={admin.avatarUrl}
                    alt=""
                    className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0"
                  />
                ) : (
                  <div className="brand-gradient w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-soft">
                    {initials}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-white/10 transition-colors shrink-0"
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          ) : null}

          {/* Full View (Desktop Expanded & Mobile Drawer) */}
          <div
            className={`flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#12193b] p-2.5 ${
              isCollapsed ? 'lg:hidden' : ''
            }`}
          >
            {admin?.avatarUrl ? (
              <img
                src={admin.avatarUrl}
                alt=""
                className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0"
              />
            ) : (
              <div className="brand-gradient w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-soft">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {admin?.name || 'Admin User'}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-white/10 transition-colors shrink-0"
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
