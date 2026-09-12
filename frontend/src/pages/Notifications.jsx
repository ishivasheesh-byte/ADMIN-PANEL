import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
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

const formatNumber = (n) => (n == null ? '0' : n.toLocaleString('en-IN'))

export default function Notifications() {
  const [activeTab, setActiveTab] = useState('broadcasts')
  const [campaigns, setCampaigns] = useState([])
  const [stats, setStats] = useState(null)
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [logsLoading, setLogsLoading] = useState(false)
  const [sendLoading, setSendLoading] = useState(false)
  const [scheduleLoading, setScheduleLoading] = useState(false)

  const [form, setForm] = useState({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
  const [scheduleAt, setScheduleAt] = useState('')
  const [showSchedule, setShowSchedule] = useState(false)

  const [filters, setFilters] = useState({ status: '', targetAudience: '', channel: '' })

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/notifications/dashboard')
      if (data.success) {
        setCampaigns(data.data.campaigns || [])
        setStats(data.data.stats || null)
      }
    } catch {} finally {
      setLoading(false)
    }
  }, [])

  const fetchCampaigns = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: 1, limit: 30 })
      if (filters.status) params.append('status', filters.status)
      if (filters.targetAudience) params.append('targetAudience', filters.targetAudience)
      if (filters.channel) params.append('channel', filters.channel)
      const { data } = await api.get(`/notifications?${params.toString()}`)
      if (data.success) setCampaigns(data.data || [])
    } catch {} finally {
      setLoading(false)
    }
  }, [filters])

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const { data } = await api.get('/notifications/logs')
      if (data.success) setLogs(data.data || [])
    } catch {} finally {
      setLogsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'broadcasts' || activeTab === 'targeted') fetchCampaigns()
    else if (activeTab === 'system') fetchLogs()
  }, [activeTab, fetchCampaigns, fetchLogs])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  const filteredCampaigns = activeTab === 'targeted'
    ? campaigns.filter((c) => c.targetAudience !== 'all_customers' && c.targetAudience !== 'all_drivers')
    : campaigns

  const handleSendNow = async () => {
    if (!form.title.trim() || !form.message.trim()) return
    setSendLoading(true)
    try {
      await api.post('/notifications/send', form)
      setForm({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
      fetchDashboard()
      if (activeTab !== 'broadcasts') setActiveTab('broadcasts')
    } catch {} finally {
      setSendLoading(false)
    }
  }

  const handleSchedule = async () => {
    if (!form.title.trim() || !form.message.trim() || !scheduleAt) return
    setScheduleLoading(true)
    try {
      await api.post('/notifications/schedule', { ...form, sendAt: scheduleAt })
      setForm({ title: '', message: '', targetAudience: 'all_customers', channel: 'push' })
      setScheduleAt('')
      setShowSchedule(false)
      fetchDashboard()
    } catch {} finally {
      setScheduleLoading(false)
    }
  }

  const handleFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const clearFilters = () => {
    setFilters({ status: '', targetAudience: '', channel: '' })
  }

  const avgOpenRate = stats ? `${stats.openRate}%` : '—'
  const deliveryRateVal = stats ? `${stats.deliveryRate}%` : '—'
  const peakEngagement = stats ? stats.peakEngagement : '—'

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      <PageHeader
        eyebrow="Communication Console"
        title="Broadcasts & Notifications"
        subtitle="Deploy announcements, push messages, targeted rider/driver updates, and inspect delivery telemetry."
        icon="notifications"
        badge={
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-full text-[11px] font-semibold">
            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
            <span>Telemetry Active</span>
          </div>
        }
      />

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Average Open Rate"
          value={avgOpenRate}
          icon="mark_email_read"
          subtext="Rider & driver recipient engagement"
          info="Proportion of delivered push notifications and inbox messages opened by users across active campaigns."
        />
        <StatCard
          title="Delivery Rate"
          value={deliveryRateVal}
          icon="send"
          subtext="Successful gateway delivery"
          info="Percentage of sent notification payloads confirmed as successfully delivered by FCM and push gateways."
        />
        <StatCard
          title="Peak Engagement Window"
          value={peakEngagement}
          icon="schedule"
          subtext="Recommended broadcast dispatch time"
          info="Calculated historical window when app riders and active drivers exhibit the fastest click and open responses."
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-surface-container-low/60 rounded-xl border border-outline-variant/60 w-fit max-w-full overflow-x-auto">
        {[
          { key: 'broadcasts', label: 'Broadcasts', icon: 'campaign' },
          { key: 'targeted', label: 'Targeted Alerts', icon: 'filter_alt' },
          { key: 'system', label: 'System Logs', icon: 'receipt_long' },
        ].map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-body-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-surface text-on-surface shadow-xs font-semibold'
                  : 'text-secondary hover:text-on-surface hover:bg-surface-container/50'
              }`}
            >
              <Icon name={tab.icon} className={`text-[18px] ${isActive ? 'text-primary' : 'text-secondary'}`} />
              {tab.label}
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Broadcast Form */}
        <div className="lg:col-span-5 app-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-outline-variant/60">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Icon name="campaign" className="text-[20px]" />
              </div>
              <div>
                <h3 className="font-semibold text-on-surface text-body-md">Create New Broadcast</h3>
                <p className="text-[12px] text-secondary">Compose instant or scheduled notifications</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Broadcast Title
                </label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="app-input w-full"
                  placeholder="e.g. Surge Bonus Available Tonight!"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-label-sm text-secondary uppercase tracking-wider font-semibold">
                    Message Content
                  </label>
                  <span className="text-[11px] font-mono-data text-secondary">{form.message.length}/240</span>
                </div>
                <textarea
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="app-input w-full h-24 resize-none leading-relaxed text-body-sm"
                  placeholder="Write clear, concise notification copy for your audience..."
                  maxLength={240}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Target Audience
                  </label>
                  <select
                    value={form.targetAudience}
                    onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                    className="app-select w-full"
                  >
                    <option value="all_customers">All Customers</option>
                    <option value="all_drivers">All Drivers</option>
                    <option value="customers">Customers</option>
                    <option value="drivers">Drivers</option>
                    <option value="online_drivers">Online Drivers</option>
                    <option value="offline_drivers">Offline Drivers</option>
                  </select>
                </div>

                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Delivery Channel
                  </label>
                  <select
                    value={form.channel}
                    onChange={(e) => setForm({ ...form, channel: e.target.value })}
                    className="app-select w-full"
                  >
                    <option value="push">Push Notification</option>
                    <option value="email">Email Campaign</option>
                  </select>
                </div>
              </div>

              {peakEngagement !== '—' && (
                <div className="bg-primary/5 border border-primary/15 rounded-xl p-3 flex items-center gap-2.5 text-body-xs text-on-surface">
                  <Icon name="auto_awesome" className="text-primary text-[18px] shrink-0" />
                  <span>
                    Highest expected CTR when dispatched around <strong>{peakEngagement}</strong>.
                  </span>
                </div>
              )}

              {showSchedule && (
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Schedule Dispatch Time
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={(e) => setScheduleAt(e.target.value)}
                    className="app-input w-full text-body-sm"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="pt-6 flex gap-3">
            <button
              onClick={handleSendNow}
              disabled={sendLoading || !form.title.trim() || !form.message.trim()}
              className="app-btn-primary flex-1 flex items-center justify-center gap-2 py-2.5"
            >
              {sendLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Icon name="send" className="text-[18px]" />
                  <span>Send Now</span>
                </>
              )}
            </button>
            <button
              onClick={() => {
                if (showSchedule) handleSchedule()
                else setShowSchedule(true)
              }}
              disabled={scheduleLoading || !form.title.trim() || !form.message.trim() || (showSchedule && !scheduleAt)}
              className="app-btn-secondary flex-1 flex items-center justify-center gap-2 py-2.5"
            >
              {scheduleLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span>Scheduling...</span>
                </>
              ) : (
                <>
                  <Icon name="schedule" className="text-[18px]" />
                  <span>{showSchedule ? 'Confirm Schedule' : 'Schedule'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Past Notifications / Logs */}
        <div className="lg:col-span-7 app-card overflow-hidden flex flex-col">
          {/* Header & Filter Bar */}
          <div className="p-4 sm:p-5 border-b border-outline-variant/60 bg-surface-container-low/30 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-on-surface text-body-md">
                {activeTab === 'system' ? 'System Notification Logs' : 'Campaign History'}
              </h3>
              <p className="text-[12px] text-secondary">
                {activeTab === 'system'
                  ? 'Audit records of transactional alerts and events'
                  : 'Delivered and scheduled communication dispatches'}
              </p>
            </div>

            {activeTab !== 'system' && (
              <div className="flex items-center gap-2">
                <select
                  value={filters.status}
                  onChange={(e) => handleFilter('status', e.target.value)}
                  className="app-select text-xs py-1.5"
                >
                  <option value="">All Statuses</option>
                  <option value="sent">Sent</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="draft">Draft</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  value={filters.targetAudience}
                  onChange={(e) => handleFilter('targetAudience', e.target.value)}
                  className="app-select text-xs py-1.5"
                >
                  <option value="">All Audiences</option>
                  <option value="all_customers">All Customers</option>
                  <option value="all_drivers">All Drivers</option>
                  <option value="online_drivers">Online Drivers</option>
                  <option value="offline_drivers">Offline Drivers</option>
                </select>

                {(filters.status || filters.targetAudience) && (
                  <button
                    onClick={clearFilters}
                    className="p-1.5 text-secondary hover:text-on-surface rounded-lg hover:bg-surface-container transition-colors"
                    title="Clear filters"
                  >
                    <Icon name="close" className="text-[18px]" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-x-auto">
            {loading || logsLoading ? (
              <div className="p-6">
                <TableSkeleton rows={5} cols={4} />
              </div>
            ) : activeTab === 'system' ? (
              logs.length === 0 ? (
                <div className="py-16">
                  <EmptyState
                    icon="receipt_long"
                    title="No system logs found"
                    description="No system transactional notification records have been generated yet."
                  />
                </div>
              ) : (
                <table className="app-table">
                  <thead>
                    <tr>
                      <th>Event Type</th>
                      <th>Channel</th>
                      <th>Recipient</th>
                      <th>Status</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="font-semibold text-on-surface text-body-xs">{log.type}</td>
                        <td className="text-body-xs text-secondary">{formatChannel(log.channel)}</td>
                        <td className="text-body-xs text-secondary">
                          <span className="font-medium text-on-surface">{log.recipientType}</span>
                          {log.recipientContact && <span className="text-[11px] block text-secondary">{log.recipientContact}</span>}
                        </td>
                        <td>
                          <StatusBadge status={log.status} />
                        </td>
                        <td className="text-body-xs font-mono-data text-secondary whitespace-nowrap">
                          {formatDate(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : filteredCampaigns.length === 0 ? (
              <div className="py-16">
                <EmptyState
                  icon="campaign"
                  title="No campaigns found"
                  description="Create a new broadcast campaign using the form on the left."
                />
              </div>
            ) : (
              <table className="app-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Audience</th>
                    <th>Reach</th>
                    <th>Open Rate</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCampaigns.map((n) => {
                    const openRate = n.totalDelivered > 0 ? Math.round((n.totalOpened / n.totalDelivered) * 100) : 0
                    return (
                      <tr key={n.id}>
                        <td>
                          <div className="font-semibold text-on-surface text-body-sm">{n.title}</div>
                          <div className="text-[11px] text-secondary mt-0.5">
                            {formatChannel(n.channel)} · {formatDate(n.sentAt || n.createdAt)}
                          </div>
                        </td>
                        <td>
                          <span className="app-badge bg-surface-container-high text-on-surface font-medium">
                            {formatAudience(n.targetAudience)}
                          </span>
                        </td>
                        <td className="font-mono-data text-body-sm font-semibold text-on-surface">
                          {formatNumber(n.totalDelivered)}
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full transition-all"
                                style={{ width: `${Math.min(openRate, 100)}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono-data text-secondary">{openRate}%</span>
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={n.status} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
