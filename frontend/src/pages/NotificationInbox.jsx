import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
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
  new_ride: 'bg-blue-500 text-white',
  ride_accepted: 'bg-emerald-500 text-white',
  ride_started: 'bg-amber-500 text-white',
  ride_completed: 'bg-emerald-600 text-white',
  ride_cancelled: 'bg-error text-white',
  driver_registered: 'bg-indigo-500 text-white',
  driver_approved: 'bg-emerald-500 text-white',
  driver_rejected: 'bg-error text-white',
  driver_document_uploaded: 'bg-purple-500 text-white',
  customer_complaint: 'bg-amber-600 text-white',
  complaint_resolved: 'bg-emerald-600 text-white',
  payment_received: 'bg-emerald-600 text-white',
  payment_failed: 'bg-error text-white',
  payment_refunded: 'bg-amber-500 text-white',
  subscription_purchased: 'bg-purple-600 text-white',
  subscription_expired: 'bg-amber-600 text-white',
  wallet_recharge: 'bg-blue-600 text-white',
  coupon_created: 'bg-teal-600 text-white',
  coupon_expired: 'bg-amber-600 text-white',
  system_alert: 'bg-amber-500 text-white',
  server_error: 'bg-error text-white',
  admin_login: 'bg-indigo-600 text-white',
}

const DATE_FILTERS = [
  { value: '', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: 'Last 7 Days' },
  { value: '30days', label: 'Last 30 Days' },
]

const PRIORITY_STYLES = {
  low: 'bg-surface-container text-secondary',
  normal: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400',
  high: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
  critical: 'bg-error/10 text-error',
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
        setNotifications(data.data || [])
        setPage(data.pagination?.page || 1)
        setTotalPages(data.pagination?.totalPages || 1)
        setTotal(data.pagination?.total || 0)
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
      setTotal((t) => Math.max(0, t - 1))
    } catch {}
  }

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-5xl mx-auto space-y-6">
      <PageHeader
        eyebrow="Activity Center"
        title="Notification Inbox"
        subtitle={`System-wide operational events and administration audit stream (${total} events recorded).`}
        icon="inbox"
        actions={
          <div className="flex items-center gap-2">
            {total > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="app-btn-secondary flex items-center gap-2"
              >
                <Icon name="done_all" className="text-[18px]" />
                <span>Mark All Read</span>
              </button>
            )}
            <button
              onClick={() => fetchNotifs(1)}
              disabled={loading}
              className="app-btn-secondary flex items-center gap-2"
            >
              <Icon name="refresh" className={`text-[18px] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* Filter Toolbar */}
      <div className="app-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[18px]" />
            <input
              type="text"
              placeholder="Search notifications by title or text..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="app-input w-full pl-9"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="app-select"
          >
            {NOTIF_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            value={readFilter}
            onChange={(e) => setReadFilter(e.target.value)}
            className="app-select"
          >
            <option value="">All Statuses</option>
            <option value="false">Unread Only</option>
            <option value="true">Read Only</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="app-select"
          >
            {DATE_FILTERS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Notification Stream */}
      <div className="app-card overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={6} cols={3} />
          </div>
        ) : error ? (
          <div className="p-12 text-center">
            <Icon name="error_outline" className="text-error mx-auto mb-3 text-[40px]" />
            <p className="text-body-sm text-secondary mb-4">{error}</p>
            <button
              onClick={() => fetchNotifs(1)}
              className="app-btn-primary px-5 py-2 text-body-sm"
            >
              Retry
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-16">
            <EmptyState
              icon="notifications_off"
              title="Inbox is clear"
              description="No operational notifications match your current filter settings."
            />
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant/60">
              {notifications.map((n) => {
                const icon = TYPE_ICONS[n.type] || 'notifications'
                const colorClass = TYPE_COLORS[n.type] || 'bg-secondary text-white'
                const isUnread = !n.isRead

                return (
                  <div
                    key={n.id}
                    className={`flex items-start gap-4 px-5 py-4 transition-colors ${
                      isUnread
                        ? 'bg-primary/5 dark:bg-primary/10 border-l-4 border-primary'
                        : 'hover:bg-surface-container-low/40 border-l-4 border-transparent'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(n.id)}
                      onChange={() => toggleSelect(n.id)}
                      className="mt-1.5 w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20 shrink-0 cursor-pointer"
                    />

                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${colorClass}`}>
                      <Icon name={icon} className="text-[20px]" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          {isUnread && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                          <p className={`text-body-sm font-semibold truncate ${isUnread ? 'text-on-surface' : 'text-secondary'}`}>
                            {n.title}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono-data text-secondary whitespace-nowrap shrink-0">
                          {getRelativeTime(n.createdAt)}
                        </span>
                      </div>

                      <p className="text-body-xs text-secondary mt-1 leading-relaxed">{n.message}</p>

                      <div className="flex flex-wrap items-center gap-2 mt-2.5">
                        <span className={`app-badge text-[10px] ${PRIORITY_STYLES[n.priority] || 'bg-surface-container text-secondary'}`}>
                          {n.priority ? n.priority.toUpperCase() : 'NORMAL'}
                        </span>
                        <span className="text-[11px] font-mono-data text-secondary">
                          {formatFullDate(n.createdAt)}
                        </span>
                        {n.targetUrl && (
                          <a
                            href={n.targetUrl}
                            className="text-[11px] text-primary font-semibold hover:underline inline-flex items-center gap-1"
                            onClick={(e) => {
                              e.stopPropagation()
                              window.open(n.targetUrl, '_blank')
                            }}
                          >
                            <span>Open Details</span>
                            <Icon name="arrow_forward" className="text-[12px]" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isUnread && (
                        <button
                          onClick={() => handleMarkRead(n.id)}
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                          title="Mark as read"
                        >
                          <Icon name="check_circle" className="text-[18px]" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(n.id)}
                        className="p-1.5 rounded-lg text-secondary hover:text-error hover:bg-error/10 transition-colors"
                        title="Delete notification"
                      >
                        <Icon name="delete" className="text-[18px]" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            {totalPages > 1 && (
              <div className="p-4 border-t border-outline-variant/60 flex items-center justify-between bg-surface-container-low/20">
                <span className="text-body-xs text-secondary font-medium">
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => fetchNotifs(page - 1)}
                    disabled={page <= 1}
                    className="app-btn-secondary py-1.5 px-3 text-body-xs disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => fetchNotifs(page + 1)}
                    disabled={page >= totalPages}
                    className="app-btn-secondary py-1.5 px-3 text-body-xs disabled:opacity-50"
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
