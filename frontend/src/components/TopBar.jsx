import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useSocket } from '../contexts/SocketContext'
import { useSos } from '../contexts/SosContext'
import { useTheme } from '../contexts/ThemeContext'
import { useSidebar } from '../contexts/SidebarContext'
import { formatDate, formatTime, getStoredTimeFormat, getStoredDateFormat } from '../lib/formatDate'
import { resolveNotificationTargetUrl } from '../lib/notificationTarget'
import Icon from './Icon'

const TYPE_COLORS = {
  new_ride:            { dot: 'bg-blue-500',  bg: 'bg-blue-50',       icon: 'local_taxi' },
  ride_accepted:       { dot: 'bg-green-500', bg: 'bg-green-50',      icon: 'check_circle' },
  ride_started:        { dot: 'bg-orange-500',bg: 'bg-orange-50',     icon: 'play_arrow' },
  ride_completed:      { dot: 'bg-green-500', bg: 'bg-green-50',      icon: 'flag' },
  ride_cancelled:      { dot: 'bg-red-500',   bg: 'bg-red-50',        icon: 'cancel' },
  driver_registered:   { dot: 'bg-blue-500',  bg: 'bg-blue-50',       icon: 'person_add' },
  driver_approved:     { dot: 'bg-green-500', bg: 'bg-green-50',      icon: 'verified' },
  driver_rejected:     { dot: 'bg-red-500',   bg: 'bg-red-50',        icon: 'person_off' },
  driver_document_uploaded: { dot: 'bg-purple-500', bg: 'bg-purple-50', icon: 'badge' },
  customer_complaint:  { dot: 'bg-orange-500',bg: 'bg-orange-50',     icon: 'support_agent' },
  complaint_resolved:  { dot: 'bg-green-500', bg: 'bg-green-50',      icon: 'checklist' },
  payment_received:    { dot: 'bg-green-500', bg: 'bg-green-50',      icon: 'payments' },
  payment_failed:      { dot: 'bg-red-500',   bg: 'bg-red-50',        icon: 'payment' },
  payment_refunded:    { dot: 'bg-orange-500',bg: 'bg-orange-50',     icon: 'currency_rupee' },
  subscription_purchased: { dot: 'bg-purple-500', bg: 'bg-purple-50', icon: 'card_membership' },
  subscription_expired:   { dot: 'bg-orange-500', bg: 'bg-orange-50', icon: 'card_membership' },
  wallet_recharge:     { dot: 'bg-blue-500',  bg: 'bg-blue-50',       icon: 'account_balance_wallet' },
  coupon_created:      { dot: 'bg-teal-500',  bg: 'bg-teal-50',       icon: 'local_offer' },
  coupon_expired:      { dot: 'bg-orange-500',bg: 'bg-orange-50',     icon: 'sell' },
  system_alert:        { dot: 'bg-amber-500', bg: 'bg-amber-50',      icon: 'warning' },
  server_error:        { dot: 'bg-red-600',   bg: 'bg-red-50',        icon: 'bug_report' },
  admin_login:         { dot: 'bg-indigo-500',bg: 'bg-indigo-50',     icon: 'login' },
  maintenance:         { dot: 'bg-amber-500', bg: 'bg-amber-50',      icon: 'construction' },
}

const TYPE_ICONS_FALLBACK = {
  sos: 'emergency',
  sos_response: 'emergency',
  payment: 'payments',
  broadcast: 'campaign',
}

