import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'

const NOTIF_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'new_ride', label: 'Ride Booked' },
  { value: 'ride_accepted', label: 'Ride Accepted' },
  { value: 'ride_started', label: 'Ride Started' },
  { value: 'ride_completed', label: 'Ride Completed' },
  { value: 'ride_cancelled', label: 'Ride Cancelled' },
  { value: 'driver_registered', label: 'Driver Registered' },
  { value: 'driver_approved', label: 'Driver Approved' },
  { value: 'driver_rejected', label: 'Driver Rejected' },
  { value: 'driver_document_uploaded', label: 'Documents Uploaded' },
  { value: 'customer_complaint', label: 'Customer Complaint' },
  { value: 'complaint_resolved', label: 'Complaint Resolved' },
  { value: 'payment_received', label: 'Payment Received' },
  { value: 'payment_failed', label: 'Payment Failed' },
  { value: 'payment_refunded', label: 'Payment Refunded' },
  { value: 'subscription_purchased', label: 'Subscription Purchased' },
  { value: 'subscription_expired', label: 'Subscription Expired' },
  { value: 'wallet_recharge', label: 'Wallet Recharge' },
  { value: 'coupon_created', label: 'Coupon Created' },
  { value: 'coupon_expired', label: 'Coupon Expired' },
  { value: 'system_alert', label: 'System Alert' },
  { value: 'server_error', label: 'Server Error' },
  { value: 'admin_login', label: 'Admin Login' },
]

const TYPE_ICONS = {
  new_ride: 'local_taxi', ride_accepted: 'check_circle', ride_started: 'play_arrow',
  ride_completed: 'flag', ride_cancelled: 'cancel', driver_registered: 'person_add',
  driver_approved: 'verified', driver_rejected: 'person_off', driver_document_uploaded: 'badge',
  customer_complaint: 'support_agent', complaint_resolved: 'checklist',
  payment_received: 'payments', payment_failed: 'payment', payment_refunded: 'currency_rupee',
  subscription_purchased: 'card_membership', subscription_expired: 'card_membership',
  wallet_recharge: 'account_balance_wallet', coupon_created: 'local_offer', coupon_expired: 'sell',
  system_alert: 'warning', server_error: 'bug_report', admin_login: 'login',
}

const TYPE_COLORS = {
  new_ride: '#3B82F6', ride_accepted: '#22C55E', ride_started: '#F97316',
  ride_completed: '#22C55E', ride_cancelled: '#EF4444', driver_registered: '#3B82F6',
  driver_approved: '#22C55E', driver_rejected: '#EF4444', driver_document_uploaded: '#A855F7',
  customer_complaint: '#F97316', complaint_resolved: '#22C55E',
  payment_received: '#22C55E', payment_failed: '#EF4444', payment_refunded: '#F97316',
  subscription_purchased: '#A855F7', subscription_expired: '#F97316',
  wallet_recharge: '#3B82F6', coupon_created: '#14B8A6', coupon_expired: '#F97316',
  system_alert: '#F59E0B', server_error: '#DC2626', admin_login: '#6366F1',
}

const DATE_FILTERS = [
  { value: '', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: 'Last 7 Days' },
  { value: '30days', label: 'Last 30 Days' },
]

const PRIORITY_STYLES = {
  low: 'bg-gray-100 text-gray-600',
  normal: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
}

