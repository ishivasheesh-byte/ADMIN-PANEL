import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'

const formatChannel = (ch) => {
  const map = { push: 'Push', email: 'Email', in_app: 'In-App' }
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

const audienceStyle = (a) => {
  if (a === 'all_drivers' || a === 'drivers' || a === 'online_drivers' || a === 'offline_drivers') return 'bg-purple-100 text-purple-700'
  if (a === 'all_customers' || a === 'customers') return 'bg-green-100 text-green-700'
  return 'bg-gray-100 text-gray-700'
}

const statusStyle = (s) => {
  const map = { sent: 'bg-green-100 text-green-700', scheduled: 'bg-blue-100 text-blue-700', draft: 'bg-gray-100 text-gray-500', failed: 'bg-red-100 text-red-700', queued: 'bg-amber-100 text-amber-700', delivered: 'bg-green-100 text-green-700' }
  return map[s] || 'bg-gray-100 text-gray-700'
}

const formatStatus = (s) => s.charAt(0).toUpperCase() + s.slice(1)

const formatDate = (d) => {
  if (!d) return ''
  const date = new Date(d)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const formatNumber = (n) => n == null ? '0' : n.toLocaleString()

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

  const [filterOpen, setFilterOpen] = useState(false)
  const [filters, setFilters] = useState({ status: '', targetAudience: '', channel: '' })

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/notifications/dashboard')
      if (data.success) {
        setCampaigns(data.data.campaigns)
        setStats(data.data.stats)
      }
    } catch {} finally {
      setLoading(false)
    }
  }, [])

  const fetchCampaigns = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: 1, limit: 20 })
      if (filters.status) params.append('status', filters.status)
      if (filters.targetAudience) params.append('targetAudience', filters.targetAudience)
      if (filters.channel) params.append('channel', filters.channel)
      const { data } = await api.get(`/notifications?${params.toString()}`)
      if (data.success) setCampaigns(data.data)
    } catch {} finally {
      setLoading(false)
    }
  }, [filters])

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const { data } = await api.get('/notifications/logs')
      if (data.success) setLogs(data.data)
    } catch {} finally {
      setLogsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'broadcasts' || activeTab === 'targeted') fetchCampaigns()
    else if (activeTab === 'system') fetchLogs()
  }, [activeTab, fetchCampaigns, fetchLogs])

  useEffect(() => { fetchDashboard() }, [fetchDashboard])

  useEffect(() => {
    if (filterOpen) return
    if (activeTab === 'broadcasts' || activeTab === 'targeted') fetchCampaigns()
  }, [filters, filterOpen])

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
    setFilterOpen(false)
  }

  const avgOpenRate = stats ? `${stats.openRate}%` : '--'
  const deliveryRateVal = stats ? `${stats.deliveryRate}%` : '--'
  const peakEngagement = stats ? stats.peakEngagement : '--'

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-headline-lg font-headline-lg text-on-background">Communications & Notifications</h2>
            <div className="flex items-center gap-1.5 px-2 py-1 bg-green-50 text-green-700 rounded-full">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold">Live System Pulse</span>
            </div>
          </div>
          <p className="text-body-md text-secondary mt-1">Manage global broadcasts and system-wide alerts for the Torkk ecosystem.</p>
        </div>
        <div className="relative">
          <button onClick={() => setFilterOpen(!filterOpen)} className="flex items-center gap-2 border border-outline-variant px-4 py-2 rounded-xl text-body-sm font-medium bg-white card-shadow hover:bg-surface-container-low transition-colors">
            <Icon name="filter_list" className="text-sm" /> Filter
            {(filters.status || filters.targetAudience || filters.channel) && <span className="w-2 h-2 bg-primary rounded-full" />}
          </button>
          {filterOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setFilterOpen(false)} />
              <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-xl shadow-lg border border-outline-variant z-50 p-4 space-y-3">
                <div>
                  <label className="text-[11px] text-secondary uppercase font-bold block mb-1">Status</label>
                  <select value={filters.status} onChange={(e) => handleFilter('status', e.target.value)} className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm">
                    <option value="">All</option>
                    <option value="sent">Sent</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="draft">Draft</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-secondary uppercase font-bold block mb-1">Audience</label>
                  <select value={filters.targetAudience} onChange={(e) => handleFilter('targetAudience', e.target.value)} className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm">
                    <option value="">All</option>
                    <option value="all_customers">All Customers</option>
                    <option value="all_drivers">All Drivers</option>
                    <option value="customers">Customers</option>
                    <option value="drivers">Drivers</option>
                    <option value="online_drivers">Online Drivers</option>
                    <option value="offline_drivers">Offline Drivers</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-secondary uppercase font-bold block mb-1">Channel</label>
                  <select value={filters.channel} onChange={(e) => handleFilter('channel', e.target.value)} className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm">
                    <option value="">All</option>
                    <option value="push">Push</option>
                    <option value="email">Email</option>
                  </select>
                </div>
                <button onClick={clearFilters} className="w-full py-2 text-body-sm text-primary font-bold hover:bg-surface-container-low rounded-lg transition-colors">Clear Filters</button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex gap-2 border-b border-outline-variant overflow-x-auto">
        {[
          { key: 'broadcasts', label: 'Broadcasts' },
          { key: 'targeted', label: 'Targeted Alerts' },
          { key: 'system', label: 'System Logs' },
        ].map((tab) => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`px-6 py-3 text-body-sm font-bold border-b-2 transition-colors ${
              activeTab === tab.key ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-on-surface'
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Create Broadcast Form */}
        <div className="glass-card rounded-xl shadow-sm p-6">
          <h3 className="font-headline-md font-bold text-on-background mb-4">Create New Broadcast</h3>
          <div className="space-y-4">
            <div>
              <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Broadcast Title</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="Enter broadcast title..." />
            </div>
            <div>
              <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Message Content</label>
              <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none h-24 resize-none"
                placeholder="Write your message..." maxLength={240} />
              <div className="text-right text-[11px] text-secondary">{form.message.length}/240</div>
            </div>
            <div>
              <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Target Audience</label>
              <select value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none">
                <option value="all_customers">All Customers</option>
                <option value="all_drivers">All Drivers</option>
                <option value="customers">Customers</option>
                <option value="drivers">Drivers</option>
                <option value="online_drivers">Online Drivers</option>
                <option value="offline_drivers">Offline Drivers</option>
              </select>
            </div>
            <div>
              <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Delivery Method</label>
              <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}
                className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none">
                <option value="push">Push Notification</option>
                <option value="email">Email</option>
              </select>
            </div>
            <div className="bg-blue-50 text-blue-700 p-3 rounded-lg text-body-sm flex items-center gap-2 border border-blue-100">
              <Icon name="auto_awesome" className="text-[18px]" />
              Peak engagement predicted at {peakEngagement}
            </div>
            {showSchedule && (
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Schedule Date & Time</label>
                <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)}
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none" />
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={handleSendNow} disabled={sendLoading || !form.title.trim() || !form.message.trim()}
                className="flex-1 flex items-center justify-center gap-2 px-6 py-2.5 bg-primary text-on-primary rounded-xl font-bold text-sm hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-50">
                {sendLoading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Sending...</> : <><Icon name="send" className="text-[18px]" /> Send Now</>}
              </button>
              <button onClick={() => { if (showSchedule) handleSchedule(); else setShowSchedule(true) }}
                disabled={scheduleLoading || !form.title.trim() || !form.message.trim() || (showSchedule && !scheduleAt)}
                className="flex-1 flex items-center justify-center gap-2 px-6 py-2.5 border border-outline-variant rounded-xl font-bold text-sm hover:bg-surface-container-low transition-colors disabled:opacity-50">
                {scheduleLoading ? <><div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" /> Scheduling...</> : <><Icon name="schedule" className="text-[18px]" /> Schedule</>}
              </button>
            </div>
          </div>
        </div>

        {/* Past Notifications / Logs Table */}
        <div className="glass-card rounded-xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-outline-variant">
            <h3 className="font-headline-md font-bold text-on-background">{activeTab === 'system' ? 'System Logs' : 'Past Notifications'}</h3>
          </div>
          <div className="overflow-x-auto">
            {loading || logsLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="ml-3 text-secondary text-body-sm">Loading...</span>
              </div>
            ) : activeTab === 'system' ? (
              logs.length === 0 ? (
                <div className="text-center py-12 text-secondary text-body-sm">No logs found.</div>
              ) : (
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                      {['Type', 'Channel', 'Recipient', 'Status', 'Time'].map((h) => (
                        <th key={h} className="px-4 py-3 text-[11px] font-label-md text-secondary uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-primary/5 transition-colors">
                        <td className="px-4 py-3 text-body-sm font-semibold">{log.type}</td>
                        <td className="px-4 py-3 text-[11px]">{formatChannel(log.channel)}</td>
                        <td className="px-4 py-3 text-[11px] text-secondary">{log.recipientType} {log.recipientContact ? `· ${log.recipientContact}` : ''}</td>
                        <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${statusStyle(log.status)}`}>{formatStatus(log.status)}</span></td>
                        <td className="px-4 py-3 text-[11px] text-secondary">{formatDate(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : filteredCampaigns.length === 0 ? (
              <div className="text-center py-12 text-secondary text-body-sm">No campaigns found.</div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                    {['Campaign', 'Audience', 'Reach', 'Open Rate', 'Status'].map((h) => (
                      <th key={h} className="px-4 py-3 text-[11px] font-label-md text-secondary uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredCampaigns.map((n) => {
                    const openRate = n.totalDelivered > 0 ? Math.round((n.totalOpened / n.totalDelivered) * 100) : 0
                    return (
                      <tr key={n.id} className="hover:bg-primary/5 transition-colors">
                        <td className="px-4 py-3">
                          <div className="text-body-sm font-semibold">{n.title}</div>
                          <div className="text-[11px] text-secondary">{formatChannel(n.channel)} · {formatDate(n.sentAt || n.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${audienceStyle(n.targetAudience)}`}>
                            {formatAudience(n.targetAudience)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono-data text-body-sm">{formatNumber(n.totalDelivered)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                              <div className="h-full bg-primary rounded-full" style={{ width: `${openRate}%` }} />
                            </div>
                            <span className="text-[11px] font-mono-data">{openRate}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${statusStyle(n.status)}`}>{formatStatus(n.status)}</span>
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

      {/* Notification Health Index */}
      <div className="glass-card p-6 rounded-xl shadow-sm">
        <h3 className="font-headline-md font-bold text-on-background mb-4">Notification Health Index</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8">
          {[
            { label: 'AVG. OPEN RATE', value: avgOpenRate },
            { label: 'DELIVERY RATE', value: deliveryRateVal },
            { label: 'PEAK ENGAGEMENT', value: peakEngagement },
          ].map((stat, i) => (
            <div key={i} className="text-center">
              <p className="text-label-md text-secondary uppercase tracking-wider mb-1">{stat.label}</p>
              <p className="text-headline-lg font-display text-on-background">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
