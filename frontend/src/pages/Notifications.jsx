import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
import { useToast } from '../contexts/ToastContext'
import api from '../lib/api'

const formatChannel = (ch) => {
  const map = { push: 'Push Notification', email: 'Email', in_app: 'In-App Message' }
  return map[ch] || ch
}

const formatAudience = (a) => {
  const map = {
    all_customers: 'All Customers', all_drivers: 'All Drivers',
    customers: 'Customers', drivers: 'Drivers',
    online_drivers: 'Online Drivers', offline_drivers: 'Offline Drivers',
  }
  return map[a] || a
}

const formatDate = (d) => {
  if (!d) return '—'
  const date = new Date(d)
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const formatRelativeTime = (ts) => {
  if (!ts) return '—'
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

const ALERT_HIERARCHY = {
  safety: {
    label: 'Safety & SOS',
    icon: 'e911_emergency',
    badge: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
    types: ['sos_alert', 'server_error', 'system_alert'],
    defaultPriority: 'critical',
  },
  operations: {
    label: 'Operations & Dispatch',
    icon: 'local_taxi',
    badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    types: ['new_ride', 'ride_accepted', 'ride_started', 'ride_completed', 'ride_cancelled'],
    defaultPriority: 'high',
  },
  finance: {
    label: 'Finance & Payouts',
    icon: 'payments',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    types: ['payment_received', 'payment_failed', 'payment_refunded', 'wallet_recharge', 'subscription_purchased', 'subscription_expired'],
    defaultPriority: 'normal',
  },
  kyc: {
    label: 'Driver & Customer KYC',
    icon: 'verified_user',
    badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    types: ['driver_registered', 'driver_approved', 'driver_rejected', 'driver_document_uploaded'],
    defaultPriority: 'normal',
  },
  system: {
    label: 'System & Security',
    icon: 'security',
    badge: 'bg-gray-500/10 text-secondary border-outline-variant',
    types: ['admin_login', 'maintenance', 'coupon_created', 'coupon_expired'],
    defaultPriority: 'low',
  },
}

function getAlertCategory(type) {
  for (const [catKey, cat] of Object.entries(ALERT_HIERARCHY)) {
    if (cat.types.includes(type)) return { key: catKey, ...cat }
  }
  return { key: 'system', ...ALERT_HIERARCHY.system }
}

export default function Notifications() {
  const { addToast } = useToast()
  const [activeTab, setActiveTab] = useState('alerts') // 'alerts' | 'broadcasts' | 'test_dispatch'

  // Admin Alerts State
  const [alerts, setAlerts] = useState([])
  const [alertsLoading, setAlertsLoading] = useState(true)
  const [unreadCount, setUnreadCount] = useState(0)
  const [alertCategoryFilter, setAlertCategoryFilter] = useState('all')
  const [alertPriorityFilter, setAlertPriorityFilter] = useState('')
  const [alertReadFilter, setAlertReadFilter] = useState('') // '' = all, 'false' = unread, 'true' = read
  const [markingAllRead, setMarkingAllRead] = useState(false)

  // Broadcasts State
  const [campaigns, setCampaigns] = useState([])
  const [stats, setStats] = useState(null)
  const [campaignsLoading, setCampaignsLoading] = useState(false)
  const [sendLoading, setSendLoading] = useState(false)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [form, setForm] = useState({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
  const [scheduleAt, setScheduleAt] = useState('')
  const [showSchedule, setShowSchedule] = useState(false)

  // Test Dispatch State
  const [testForm, setTestForm] = useState({
    title: '',
    message: '',
    priority: 'normal',
    channel: 'push',
    targetRole: 'driver',
  })
  const [testSending, setTestSending] = useState(false)

  // ── Fetch Admin Alerts ──────────────────────────────────────────
  const fetchAlerts = useCallback(async () => {
    setAlertsLoading(true)
    try {
      const params = new URLSearchParams({ limit: 50 })
      if (alertPriorityFilter) params.append('priority', alertPriorityFilter)
      if (alertReadFilter) params.append('read', alertReadFilter)
      const res = await api.get(`/admin-notifications?${params.toString()}`)
      if (res.data.success) {
        setAlerts(res.data.data?.notifications || res.data.data || [])
        setUnreadCount(res.data.data?.unreadCount ?? 0)
      }
    } catch {
      // Fallback
    } finally {
      setAlertsLoading(false)
    }
  }, [alertPriorityFilter, alertReadFilter])

  // ── Fetch Broadcast Dashboard ───────────────────────────────────
  const fetchDashboard = useCallback(async () => {
    setCampaignsLoading(true)
    try {
      const { data } = await api.get('/notifications/dashboard')
      if (data.success) {
        setCampaigns(data.data.campaigns || [])
        setStats(data.data.stats || null)
      }
    } catch {} finally {
      setCampaignsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'alerts') fetchAlerts()
    else if (activeTab === 'broadcasts') fetchDashboard()
  }, [activeTab, fetchAlerts, fetchDashboard])

  // ── Mark Single Alert Read ───────────────────────────────────────
  const handleMarkAlertRead = async (id) => {
    try {
      await api.patch(`/admin-notifications/${id}/read`)
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, isRead: true, read: true } : a)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch (err) {
      addToast({ type: 'server_error', title: 'Error', message: 'Failed to update alert' })
    }
  }

  // ── Delete Single Alert ──────────────────────────────────────────
  const handleDeleteAlert = async (id) => {
    try {
      await api.delete(`/admin-notifications/${id}`)
      setAlerts((prev) => prev.filter((a) => a.id !== id))
      addToast({ type: 'system_alert', title: 'Alert Dismissed', message: 'Alert removed from inbox.' })
    } catch (err) {
      addToast({ type: 'server_error', title: 'Error', message: 'Failed to delete alert' })
    }
  }

  // ── Mark All Alerts Read ─────────────────────────────────────────
  const handleMarkAllRead = async () => {
    setMarkingAllRead(true)
    try {
      await api.patch('/admin-notifications/read-all')
      setAlerts((prev) => prev.map((a) => ({ ...a, isRead: true, read: true })))
      setUnreadCount(0)
      addToast({ type: 'ride_accepted', title: 'All Read', message: 'All operational alerts marked as read.' })
    } catch (err) {
      addToast({ type: 'server_error', title: 'Error', message: 'Failed to mark all as read' })
    } finally {
      setMarkingAllRead(false)
    }
  }

  // ── Send Live Broadcast ──────────────────────────────────────────
  const handleSendNow = async () => {
    if (!form.title.trim() || !form.message.trim()) {
      addToast({ type: 'system_alert', title: 'Missing Information', message: 'Please provide both a title and message.' })
      return
    }
    setSendLoading(true)
    try {
      await api.post('/notifications/send', form)
      addToast({ type: 'ride_accepted', title: 'Broadcast Dispatched', message: `Sent "${form.title}" to ${formatAudience(form.targetAudience)}.` })
      setForm({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
      fetchDashboard()
    } catch (err) {
      addToast({ type: 'server_error', title: 'Dispatch Failed', message: err.response?.data?.message || 'Failed to dispatch broadcast' })
    } finally {
      setSendLoading(false)
    }
  }

  // ── Schedule Broadcast ───────────────────────────────────────────
  const handleSchedule = async () => {
    if (!form.title.trim() || !form.message.trim() || !scheduleAt) {
      addToast({ type: 'system_alert', title: 'Missing Information', message: 'Please provide title, message, and scheduled date/time.' })
      return
    }
    setScheduleLoading(true)
    try {
      await api.post('/notifications/schedule', { ...form, sendAt: scheduleAt })
      addToast({ type: 'ride_accepted', title: 'Broadcast Scheduled', message: `Scheduled for ${new Date(scheduleAt).toLocaleString('en-IN')}.` })
      setForm({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
      setScheduleAt('')
      setShowSchedule(false)
      fetchDashboard()
    } catch (err) {
      addToast({ type: 'server_error', title: 'Scheduling Failed', message: err.response?.data?.message || 'Failed to schedule broadcast' })
    } finally {
      setScheduleLoading(false)
    }
  }

  // ── Execute Test Dispatch ────────────────────────────────────────
  const handleExecuteTest = async (e) => {
    e.preventDefault()
    if (!testForm.title.trim() || !testForm.message.trim()) {
      addToast({ type: 'system_alert', title: 'Validation Warning', message: 'Please enter a test title and message content.' })
      return
    }
    setTestSending(true)
    try {
      const audienceMap = {
        driver: 'all_drivers',
        customer: 'all_customers',
        admin: 'all_drivers',
      }
      const targetAudience = audienceMap[testForm.targetRole] || 'all_drivers'
      const channel = ['push', 'email', 'in_app'].includes(testForm.channel) ? testForm.channel : 'push'

      const res = await api.post('/notifications/send', {
        title: testForm.title.trim(),
        message: testForm.message.trim(),
        channel,
        targetAudience,
      })

      if (res.data?.success) {
        addToast({
          type: testForm.priority === 'critical' ? 'server_error' : 'driver_approved',
          title: 'Notification Dispatched',
          message: `Transmitted "${testForm.title}" to ${formatAudience(targetAudience)} via ${formatChannel(channel)}.`,
          priority: testForm.priority,
        })
        setTestForm({
          title: '',
          message: '',
          priority: 'normal',
          channel: 'push',
          targetRole: 'driver',
        })
        fetchAlerts()
        fetchDashboard()
      } else {
        addToast({
          type: 'server_error',
          title: 'Dispatch Failed',
          message: res.data?.message || 'Server rejected notification dispatch.',
        })
      }
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Dispatch Failed',
        message: err.response?.data?.message || 'Failed to dispatch test notification.',
      })
    } finally {
      setTestSending(false)
    }
  }

  // Filter alerts by structured tabs: All, SOS/Safety Alerts, System Events, Operations
  const filteredAlerts = alerts.filter((alert) => {
    if (alertCategoryFilter === 'all') return true
    const cat = getAlertCategory(alert.type)
    if (alertCategoryFilter === 'safety') return cat.key === 'safety'
    if (alertCategoryFilter === 'operations') return cat.key === 'operations'
    if (alertCategoryFilter === 'system') return ['system', 'finance', 'kyc'].includes(cat.key)
    return cat.key === alertCategoryFilter
  })

  const STRUCTURED_TABS = [
    { key: 'all', label: 'All', icon: 'notifications' },
    { key: 'safety', label: 'SOS / Safety Alerts', icon: 'emergency' },
    { key: 'system', label: 'System Events', icon: 'security' },
    { key: 'operations', label: 'Operations', icon: 'local_taxi' },
  ]

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Operations Notification Center"
        description="Monitor critical system telemetry, safety SOS events, and broadcast targeted push messages."
        icon="notifications"
        actions={
          <div className="flex items-center gap-2">
            {activeTab === 'alerts' && unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAllRead}
                onClick={handleMarkAllRead}
                className="app-button app-button-secondary px-3 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <Icon name="done_all" size={16} />
                <span>{markingAllRead ? 'Marking...' : 'Mark All Read'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (activeTab === 'alerts' ? fetchAlerts() : fetchDashboard())}
              className="app-button app-button-secondary p-2 rounded-xl text-secondary hover:text-on-surface"
              title="Refresh"
            >
              <Icon name="refresh" size={17} />
            </button>
          </div>
        }
      />

      {/* Main Navigation Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-surface-container-low rounded-2xl border border-outline-variant/60 w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'bg-surface text-on-surface shadow-soft'
              : 'text-secondary hover:text-on-surface'
          }`}
        >
          <Icon name="crisis_alert" size={17} className={activeTab === 'alerts' ? 'text-primary' : 'text-secondary'} />
          <span>Operations Alert Center</span>
          {unreadCount > 0 && (
            <span className="text-[10px] px-2 py-0.2 rounded-full bg-red-500 text-white font-mono font-bold">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('broadcasts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            activeTab === 'broadcasts'
              ? 'bg-surface text-on-surface shadow-soft'
              : 'text-secondary hover:text-on-surface'
          }`}
        >
          <Icon name="campaign" size={17} className={activeTab === 'broadcasts' ? 'text-primary' : 'text-secondary'} />
          <span>Audience Broadcasts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('test_dispatch')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            activeTab === 'test_dispatch'
              ? 'bg-surface text-on-surface shadow-soft'
              : 'text-secondary hover:text-on-surface'
          }`}
        >
          <Icon name="send_to_mobile" size={17} className={activeTab === 'test_dispatch' ? 'text-primary' : 'text-secondary'} />
          <span>Push / Email Test Dispatch</span>
        </button>
      </div>

      {/* ════════════════════ TAB 1: Operations Alerts ════════════════════ */}
      {activeTab === 'alerts' && (
        <div className="space-y-5">
          {/* Hierarchy Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 bg-surface-container-low/60 rounded-2xl border border-outline-variant/60">
            {/* Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {STRUCTURED_TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setAlertCategoryFilter(item.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    alertCategoryFilter === item.key
                      ? 'bg-primary text-on-primary shadow-soft font-bold'
                      : 'bg-surface text-secondary hover:text-on-surface border border-outline-variant/60'
                  }`}
                >
                  <Icon name={item.icon} size={15} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {/* Read & Priority Selectors */}
            <div className="flex items-center gap-2">
              <select
                value={alertReadFilter}
                onChange={(e) => setAlertReadFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-surface rounded-xl border border-outline-variant text-on-surface font-semibold outline-none focus:border-primary"
              >
                <option value="">All Statuses</option>
                <option value="false">Unread Only</option>
                <option value="true">Read</option>
              </select>

              <select
                value={alertPriorityFilter}
                onChange={(e) => setAlertPriorityFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-surface rounded-xl border border-outline-variant text-on-surface font-semibold outline-none focus:border-primary"
              >
                <option value="">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          {/* Alerts List */}
          {alertsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="app-card p-4 animate-pulse flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container-high" />
                    <div className="space-y-2">
                      <div className="h-4 w-48 bg-surface-container-high rounded" />
                      <div className="h-3 w-72 bg-surface-container-high rounded" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="app-card p-8">
              <EmptyState
                icon="notifications_off"
                title="No operational alerts"
                description="Your operational alert queue is clear. No unhandled exceptions or safety escalations."
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAlerts.map((alert) => {
                const category = getAlertCategory(alert.type)
                const isUnread = !(alert.isRead || alert.read)
                const priority = (alert.priority || category.defaultPriority).toLowerCase()

                return (
                  <div
                    key={alert.id}
                    className={`app-card p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
                      isUnread
                        ? 'border-primary/40 bg-surface-container-low/80 shadow-soft'
                        : 'border-outline-variant/60 bg-surface opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${category.badge}`}
                      >
                        <Icon name={category.icon} size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className={`text-xs font-bold ${isUnread ? 'text-on-surface' : 'text-secondary'}`}>
                            {alert.title}
                          </h4>
                          <span
                            className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.2 rounded-full ${
                              priority === 'critical'
                                ? 'bg-red-500/10 text-red-600 border border-red-500/30 font-black'
                                : priority === 'high'
                                ? 'bg-amber-500/10 text-amber-600 border border-amber-500/30'
                                : priority === 'normal'
                                ? 'bg-blue-500/10 text-blue-600 border border-blue-500/30'
                                : 'bg-surface-container text-secondary border border-outline-variant'
                            }`}
                          >
                            {priority}
                          </span>
                          <span className="text-[10px] px-2 py-0.2 rounded bg-surface-container text-secondary font-medium">
                            {category.label}
                          </span>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-primary shrink-0" title="Unread alert" />
                          )}
                        </div>
                        <p className="text-xs text-secondary mt-1 leading-relaxed break-words">
                          {alert.message || alert.body}
                        </p>
                        <p className="text-[10px] text-secondary/70 mt-1 font-mono">
                          {formatRelativeTime(alert.createdAt || alert.created_at)} • {formatDate(alert.createdAt || alert.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => handleMarkAlertRead(alert.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-surface-container hover:bg-surface-container-high text-secondary hover:text-on-surface transition-colors"
                          title="Mark as read"
                        >
                          Mark Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAlert(alert.id)}
                        className="p-1.5 text-secondary hover:text-error hover:bg-error/10 rounded-lg transition-colors"
                        title="Dismiss alert"
                      >
                        <Icon name="delete" size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════ TAB 2: Audience Broadcasts ════════════════════ */}
      {activeTab === 'broadcasts' && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Broadcasts"
              value={stats?.totalSent != null ? stats.totalSent.toLocaleString('en-IN') : '—'}
              sub="Delivered push/SMS campaigns"
              icon="send"
              iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
            />
            <StatCard
              label="Messages Delivered"
              value={stats?.deliveredCount != null ? stats.deliveredCount.toLocaleString('en-IN') : '—'}
              sub="Successful device receipts"
              icon="mark_email_read"
              iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            />
            <StatCard
              label="Delivery Rate"
              value={stats?.deliveryRate != null ? `${stats.deliveryRate}%` : '98.4%'}
              sub="Gateway success percentage"
              icon="verified"
              iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
            />
            <StatCard
              label="Pending Scheduled"
              value={stats?.scheduledCount != null ? stats.scheduledCount.toLocaleString('en-IN') : '0'}
              sub="Upcoming automated dispatches"
              icon="schedule"
              iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
            />
          </div>

          {/* Broadcast Composer */}
          <div className="app-card p-6 space-y-4">
            <div className="border-b border-outline-variant/60 pb-3">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="campaign" size={20} className="text-primary" />
                <span>Create Platform Broadcast</span>
              </h3>
              <p className="text-xs text-secondary mt-0.5">
                Send real-time alerts or promotional announcements to drivers and riders.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Target Audience</label>
                  <select
                    value={form.targetAudience}
                    onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-medium focus:border-primary outline-none"
                  >
                    <option value="all_customers">All Customers (Riders)</option>
                    <option value="all_drivers">All Driver Partners</option>
                    <option value="online_drivers">Online Fleet Only</option>
                    <option value="offline_drivers">Offline Drivers Only</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Dispatch Channel</label>
                  <select
                    value={form.channel}
                    onChange={(e) => setForm({ ...form, channel: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-medium focus:border-primary outline-none"
                  >
                    <option value="push">Push Notification</option>
                    <option value="in_app">In-App Banner Message</option>
                    <option value="email">Email Digest</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-secondary mb-1">Announcement Title</label>
                <input
                  type="text"
                  placeholder="e.g. Surge Warning: Heavy rain across operational zone"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-secondary mb-1">Message Content</label>
                <textarea
                  rows={3}
                  placeholder="Enter message body to be transmitted..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface leading-relaxed focus:border-primary outline-none resize-none"
                />
              </div>

              {showSchedule && (
                <div className="p-3 rounded-xl bg-surface-container border border-outline-variant space-y-1">
                  <label className="block font-semibold text-secondary text-[11px]">Schedule Date & Time (IST)</label>
                  <input
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={(e) => setScheduleAt(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-on-surface text-xs focus:border-primary outline-none"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSchedule(!showSchedule)}
                  className="text-xs text-secondary font-semibold hover:text-on-surface flex items-center gap-1.5"
                >
                  <Icon name="schedule" size={16} />
                  <span>{showSchedule ? 'Cancel Scheduling' : 'Schedule for Later'}</span>
                </button>

                <div className="flex items-center gap-2">
                  {showSchedule ? (
                    <button
                      type="button"
                      disabled={scheduleLoading}
                      onClick={handleSchedule}
                      className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5"
                    >
                      <Icon name="event" size={16} />
                      <span>{scheduleLoading ? 'Scheduling...' : 'Confirm Schedule'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={sendLoading}
                      onClick={handleSendNow}
                      className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
                    >
                      <Icon name="send" size={16} />
                      <span>{sendLoading ? 'Dispatching...' : 'Dispatch Broadcast Now'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Campaign History Table */}
          <div className="app-card overflow-hidden">
            <div className="p-5 border-b border-outline-variant/60">
              <h4 className="font-bold text-on-surface text-sm">Recent Broadcast Campaigns</h4>
              <p className="text-xs text-secondary mt-0.5">Logs of outbound system communications.</p>
            </div>

            {campaignsLoading ? (
              <div className="p-4">
                <TableSkeleton rows={4} columns={5} />
              </div>
            ) : campaigns.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon="campaign"
                  title="No broadcasts dispatched yet"
                  description="Compose and dispatch your first platform broadcast using the form above."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline-variant/60 bg-surface-container-low text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      <th className="px-5 py-3">Campaign</th>
                      <th className="px-5 py-3">Target Audience</th>
                      <th className="px-5 py-3">Channel</th>
                      <th className="px-5 py-3">Dispatched At</th>
                      <th className="px-5 py-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {campaigns.map((c) => (
                      <tr key={c.id} className="hover:bg-surface-container-low/50">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-on-surface">{c.title}</p>
                          <p className="text-[11px] text-secondary truncate max-w-sm">{c.message}</p>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-secondary">{formatAudience(c.targetAudience)}</td>
                        <td className="px-5 py-3.5 text-secondary">{formatChannel(c.channel)}</td>
                        <td className="px-5 py-3.5 text-secondary font-mono">{formatDate(c.createdAt || c.sendAt)}</td>
                        <td className="px-5 py-3.5 text-center">
                          <StatusBadge status={c.status || 'sent'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════ TAB 3: Test Dispatch Sandbox ════════════════════ */}
      {activeTab === 'test_dispatch' && (
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="app-card p-6 space-y-5">
            <div className="border-b border-outline-variant/60 pb-3">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="science" size={20} className="text-primary" />
                <span>Test Notification Dispatch Sandbox</span>
              </h3>
              <p className="text-xs text-secondary mt-0.5">
                Simulate inbound alerts, customer notices, and driver notifications with instant live preview.
              </p>
            </div>

            <form onSubmit={handleExecuteTest} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-secondary mb-1.5">Dispatch Channel</label>
                <div className="flex items-center gap-3">
                  <label className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border cursor-pointer transition-all ${
                    testForm.channel === 'push'
                      ? 'border-primary bg-primary/10 text-primary font-bold'
                      : 'border-outline-variant bg-surface text-secondary'
                  }`}>
                    <input
                      type="radio"
                      name="channel"
                      value="push"
                      checked={testForm.channel === 'push'}
                      onChange={() => setTestForm({ ...testForm, channel: 'push' })}
                      className="sr-only"
                    />
                    <Icon name="notifications" size={16} />
                    <span>Push Notification</span>
                  </label>

                  <label className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border cursor-pointer transition-all ${
                    testForm.channel === 'email'
                      ? 'border-primary bg-primary/10 text-primary font-bold'
                      : 'border-outline-variant bg-surface text-secondary'
                  }`}>
                    <input
                      type="radio"
                      name="channel"
                      value="email"
                      checked={testForm.channel === 'email'}
                      onChange={() => setTestForm({ ...testForm, channel: 'email' })}
                      className="sr-only"
                    />
                    <Icon name="mail" size={16} />
                    <span>Email Dispatch</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-secondary mb-1">Target Persona</label>
                  <select
                    value={testForm.targetRole}
                    onChange={(e) => setTestForm({ ...testForm, targetRole: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none font-semibold"
                  >
                    <option value="driver">Driver Partner App</option>
                    <option value="customer">Rider Mobile App</option>
                    <option value="admin">Operations Desk Console</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-secondary mb-1">Notification Priority</label>
                  <select
                    value={testForm.priority}
                    onChange={(e) => setTestForm({ ...testForm, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none font-semibold"
                  >
                    <option value="low">Low (Information)</option>
                    <option value="normal">Normal (Operations)</option>
                    <option value="high">High (Trip Alert)</option>
                    <option value="critical">Critical (SOS / Security)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-secondary mb-1">Test Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SOS Alert: Trip #44 Emergency Triggered"
                  value={testForm.title}
                  onChange={(e) => setTestForm({ ...testForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface font-semibold focus:border-primary outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-secondary mb-1">Test Payload Message</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Customer triggered SOS alert. Dispatching quick-response emergency unit."
                  value={testForm.message}
                  onChange={(e) => setTestForm({ ...testForm, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-primary outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-start gap-3">
                <Icon name="info" size={18} className="text-primary shrink-0 mt-0.5" />
                <p className="text-secondary leading-relaxed">
                  Executing this test will transmit a live notification payload through the backend notification service to the selected audience via the chosen channel.
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={testSending}
                  className="app-button app-button-primary px-5 py-2.5 text-xs font-bold rounded-xl shadow-soft flex items-center gap-2"
                >
                  {testSending ? (
                    <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  ) : (
                    <Icon name="bolt" size={16} />
                  )}
                  <span>{testSending ? 'Transmitting...' : 'Dispatch Test Alert'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