function getRelativeTime(ts) {
  if (!ts) return ''
  const diff = Date.now() - new Date(ts).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

function formatFullDate(d) {
  if (!d) return 'N/A'
  return new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function NotificationInbox() {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [readFilter, setReadFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState(new Set())

  const fetchNotifs = useCallback(async (p = 1) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ page: p, limit: 20 })
      if (search) params.append('search', search)
      if (typeFilter) params.append('type', typeFilter)
      if (readFilter) params.append('read', readFilter)
      if (dateFilter) params.append('dateFilter', dateFilter)
      const { data } = await api.get(`/admin/notifications?${params.toString()}`)
      if (data.success) {
        setNotifications(data.data)
        setPage(data.pagination.page)
        setTotalPages(data.pagination.totalPages)
        setTotal(data.pagination.total)
      }
    } catch {
      setError('Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }, [search, typeFilter, readFilter, dateFilter])

  useEffect(() => {
    fetchNotifs(1)
    setSelectedIds(new Set())
  }, [fetchNotifs])

  const handleMarkRead = async (id) => {
    try {
      await api.patch(`/admin/notifications/${id}/read`)
      setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, isRead: true } : n))
    } catch {}
  }

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/admin/notifications/read-all')
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
      setSelectedIds(new Set())
    } catch {}
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this notification?')) return
    try {
      await api.delete(`/admin/notifications/${id}`)
      setNotifications((prev) => prev.filter((n) => n.id !== id))
      setTotal((t) => t - 1)
    } catch {}
  }

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === notifications.length) setSelectedIds(new Set())
    else setSelectedIds(new Set(notifications.map((n) => n.id)))
  }

  const selectedCount = selectedIds.size

  return (
    <main className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-md text-headline-md font-bold">Notification History</h1>
          <p className="text-body-sm text-secondary mt-1">View all admin notifications ({total} total)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {total > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-outline-variant font-bold text-body-sm hover:bg-surface-container-low transition-all"
            >
              <Icon name="done_all" size={16} />
              Mark All Read
            </button>
          )}
          <button
            onClick={() => fetchNotifs(1)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-outline-variant font-bold text-body-sm hover:bg-surface-container-low transition-all"
            disabled={loading}
          >
            <Icon name="refresh" size={16} />
            Refresh
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
            <input
              type="text"
              placeholder="Search by title, message..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-outline-variant bg-surface font-bold text-sm dark:bg-gray-700"
            />
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2 rounded-lg border border-outline-variant bg-surface font-bold text-sm dark:bg-gray-700">
            {NOTIF_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <select value={readFilter} onChange={(e) => setReadFilter(e.target.value)}
            className="px-4 py-2 rounded-lg border border-outline-variant bg-surface font-bold text-sm dark:bg-gray-700">
            <option value="">All Status</option>
            <option value="false">Unread</option>
            <option value="true">Read</option>
          </select>
          <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}
            className="px-4 py-2 rounded-lg border border-outline-variant bg-surface font-bold text-sm dark:bg-gray-700">
            {DATE_FILTERS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="animate-pulse flex items-start gap-4">
                <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-12 text-center">
            <Icon name="error_outline" size={40} className="text-secondary mx-auto mb-3" />
            <p className="text-body-sm text-secondary mb-4">{error}</p>
            <button onClick={() => fetchNotifs(1)}
              className="px-5 py-2 rounded-xl bg-primary text-on-primary font-bold text-sm hover:opacity-90 transition-all">
              Retry
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-surface-container-low flex items-center justify-center">
              <Icon name="notifications_off" className="text-secondary" size={32} />
            </div>
            <p className="font-bold text-body-md text-secondary">No notifications yet</p>
            <p className="text-body-sm text-secondary mt-1">Notifications will appear here as events occur.</p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant">
              {notifications.map((n) => {
                const icon = TYPE_ICONS[n.type] || 'notifications'
                const color = TYPE_COLORS[n.type] || '#6B7280'
                return (
                  <div
                    key={n.id}
                    className={`flex items-start gap-3 px-5 py-4 transition-colors ${
                      !n.isRead ? 'bg-primary-container/10 dark:bg-primary/5' : 'hover:bg-surface-container-low'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(n.id)}
                      onChange={() => toggleSelect(n.id)}
                      className="mt-1 w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary shrink-0"
                    />
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: color }}
                    >
                      <Icon name={icon} size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          {!n.isRead && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                          <p className={`font-bold text-body-md truncate ${!n.isRead ? '' : 'text-secondary'}`}>
                            {n.title}
                          </p>
                        </div>
                        <span className="text-[10px] text-secondary whitespace-nowrap shrink-0">
                          {getRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-body-sm text-secondary mt-0.5">{n.message}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${PRIORITY_STYLES[n.priority] || 'bg-gray-100 text-gray-600'}`}>
                          {n.priority || 'normal'}
                        </span>
                        <span className="hidden sm:inline text-[10px] text-secondary">{formatFullDate(n.createdAt)}</span>
                        {n.targetUrl && (
                          <a href={n.targetUrl} className="text-[10px] text-primary font-bold hover:underline"
                            onClick={(e) => { e.stopPropagation(); window.open(n.targetUrl, '_blank') }}>
                            View →
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!n.isRead && (
                        <button onClick={() => handleMarkRead(n.id)}
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-primary-container dark:hover:bg-primary/20 transition-all"
                          title="Mark as read">
                          <Icon name="check_circle" size={16} />
                        </button>
                      )}
                      <button onClick={() => handleDelete(n.id)}
                        className="p-1.5 rounded-lg text-secondary hover:text-error hover:bg-error-container dark:hover:bg-red-900/30 transition-all"
                        title="Delete">
                        <Icon name="delete" size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            {totalPages > 1 && (
              <div className="p-4 border-t border-outline-variant flex items-center justify-between">
                <span className="text-sm text-secondary">Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => fetchNotifs(page - 1)}
                    disabled={page <= 1}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => fetchNotifs(page + 1)}
                    disabled={page >= totalPages}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  )
}