function getRelativeTime(ts) {
  if (!ts) return ''
  const now = Date.now()
  const diff = now - (new Date(ts).getTime())
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

function getNotifColor(n) {
  const t = n.type || ''
  if (TYPE_COLORS[t]) return TYPE_COLORS[t]
  if (n.priority === 'critical') return { dot: 'bg-red-500', bg: 'bg-red-50', icon: 'warning' }
  return { dot: 'bg-gray-400', bg: 'bg-gray-50', icon: 'notifications' }
}

function getNotifIcon(n) {
  const t = n.type || ''
  return TYPE_COLORS[t]?.icon || TYPE_ICONS_FALLBACK[t] || 'notifications'
}

export default function TopBar({ onMenuClick }) {
  const { admin, logout, hasPermission } = useAuth()
  const isSupportAgent = admin?.role === 'support_executive'
  const { isCollapsed, toggleSidebar } = useSidebar()
  const { connected, unreadSosCount, clearUnreadSos, unreadNotifCount, clearUnreadNotifs, liveNotifications, dismissNotification } = useSocket()
  const { activeCount } = useSos()
  const { toggleTheme, isDark } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const [now, setNow] = useState(new Date())
  const [timeFmt, setTimeFmt] = useState(getStoredTimeFormat())
  const [dateFmt, setDateFmt] = useState(getStoredDateFormat())
  const [showNotifPanel, setShowNotifPanel] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearchResults, setShowSearchResults] = useState(false)
  const [activeSearchIndex, setActiveSearchIndex] = useState(0)
  const [searchPanelStyle, setSearchPanelStyle] = useState({})
  const searchRef = useRef(null)
  const mobileSearchRef = useRef(null)
  const paletteInputRef = useRef(null)
  const modalRef = useRef(null)

  const openSearch = useCallback(() => {
    const desktopRect = searchRef.current?.getBoundingClientRect()
    const mobileRect = mobileSearchRef.current?.getBoundingClientRect()
    const anchor = desktopRect?.width ? desktopRect : mobileRect

    if (anchor?.width) {
      const viewportWidth = window.innerWidth
      const panelWidth = Math.min(Math.max(anchor.width, 360), Math.min(560, viewportWidth - 32))
      const left = Math.min(Math.max(anchor.right - panelWidth, 16), viewportWidth - panelWidth - 16)
      const top = anchor.bottom + 8
      setSearchPanelStyle({
        position: 'fixed',
        top,
        left,
        width: panelWidth,
        maxHeight: Math.max(180, window.innerHeight - top - 16),
      })
    }

    setShowSearchResults(true)
  }, [])

  const closeSearch = useCallback(() => {
    setShowSearchResults(false)
    setSearchQuery('')
    setActiveSearchIndex(0)
    searchRef.current?.blur()
    paletteInputRef.current?.blur()
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }, [])

  useEffect(() => {
    if (!showSearchResults) return

    const handleOutsideClick = (e) => {
      // Do nothing if click is inside the modal card
      if (modalRef.current && modalRef.current.contains(e.target)) {
        return
      }
      // Do nothing if click is on the header search trigger itself
      if (searchRef.current && (searchRef.current === e.target || searchRef.current.parentElement?.contains(e.target))) {
        return
      }
      closeSearch()
    }

    document.addEventListener('mousedown', handleOutsideClick, true)
    document.addEventListener('touchstart', handleOutsideClick, true)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick, true)
      document.removeEventListener('touchstart', handleOutsideClick, true)
    }
  }, [showSearchResults, closeSearch])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!showSearchResults) return
    const frame = requestAnimationFrame(() => paletteInputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [showSearchResults])

  useEffect(() => {
    const onChange = () => {
      setTimeFmt(getStoredTimeFormat())
      setDateFmt(getStoredDateFormat())
    }
    window.addEventListener('storage', onChange)
    window.addEventListener('torkk-display-pref-change', onChange)
    return () => {
      window.removeEventListener('storage', onChange)
      window.removeEventListener('torkk-display-pref-change', onChange)
    }
  }, [])

  useEffect(() => {
    const handler = (e) => {
      if (isSupportAgent) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        openSearch()
        searchRef.current?.focus()
      }
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault()
        openSearch()
        searchRef.current?.focus()
      }
      if (e.key === 'Escape') {
        setShowNotifPanel(false)
        closeSearch()
      }
    }
    document.addEventListener('keydown', handler)
    return () => { document.removeEventListener('keydown', handler) }
  }, [closeSearch, isSupportAgent, openSearch])

  // Live clock pill formatting: [Clock Icon] 06:34 PM · Wed, 16 Sep
  const pillTimeStr = formatTime(now, timeFmt)
  const pillDateStr = formatDate(now, dateFmt)

  // Full date, day, and timezone for hover tooltip (e.g. "Wednesday, September 16, 2026 (IST)")
  const fullDateTooltip = (() => {
    const fullDay = now.toLocaleDateString('en-US', { weekday: 'long' })
    const fullMonth = now.toLocaleDateString('en-US', { month: 'long' })
    let tzAbbr = ''
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(now)
      const tzPart = parts.find((p) => p.type === 'timeZoneName')
      tzAbbr = tzPart ? ` (${tzPart.value})` : ''
    } catch {
      // fallback
    }
    return `${fullDay}, ${fullMonth} ${now.getDate()}, ${now.getFullYear()}${tzAbbr}`
  })()

  const handleNotifClick = (n) => {
    dismissNotification(n.id)
    setShowNotifPanel(false)
    if (n.targetUrl) navigate(resolveNotificationTargetUrl(n.targetUrl))
  }

  const visibleNotifs = liveNotifications.slice(0, 10)

  const getBreadcrumbs = (pathname) => {
    const routes = {
      '/': { module: 'Operations', page: 'Overview' },
      '/live-rides': { module: 'Operations', page: 'Live Rides' },
      '/ride-requests': { module: 'Operations', page: 'Ride Requests' },
      '/ride-history': { module: 'Operations', page: 'Ride History' },
      '/parcels': { module: 'Parcels', page: 'Operations Dashboard' },
      '/parcels/dashboard': { module: 'Parcels', page: 'Operations Dashboard' },
      '/parcels/all': { module: 'Parcels', page: 'All Parcels' },
      '/parcels/live': { module: 'Parcels', page: 'Live Tracking' },
      '/parcels/tracking': { module: 'Parcels', page: 'Live Tracking' },
      '/parcels/pricing': { module: 'Parcels', page: 'Pricing Rules' },
      '/parcels/categories': { module: 'Parcels', page: 'Categories' },
      '/parcels/restrictions': { module: 'Parcels', page: 'Restrictions' },
      '/parcels/disputes': { module: 'Parcels', page: 'Disputes & Claims' },
      '/parcels/reports': { module: 'Parcels', page: 'Reports & Analytics' },
      '/customers': { module: 'People', page: 'Customers' },
      '/drivers': { module: 'People', page: 'Drivers' },
      '/driver-verification': { module: 'People', page: 'Driver Verification' },
      '/sos-alerts': { module: 'Safety & Support', page: 'SOS Alerts' },
      '/support': { module: 'Safety & Support', page: 'Support Desk' },
      '/support/flows': { module: 'Safety & Support', page: 'Flow & FAQ Builder' },
      '/notifications': { module: 'Safety & Support', page: 'Notifications' },
      '/notifications/inbox': { module: 'Safety & Support', page: 'Notification Inbox' },
      '/payments': { module: 'Finance', page: 'Payments' },
      '/wallet': { module: 'Finance', page: 'Driver Wallet' },
      '/subscriptions': { module: 'Finance', page: 'Subscriptions' },
      '/fare-management': { module: 'Finance', page: 'Fare Management' },
      '/coupons': { module: 'Finance', page: 'Coupons' },
      '/analytics': { module: 'Administration', page: 'Analytics' },
      '/activity-logs': { module: 'Administration', page: 'Activity Logs' },
      '/settings': { module: 'Administration', page: 'Settings' },
    }

    if (routes[pathname]) return routes[pathname]

    if (pathname.startsWith('/parcels/')) {
      const sub = pathname.replace('/parcels/', '')
      if (['pending', 'assigned', 'in-transit', 'delivered', 'cancelled', 'failed'].includes(sub)) {
        const titleCase = sub.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')
        return { module: 'Parcels', page: `Parcels (${titleCase})` }
      }
      return { module: 'Parcels', page: 'Parcel Details' }
    }

    const segments = pathname.split('/').filter(Boolean)
    if (segments.length === 0) return { module: 'Operations', page: 'Overview' }
    const moduleName = segments[0].charAt(0).toUpperCase() + segments[0].slice(1).replace(/-/g, ' ')
    const pageName = segments.length > 1
      ? segments[1].charAt(0).toUpperCase() + segments[1].slice(1).replace(/-/g, ' ')
      : 'Overview'
    return { module: moduleName, page: pageName }
  }

  const breadcrumbs = getBreadcrumbs(location.pathname)

  const searchablePages = [
    { label: 'Dashboard', keywords: 'overview home analytics', icon: 'dashboard', to: '/', permission: 'analytics.read' },
    { label: 'Live Rides', keywords: 'tracking active operations', icon: 'location_on', to: '/live-rides', permission: 'rides.read' },
    { label: 'Ride Requests', keywords: 'bookings pending rides', icon: 'hail', to: '/ride-requests', permission: 'rides.read' },
    { label: 'Ride History', keywords: 'completed past rides', icon: 'history', to: '/ride-history', permission: 'rides.read' },
    { label: 'Parcel Dashboard', keywords: 'parcels logistics dispatch orders', icon: 'local_shipping', to: '/parcels', permission: 'parcels.read' },
    { label: 'All Parcels', keywords: 'parcel table orders manifests delivery', icon: 'inventory_2', to: '/parcels/all', permission: 'parcels.read' },
    { label: 'Parcel Live Tracking', keywords: 'courier gps map radar in-transit', icon: 'share_location', to: '/parcels/live', permission: 'parcels.read' },
    { label: 'Parcel Pricing Rules', keywords: 'parcel tariffs rates per km base fare', icon: 'price_change', to: '/parcels/pricing', permission: 'parcels.pricing' },
    { label: 'Parcel Categories', keywords: 'parcel size weight limits fleet bike auto', icon: 'category', to: '/parcels/categories', permission: 'parcels.categories' },
    { label: 'Parcel Restrictions', keywords: 'prohibited goods compliance hazardous contraband', icon: 'block', to: '/parcels/restrictions', permission: 'parcels.categories' },
    { label: 'Parcel Disputes', keywords: 'claims refunds compensation damage', icon: 'report_problem', to: '/parcels/disputes', permission: 'parcels.disputes' },
    { label: 'Parcel Reports', keywords: 'logistics analytics metrics export kpi', icon: 'assessment', to: '/parcels/reports', permission: 'parcels.reports' },
    { label: 'SOS Alerts', keywords: 'safety emergency critical', icon: 'emergency', to: '/sos-alerts', permission: 'sos.manage' },
    { label: 'Customers', keywords: 'users riders', icon: 'group', to: '/customers', permission: 'customers.read' },
    { label: 'Drivers', keywords: 'partners online', icon: 'group', to: '/drivers', permission: 'drivers.read' },
    { label: 'Driver Verification', keywords: 'kyc documents approval', icon: 'verified_user', to: '/driver-verification', permission: 'kyc.read' },
    { label: 'Payments', keywords: 'finance transactions failed', icon: 'payments', to: '/payments', permission: 'payments.read' },
    { label: 'Wallet', keywords: 'balance earnings', icon: 'account_balance_wallet', to: '/wallet', permission: 'wallet.read' },
    { label: 'Subscriptions', keywords: 'plans billing passes', icon: 'card_membership', to: '/subscriptions', permission: 'subscriptions.read' },
    { label: 'Fare Management', keywords: 'pricing toll routes', icon: 'payments', to: '/fare-management', permission: 'fare.read' },
    { label: 'Coupons', keywords: 'offers discounts', icon: 'local_offer', to: '/coupons', permission: 'coupons.read' },
    { label: 'Notification Center', keywords: 'broadcast messaging alerts', icon: 'notifications', to: '/notifications', permission: 'notifications.read' },
    { label: 'Support Tickets', keywords: 'help complaints desk', icon: 'support_agent', to: '/support', permission: 'support.read' },
    { label: 'Flow & FAQ Builder', keywords: 'support chatbot decision tree questions faq', icon: 'account_tree', to: '/support/flows', permission: 'support.manage_flows' },
    { label: 'Activity Logs', keywords: 'audit history security', icon: 'history', to: '/activity-logs', permission: 'logs.read' },
    { label: 'Settings', keywords: 'configuration preferences system', icon: 'settings', to: '/settings', permission: 'settings.read' },
  ]
  const normalizedSearch = searchQuery.trim().toLowerCase()
  const searchResults = searchablePages.filter((page) =>
    (Array.isArray(page.permission)
      ? page.permission.every(hasPermission)
      : hasPermission(page.permission)) &&
    (!normalizedSearch || `${page.label} ${page.keywords}`.includes(normalizedSearch))
  ).slice(0, 6)

  const goToSearchResult = (page) => {
    closeSearch()
    navigate(page.to)
  }

  const handleSearchChange = (value) => {
    setSearchQuery(value)
    setActiveSearchIndex(0)
    setShowSearchResults(true)
  }

  const handleSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!searchResults.length) return
      event.preventDefault()
      setActiveSearchIndex((index) => (
        event.key === 'ArrowDown'
          ? (index + 1) % searchResults.length
          : (index - 1 + searchResults.length) % searchResults.length
      ))
      return
    }
    if (event.key === 'Enter' && searchResults[0]) {
      event.preventDefault()
      goToSearchResult(searchResults[activeSearchIndex] || searchResults[0])
    }
    if (event.key === 'Escape') {
      closeSearch()
    }
  }

  return (
    <header className={`sticky top-0 z-30 flex h-[var(--app-header-height)] shrink-0 items-center justify-between gap-2 border-b border-outline-variant bg-surface/90 px-6 sm:px-8 lg:px-10 xl:px-12 backdrop-blur-md sm:gap-4 transition-all duration-300 ease-in-out ${
      isCollapsed ? 'lg:ml-20' : 'lg:ml-64'
    }`}>
      {/* ── Left: brand (mobile only, sidebar is hidden below lg) ── */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 lg:flex-initial shrink-0">
        <button
          onClick={onMenuClick}
          aria-label="Open menu"
          className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 -ml-1 rounded-btn flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors shrink-0"
        >
          <Icon name="menu" />
        </button>
        <div className="lg:hidden flex items-center gap-2 min-w-0">
          <span className="brand-gradient flex h-8 w-8 shrink-0 rounded-lg p-[2px]">
            <img src="/torkk-brand-logo.webp" alt="Torkk" className="h-full w-full rounded-[7px] object-cover" />
          </span>
          <span className="hidden sm:inline font-headline-md text-headline-md font-bold brand-gradient-text leading-none truncate">Torkk Admin</span>
        </div>
        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 -ml-2 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer mr-1"
          >
            {isCollapsed ? (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            )}
          </button>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{breadcrumbs.module}</span>
          <Icon name="chevron_right" size={16} className="text-slate-500 dark:text-slate-500 shrink-0" />
          <span className="text-sm font-bold text-on-surface whitespace-nowrap">{breadcrumbs.page}</span>
        </div>
      </div>

      {/* ── Global Search Bar ── */}
      {!isSupportAgent && <div className="relative hidden md:flex flex-1 min-w-0 items-center justify-end pl-4 pr-3">
        <div
          onClick={() => {
            openSearch()
            paletteInputRef.current?.focus()
          }}
          className="relative flex w-72 max-w-full items-center rounded-xl border border-outline-variant/70 bg-surface-container-low/70 shadow-sm transition-all cursor-text focus-within:border-primary/60 focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/15 lg:w-80 xl:w-96"
        >
          <Icon name="search" size={18} className="pointer-events-none absolute left-3.5 text-slate-400 w-4 h-4 shrink-0" />
          <input
            ref={searchRef}
            value={searchQuery}
            onChange={(event) => handleSearchChange(event.target.value)}
            onFocus={openSearch}
            onClick={(e) => {
              e.stopPropagation()
              setShowSearchResults(true)
            }}
            onKeyDown={handleSearchKeyDown}
            aria-label="Search admin pages"
            placeholder="Search admin pages..."
            className="w-full h-10 bg-transparent pl-10 pr-4 text-sm text-on-surface placeholder:text-secondary/75 focus:outline-none"
          />
        </div>
      </div>}

      {!isSupportAgent && showSearchResults && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-transparent"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeSearch()
            }
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeSearch()
            }
          }}
          role="presentation"
        >
          <div
            ref={modalRef}
            style={searchPanelStyle}
            className="overflow-hidden rounded-xl border border-outline-variant bg-surface shadow-xl"
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Quick navigation"
          >
            <div className="flex items-center gap-2 sm:gap-3 border-b border-outline-variant px-4 py-3">
              <Icon name="search" size={21} className="shrink-0 text-primary" />
              <input
                ref={paletteInputRef}
                value={searchQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                aria-label="Search admin pages"
                placeholder="Search admin pages..."
                className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-secondary/75"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setActiveSearchIndex(0)
                    paletteInputRef.current?.focus()
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-secondary hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                  title="Clear text"
                  aria-label="Clear text"
                >
                  <Icon name="close" size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={closeSearch}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close search (Esc)"
                aria-label="Close search"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="max-h-[min(60vh,420px)] overflow-y-auto py-2">
              <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary">
                {normalizedSearch ? 'Matching pages' : 'Quick navigation'}
              </div>
              {searchResults.length ? searchResults.map((page, index) => (
                <button
                  type="button"
                  key={page.to}
                  onClick={() => goToSearchResult(page)}
                  onMouseEnter={() => setActiveSearchIndex(index)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-on-surface transition-colors ${
                    index === activeSearchIndex ? 'bg-primary-container/60' : 'hover:bg-surface-container-low'
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary"><Icon name={page.icon} size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-normal font-semibold">{page.label}</span>
                    <span className="block whitespace-normal text-[11px] leading-5 text-secondary">{page.keywords}</span>
                  </span>
                  {index === activeSearchIndex
                    ? <kbd className="hidden shrink-0 rounded border border-outline-variant bg-surface px-1.5 py-0.5 text-[10px] text-secondary sm:block">Enter</kbd>
                    : <Icon name="arrow_forward" size={17} className="shrink-0 text-secondary" />}
                </button>
              )) : (
                <p className="px-4 py-8 text-center text-xs text-secondary">No admin pages found</p>
              )}
            </div>
            <div className="hidden items-center justify-between border-t border-outline-variant bg-surface-container-low px-4 py-2 text-[10px] text-secondary sm:flex select-none">
              <span>↑ ↓ to navigate · Enter to open</span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setActiveSearchIndex(0)
                  paletteInputRef.current?.focus()
                }}
                className="hover:text-on-surface transition-colors cursor-pointer"
              >
                Clear search
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Right: action group ── */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 h-full shrink-0">
        {/* Mobile search toggle */}
        {!isSupportAgent && <button
          type="button"
          onClick={openSearch}
          ref={mobileSearchRef}
          className="md:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-btn flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors cursor-pointer"
          title="Search rides, drivers, orders, tickets"
          aria-label="Search"
        >
          <Icon name="search" size={20} />
        </button>}

        {/* Date pill */}
        <div
          className="hidden xl:flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300 shadow-2xs select-none"
          title={fullDateTooltip}
        >
          <Icon name="calendar_today" size={15} className="text-slate-400 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {pillDateStr}
          </span>
        </div>

        {/* Time pill */}
        <div
          className="hidden md:flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300 shadow-2xs select-none"
          title={fullDateTooltip}
        >
          <Icon name="schedule" size={15} className="text-slate-400 shrink-0" />
          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
            {pillTimeStr}
          </span>
        </div>

        {/* Current operations scope (display only; region filters are page-specific) */}
        {!isSupportAgent && <div
          role="status"
          aria-label="Current operations scope: All Operations"
          className="hidden lg:flex items-center px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 shadow-2xs select-none"
        >
          <span>All Operations</span>
        </div>}

        {/* Theme toggle */}
        <button onClick={toggleTheme} className="w-8 h-8 sm:w-9 sm:h-9 rounded-btn flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors" title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
          <Icon name={isDark ? 'light_mode' : 'dark_mode'} size={24} />
        </button>

        {/* SOS Alert Button */}
        {hasPermission('sos.manage') && (() => {
          const count = activeCount > 0 ? activeCount : unreadSosCount
          return (
            <button
              onClick={() => { clearUnreadSos(); navigate('/sos-alerts') }}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-btn flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface-container-low transition-colors relative ${
                count > 0 ? 'text-error animate-bounce' : ''
              }`}
              title="SOS Alerts"
            >
              <Icon name="emergency" size={24} />
              {count > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-error text-on-error rounded-full text-[10px] font-bold px-1">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </button>
          )
        })()}

        {/* Notifications Bell */}
        {hasPermission('notifications.read') && <div className="relative">
          <button
            onClick={() => { setShowNotifPanel(!showNotifPanel); if (!showNotifPanel) clearUnreadNotifs(); }}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-btn flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors relative"
          >
            <Icon name="notifications" size={24} />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-error text-on-error rounded-full text-[10px] font-bold px-1 animate-pulse">
                {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
              </span>
            )}
          </button>
          {showNotifPanel && (
            <div className="fixed inset-0 z-40 sm:hidden bg-black/40" onClick={() => setShowNotifPanel(false)} />
          )}
          {showNotifPanel && (
            <div className="fixed sm:absolute left-0 right-0 top-0 sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px] bg-surface border-b sm:border border-outline-variant rounded-b-xl sm:rounded-card shadow-2xl z-50 max-h-[100dvh] sm:max-h-[480px] overflow-hidden">
              <div className="sm:hidden flex items-center justify-between p-3 border-b border-outline-variant">
                <span className="text-label-md font-bold">Notifications</span>
                <button onClick={() => setShowNotifPanel(false)} aria-label="Close notifications" className="w-8 h-8 rounded-btn flex items-center justify-center text-secondary hover:bg-surface-container-low transition-colors">
                  <Icon name="close" size={18} />
                </button>
              </div>
              <div className="hidden sm:flex p-3 border-b border-outline-variant justify-between items-center">
                <span className="text-label-md font-bold">Notifications</span>
                <span className="text-[10px] text-secondary">{liveNotifications.length > 0 ? `${liveNotifications.length} new` : ''}</span>
              </div>
              <div className="overflow-y-auto max-h-[360px]">
                {visibleNotifs.length === 0 ? (
                  <div className="p-8 text-center">
                    <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-surface-container-low flex items-center justify-center">
                      <Icon name="notifications_off" className="text-secondary" size={24} />
                    </div>
                    <p className="text-body-sm text-secondary">No new notifications</p>
                  </div>
                ) : (
                  visibleNotifs.map((n) => {
                    const colors = getNotifColor(n)
                    const icon = n.icon || getNotifIcon(n)
                    return (
                      <div
                        key={n.id}
                        onClick={() => handleNotifClick(n)}
                        className="px-4 py-3 border-b border-outline-variant last:border-0 flex items-start gap-3 hover:bg-surface-container-low cursor-pointer transition-all active:scale-[0.99]"
                      >
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${colors.bg}`}
                        >
                          <Icon name={icon} className={colors.dot.replace('bg-', 'text-')} size={18} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-body-sm font-semibold truncate">{n.title}</p>
                            <span className="text-[10px] text-secondary whitespace-nowrap shrink-0">{getRelativeTime(n.timestamp)}</span>
                          </div>
                          <p className="text-[11px] text-secondary line-clamp-2 mt-0.5">{n.message}</p>
                          {n.type === 'broadcast' && (
                            <span className="text-[10px] text-purple-600 font-medium mt-1 inline-block">
                              {n.channel?.toUpperCase()} {n.targetAudience ? `· ${n.targetAudience.replace(/_/g, ' ')}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
              <div
                onClick={() => { setShowNotifPanel(false); navigate('/notifications/inbox') }}
                className="p-3 border-t border-outline-variant text-center text-label-sm font-bold text-primary hover:bg-surface-container-low cursor-pointer transition-colors"
              >
                View All Notifications
              </div>
            </div>
          )}
        </div>}
      </div>
    </header>
  )
}
