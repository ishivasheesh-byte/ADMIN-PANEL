import { useState, useEffect, useCallback, useRef } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'
import { useSocket } from '../contexts/SocketContext'

const statusStyles = {
  requested: 'bg-blue-50 text-blue-700 border border-blue-200',
  searching: 'bg-amber-50 text-amber-700 border border-amber-200',
  driver_assigned: 'bg-green-50 text-green-700 border border-green-200',
  driver_accepted: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  driver_rejected: 'bg-red-50 text-red-700 border border-red-200',
  driver_arrived: 'bg-cyan-50 text-cyan-700 border border-cyan-200',
  in_progress: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  completed: 'bg-green-50 text-green-700 border border-green-200',
  cancelled: 'bg-red-50 text-red-700 border border-red-200',
  expired: 'bg-gray-100 text-gray-600 border border-gray-200',
}

function formatStatus(status) {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function timeAgo(dateString) {
  if (!dateString) return '—'
  const seconds = Math.floor((Date.now() - new Date(dateString)) / 1000)
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '—'
  if (seconds < 60) return `${seconds} sec`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s > 0 ? `${m} min ${s} sec` : `${m} min`
}

function formatCurrency(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function getInitials(name) {
  return name ? name.split(' ').map(n => n[0]).join('').toUpperCase() : ''
}

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-16 bg-gray-200 rounded mb-1" /><div className="h-3 w-12 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-24 bg-gray-200 rounded mb-1" /><div className="h-3 w-16 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-32 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-16 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-6 w-16 bg-gray-200 rounded-full" /></td>
      <td className="px-6 py-4 text-right"><div className="flex justify-end gap-2"><div className="w-8 h-8 bg-gray-200 rounded-lg" /><div className="w-8 h-8 bg-gray-200 rounded-lg" /></div></td>
    </tr>
  )
}

export default function RideRequests() {
  const { rideUpdates, socket } = useSocket()
  const [activeTab, setActiveTab] = useState('active')
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('requestedAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const searchTimer = useRef(null)

  const [filterOpen, setFilterOpen] = useState(false)
  const [filters, setFilters] = useState({ dateFrom: '', dateTo: '', city: '', customerId: '', driverId: '', minFare: '', maxFare: '', rideNumber: '' })

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedRide, setSelectedRide] = useState(null)
  const [rideTimeline, setRideTimeline] = useState([])

  const [dispatchOpen, setDispatchOpen] = useState(false)
  const [infoCard, setInfoCard] = useState(null)
  const [dispatchRide, setDispatchRide] = useState(null)
  const [nearbyDrivers, setNearbyDrivers] = useState([])
  const [nearbyLoading, setNearbyLoading] = useState(false)
  const [selectedDriverId, setSelectedDriverId] = useState(null)
  const [assignLoading, setAssignLoading] = useState(false)

  const fetchRequests = useCallback(async (pageNum, search, tab, sort, order, activeFilters, silent = false) => {
    if (!silent) setLoading(true)
    try {
      const params = new URLSearchParams({ page: pageNum, limit: 10, sortBy: sort, sortOrder: order })
      if (tab) params.append('tab', tab)
      if (search) params.append('search', search)
      if (activeFilters) {
        Object.entries(activeFilters).forEach(([k, v]) => { if (v) params.append(k, v) })
      }
      const { data } = await api.get(`/rides/requests?${params.toString()}`)
      if (data.success) {
        setRequests(data.data)
        setPagination(data.pagination)
      }
    } catch {} finally {
      if (!silent) setLoading(false)
    }
  }, [])

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/rides/requests/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])
  useEffect(() => { fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder, filters) }, [page, activeTab, sortBy, sortOrder, fetchRequests])

  useEffect(() => {
    const iv = setInterval(() => {
      fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder, filters, true)
      fetchStats()
    }, 15000)
    return () => clearInterval(iv)
  }, [page, searchQuery, activeTab, sortBy, sortOrder, filters, fetchRequests, fetchStats])

  useEffect(() => {
    if (!socket) return
    const handler = () => {
      fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder, filters)
      fetchStats()
    }
    socket.on('ride:update', handler)
    return () => { socket.off('ride:update', handler) }
  }, [socket, page, searchQuery, activeTab, sortBy, sortOrder, filters, fetchRequests, fetchStats])

  const debouncedSearch = useCallback((q) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setPage(1)
      fetchRequests(1, q, activeTab, sortBy, sortOrder, filters)
    }, 300)
  }, [activeTab, sortBy, sortOrder, filters, fetchRequests])

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value)
    debouncedSearch(e.target.value)
  }

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    setPage(1)
  }

  const applyFilters = () => {
    setPage(1)
    fetchRequests(1, searchQuery, activeTab, sortBy, sortOrder, filters)
    setFilterOpen(false)
  }

  const clearFilters = () => {
    setFilters({ dateFrom: '', dateTo: '', city: '', customerId: '', driverId: '', minFare: '', maxFare: '', rideNumber: '' })
    setPage(1)
    fetchRequests(1, searchQuery, activeTab, sortBy, sortOrder, {})
  }

  const openDrawer = async (ride) => {
    try {
      const { data } = await api.get(`/rides/${ride.id}`)
      if (data.success) setSelectedRide(data.data)
      else setSelectedRide(ride)
    } catch { setSelectedRide(ride) }
    try {
      const { data } = await api.get(`/rides/${ride.id}/timeline`)
      if (data.success) setRideTimeline(data.data.timeline)
    } catch { setRideTimeline([]) }
    setDrawerOpen(true)
  }

  const openDispatch = async (ride) => {
    setDispatchRide(ride)
    setSelectedDriverId(null)
    setNearbyLoading(true)
    setDispatchOpen(true)
    try {
      if (ride.originLat && ride.originLng) {
        const { data } = await api.get(`/tracking/drivers/nearby?lat=${ride.originLat}&lng=${ride.originLng}&radius=10&customerId=${ride.customerId}`)
        setNearbyDrivers(data.data?.drivers || data.data || [])
      } else {
        const { data } = await api.get('/drivers?status=online&available=true&limit=20')
        setNearbyDrivers(data.data || [])
      }
    } catch {
      try {
        const { data } = await api.get('/drivers?status=online&available=true&limit=20')
        setNearbyDrivers(data.data || [])
      } catch { setNearbyDrivers([]) }
    } finally { setNearbyLoading(false) }
  }

  const handleAssignDriver = async () => {
    if (!selectedDriverId || !dispatchRide) return
    setAssignLoading(true)
    try {
      await api.post(`/rides/${dispatchRide.id}/assign-driver`, { driverId: selectedDriverId })
      setDispatchOpen(false)
      fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder, filters)
      fetchStats()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign driver')
    } finally { setAssignLoading(false) }
  }

  const activeFilterCount = Object.values(filters).filter(Boolean).length
  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? ((pagination.page - 1) * pagination.limit) + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  const getPageNumbers = () => {
    const pages = []
    const current = pagination.page
    if (totalPages <= 5) { for (let i = 1; i <= totalPages; i++) pages.push(i) }
    else {
      pages.push(1)
      if (current > 3) pages.push('...')
      for (let i = Math.max(2, current - 1); i <= Math.min(totalPages - 1, current + 1); i++) pages.push(i)
      if (current < totalPages - 2) pages.push('...')
      pages.push(totalPages)
    }
    return pages
  }

  const tabs = [
    { key: 'active', label: 'Active Requests' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'cancelled', label: 'Cancelled/Expired' },
  ]

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Ride Requests</h2>
          <p className="text-body-md text-secondary mt-1">Real-time queue of incoming booking requests.</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { key: 'pending', label: 'Pending Requests', value: stats?.pendingCount ?? '...', icon: 'hail', info: 'Total number of ride requests currently waiting for a driver. Includes requests in status: Pending, Searching, and Driver Assigned. Updates in real-time as new requests arrive and drivers accept.' },
          { key: 'acceptance', label: 'Avg. Acceptance Time', value: stats?.avgAcceptanceTime != null ? formatDuration(stats.avgAcceptanceTime) : '—', icon: 'timer', info: 'Average time between when a customer requests a ride and when a driver is assigned. Calculated from today\'s rides only: (driver assigned time − request created time) averaged across all assigned rides.' },
          { key: 'demand', label: 'Peak Demand', value: stats?.peakDemand || '—', icon: 'trending_up', live: true, info: 'Demand level based on the ratio of pending requests to available online drivers.\n\n• Low: Fewer requests than drivers\n• Medium: Roughly 1 request per driver\n• High: 2× more requests than drivers\n• Very High: 3×+ more requests than drivers (or 0 drivers online with pending requests)' },
          { key: 'revenue', label: 'Estimated Revenue', value: formatCurrency(stats?.estimatedRevenue), icon: 'payments', info: 'Sum of all estimated fares (fareEstimate) from active ride requests only. This is the potential revenue from rides that haven\'t been completed yet.\n\nThis does NOT include completed rides — those appear in Ride History as actual revenue.' },
        ].map((kpi, i) => (
          <div key={i} className="glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary"><Icon name={kpi.icon} /></div>
              <div className="flex items-center gap-2">
                {kpi.live && <div className="flex items-center gap-1.5"><span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" /><span className="text-green-600 font-label-md text-xs font-bold">LIVE</span></div>}
                <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === kpi.key ? null : kpi.key) }}
                  className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                  <span className="text-[12px] font-bold">i</span>
                </button>
              </div>
            </div>
            <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider text-[11px]">{kpi.label}</h4>
            <p className="font-display text-headline-md text-on-background">{kpi.value}</p>
            {infoCard === kpi.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {kpi.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-outline-variant overflow-x-auto">
        {tabs.map(tab => (
          <button key={tab.key} onClick={() => handleTabChange(tab.key)}
            className={`px-6 py-3 whitespace-nowrap text-body-sm font-bold border-b-2 transition-colors ${activeTab === tab.key ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-on-surface'}`}>
            {tab.label}
            {tab.key === 'active' && stats?.pendingCount != null && <span className="ml-2 px-2 py-0.5 bg-primary/10 text-primary rounded-full text-xs">{stats.pendingCount}</span>}
          </button>
        ))}
      </div>

      {/* Search + Sort + Filter Bar */}
      <div className="glass-card p-4 rounded-xl shadow-sm flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-0 sm:min-w-[300px] relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input className="w-full bg-surface border border-outline-variant rounded-lg pl-10 pr-4 py-2 font-body-md focus:ring-2 focus:ring-primary/20 outline-none"
            placeholder="Search by Request ID, customer, driver, pickup, destination..." type="text" value={searchQuery} onChange={handleSearchChange} />
          {searchQuery && (
            <button onClick={() => { setSearchQuery(''); setPage(1); fetchRequests(1, '', activeTab, sortBy, sortOrder, filters) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface">
              <Icon name="close" className="text-[18px]" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select className="bg-surface border border-outline-variant rounded-lg px-3 py-2 font-body-md text-secondary text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            value={`${sortBy}:${sortOrder}`} onChange={e => {
              const [field, order] = e.target.value.split(':')
              setSortBy(field)
              setSortOrder(order)
              setPage(1)
              fetchRequests(1, searchQuery, activeTab, field, order, filters)
            }}>
            <option value="requestedAt:desc">Newest First</option>
            <option value="requestedAt:asc">Oldest First</option>
            <option value="fareEstimate:desc">Highest Fare</option>
            <option value="fareEstimate:asc">Lowest Fare</option>
          </select>
          <button onClick={() => setFilterOpen(!filterOpen)}
            className={`flex items-center gap-2 border px-4 py-2 rounded-xl text-body-sm font-medium transition-colors ${activeFilterCount > 0 ? 'bg-primary/10 border-primary text-primary' : 'bg-white border-outline-variant text-secondary hover:bg-surface-container-low'}`}>
            <Icon name="filter_list" className="text-sm" />
            Filters {activeFilterCount > 0 && <span className="px-1.5 py-0.5 bg-primary text-on-primary rounded-full text-[10px] font-bold">{activeFilterCount}</span>}
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {filterOpen && (
        <div className="glass-card p-6 rounded-xl shadow-sm border border-outline-variant">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-headline-sm font-bold text-on-background">Filter Requests</h3>
            <button onClick={() => setFilterOpen(false)} className="p-1 hover:bg-surface-container rounded-full"><Icon name="close" className="text-[18px]" /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Date From</label>
              <input type="date" value={filters.dateFrom} onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Date To</label>
              <input type="date" value={filters.dateTo} onChange={e => setFilters(f => ({ ...f, dateTo: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">City</label>
              <input type="text" placeholder="e.g. Bengaluru" value={filters.city} onChange={e => setFilters(f => ({ ...f, city: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Request ID</label>
              <input type="text" placeholder="e.g. RK-1234" value={filters.rideNumber} onChange={e => setFilters(f => ({ ...f, rideNumber: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Customer ID</label>
              <input type="text" placeholder="Customer ID" value={filters.customerId} onChange={e => setFilters(f => ({ ...f, customerId: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Driver ID</label>
              <input type="text" placeholder="Driver ID" value={filters.driverId} onChange={e => setFilters(f => ({ ...f, driverId: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Min Fare</label>
              <input type="number" placeholder="₹0" value={filters.minFare} onChange={e => setFilters(f => ({ ...f, minFare: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Max Fare</label>
              <input type="number" placeholder="₹10000" value={filters.maxFare} onChange={e => setFilters(f => ({ ...f, maxFare: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={clearFilters} className="px-4 py-2 border border-outline-variant rounded-lg text-body-sm font-bold hover:bg-surface-container-low transition-colors">Clear All</button>
            <button onClick={applyFilters} className="px-6 py-2 bg-primary text-on-primary rounded-lg text-body-sm font-bold hover:shadow-md transition-all">Apply Filters</button>
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-outline-variant overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                {['Request ID', 'Date', 'Customer', 'Route', 'Fare Est.', 'Status', 'Actions'].map(h => (
                  <th key={h} className={`px-6 py-4 font-label-md text-label-md text-secondary uppercase tracking-wider ${h === 'Actions' ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {loading ? (
                <><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /></>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <Icon name="search_off" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                    <p className="text-body-md text-secondary">No ride requests found</p>
                    {(searchQuery || activeFilterCount > 0) && (
                      <button onClick={() => { setSearchQuery(''); clearFilters() }}
                        className="mt-3 px-4 py-2 bg-primary/10 text-primary rounded-lg text-body-sm font-bold hover:bg-primary/20 transition-colors">
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                requests.map(r => (
                  <tr key={r.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4">
                      <button onClick={() => openDrawer(r)} className="font-mono-data text-primary font-bold hover:underline">#{r.rideNumber}</button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-on-background">{r.requestedAt ? new Date(r.requestedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</div>
                      <div className="text-[11px] text-secondary">{r.requestedAt ? new Date(r.requestedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-secondary-container flex items-center justify-center text-xs font-bold overflow-hidden">
                          {r.customer?.avatarUrl ? <img src={r.customer.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(r.customer?.name)}
                        </div>
                        <div>
                          <div className="font-body-md font-semibold text-sm">{r.customer?.name || '—'}</div>
                          <div className="text-[11px] text-secondary">{r.customer?.phone || ''} · {timeAgo(r.requestedAt)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-body-sm max-w-[280px]">
                        <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                        <span className="truncate text-sm">{r.originAddress}</span>
                        <Icon name="arrow_forward" className="text-outline text-[14px] flex-shrink-0" />
                        <div className="w-2 h-2 rounded-full border-2 border-primary flex-shrink-0" />
                        <span className="truncate text-sm">{r.destAddress}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono-data font-bold text-sm">{formatCurrency(r.fareEstimate)}</td>
                    <td className="px-6 py-4">
                      <span className={`${statusStyles[r.status] || 'bg-gray-50 text-gray-700 border border-gray-200'} px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1`}>
                        {r.status === 'searching' && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />}
                        {formatStatus(r.status)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => openDrawer(r)} className="p-2 hover:bg-surface-container rounded-lg text-primary transition-colors" title="View Details">
                          <Icon name="visibility" className="text-[18px]" />
                        </button>
                        {['requested', 'searching'].includes(r.status) && (
                          <button onClick={() => openDispatch(r)} className="p-2 hover:bg-primary/10 rounded-lg text-primary transition-colors" title="Manual Dispatch">
                            <Icon name="person_add" className="text-[18px]" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && pagination.total > 0 && (
          <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
            <span className="text-label-md text-secondary">Showing {showStart} to {showEnd} of {pagination.total?.toLocaleString('en-IN')} requests</span>
            <div className="flex items-center gap-1">
              <button className="p-1 hover:bg-surface-container-high rounded-lg text-secondary disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                <Icon name="chevron_left" />
              </button>
              {getPageNumbers().map((p, i) => (
                p === '...' ? <span key={`dots-${i}`} className="px-1 text-secondary">...</span> : (
                  <button key={p} onClick={() => setPage(p)}
                    className={`w-8 h-8 flex items-center justify-center ${p === page ? 'bg-primary text-on-primary' : 'hover:bg-surface-container-high text-secondary'} rounded-lg font-label-md font-bold`}>
                    {p}
                  </button>
                )
              ))}
              <button className="p-1 hover:bg-surface-container-high rounded-lg text-secondary disabled:opacity-40" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                <Icon name="chevron_right" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Ride Details Drawer */}
      {drawerOpen && selectedRide && (
        <>
          <div className="fixed inset-0 bg-on-background/20 backdrop-blur-sm z-[60]" onClick={() => setDrawerOpen(false)} />
          <div className="fixed top-0 right-0 h-full w-[480px] max-w-full bg-white shadow-2xl z-[70] border-l border-outline-variant overflow-hidden flex flex-col">
            <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
              <div>
                <h3 className="font-headline-md font-bold text-on-background">Ride Details</h3>
                <p className="text-sm text-secondary font-mono-data">#{selectedRide.rideNumber}</p>
              </div>
              <button className="p-2 hover:bg-surface-container rounded-full transition-colors" onClick={() => setDrawerOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Status Banner */}
              <div className={`p-4 rounded-xl flex items-center gap-3 ${statusStyles[selectedRide.status] || 'bg-gray-50 text-gray-700 border border-gray-200'}`}>
                <Icon name={selectedRide.status === 'completed' ? 'check_circle' : selectedRide.status === 'cancelled' ? 'cancel' : selectedRide.status === 'in_progress' ? 'play_circle' : 'schedule'} className="text-lg" />
                <div>
                  <div className="font-bold text-sm">{formatStatus(selectedRide.status)}</div>
                  <div className="text-xs opacity-70">Requested {timeAgo(selectedRide.requestedAt)}</div>
                </div>
              </div>

              {/* Customer */}
              <div>
                <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Customer</h5>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-secondary-container flex items-center justify-center text-sm font-bold">
                    {getInitials(selectedRide.customer?.name)}
                  </div>
                  <div>
                    <div className="font-bold text-sm">{selectedRide.customer?.name}</div>
                    <div className="text-xs text-secondary">{selectedRide.customer?.phone} · {selectedRide.customer?.email}</div>
                  </div>
                </div>
              </div>

              {/* Driver */}
              {selectedRide.driver && (
                <div>
                  <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Driver</h5>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                      {getInitials(selectedRide.driver?.name)}
                    </div>
                    <div>
                      <div className="font-bold text-sm">{selectedRide.driver?.name}</div>
                      <div className="text-xs text-secondary">{selectedRide.driver?.phone} · {selectedRide.driver?.vehicle?.make} {selectedRide.driver?.vehicle?.model} ({selectedRide.driver?.vehicle?.plateNumber})</div>
                      <div className="text-xs text-secondary flex items-center gap-1 mt-0.5">
                        <Icon name="star" className="text-yellow-500 text-[12px]" filled /> {Number(selectedRide.driver?.avgRating || 0).toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Route */}
              <div>
                <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Route</h5>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-3 h-3 rounded-full bg-primary mt-1 flex-shrink-0" />
                    <div>
                      <div className="text-[10px] text-secondary uppercase font-bold">Pickup</div>
                      <div className="text-sm font-medium">{selectedRide.originAddress}</div>
                    </div>
                  </div>
                  <div className="ml-1.5 border-l-2 border-dashed border-outline-variant h-4" />
                  <div className="flex items-start gap-3">
                    <div className="w-3 h-3 rounded-full border-2 border-primary mt-1 flex-shrink-0" />
                    <div>
                      <div className="text-[10px] text-secondary uppercase font-bold">Destination</div>
                      <div className="text-sm font-medium">{selectedRide.destAddress}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Trip Details */}
              <div>
                <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Trip Details</h5>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Distance', value: selectedRide.distance ? `${Number(selectedRide.distance).toFixed(1)} km` : '—' },
                    { label: 'Duration', value: selectedRide.duration ? `${selectedRide.duration} min` : '—' },
                    { label: 'Ride Type', value: selectedRide.rideType || 'Standard' },
                    { label: 'Payment', value: selectedRide.paymentMethod?.toUpperCase() || '—' },
                    { label: 'Estimated Fare', value: formatCurrency(selectedRide.fareEstimate) },
                    { label: 'Final Fare', value: selectedRide.fareFinal ? formatCurrency(selectedRide.fareFinal) : '—' },
                  ].map((item, i) => (
                    <div key={i} className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      <div className="text-[10px] text-secondary uppercase font-bold tracking-wider mb-0.5">{item.label}</div>
                      <div className="text-sm font-bold">{item.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Timeline */}
              {rideTimeline.length > 0 && (
                <div>
                  <h5 className="font-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2 text-[11px]">Timeline</h5>
                  <div className="space-y-0">
                    {rideTimeline.map((event, i) => (
                      <div key={i} className="flex gap-3 pb-4 relative">
                        {i < rideTimeline.length - 1 && <div className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-outline-variant" />}
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 z-10">
                          <Icon name={event.icon || 'circle'} className="text-primary text-[14px]" />
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-bold">{formatStatus(event.status)}</div>
                          <div className="text-[11px] text-secondary">by {event.triggeredBy} · {new Date(event.timestamp).toLocaleString('en-IN')}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Cancellation Info */}
              {selectedRide.status === 'cancelled' && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon name="cancel" className="text-red-600 text-[18px]" />
                    <span className="text-sm font-bold text-red-700">Cancelled</span>
                  </div>
                  {selectedRide.cancelledBy && <div className="text-xs text-red-600">By: {selectedRide.cancelledBy}</div>}
                  {selectedRide.cancelReason && <div className="text-xs text-red-600 mt-1">Reason: {selectedRide.cancelReason}</div>}
                </div>
              )}
            </div>
            {['requested', 'searching'].includes(selectedRide.status) && (
              <div className="p-6 border-t border-outline-variant bg-surface-container-lowest flex gap-3 flex-shrink-0">
                <button onClick={() => { setDrawerOpen(false); openDispatch(selectedRide) }}
                  className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold hover:shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-2">
                  <Icon name="person_add" className="text-[20px]" /> Assign Driver
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Manual Dispatch Dialog */}
      {dispatchOpen && dispatchRide && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setDispatchOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <div>
                  <h3 className="font-headline-md font-bold text-on-background">Manual Dispatch</h3>
                  <p className="text-sm text-secondary mt-1">Assign a driver to ride #{dispatchRide.rideNumber}</p>
                </div>
                <button onClick={() => setDispatchOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>

              {/* Ride Summary */}
              <div className="px-6 py-4 bg-surface-container-low border-b border-outline-variant flex-shrink-0">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div><span className="text-secondary">Customer:</span> <span className="font-bold ml-1">{dispatchRide.customer?.name}</span></div>
                  <div><span className="text-secondary">Fare:</span> <span className="font-bold ml-1">{formatCurrency(dispatchRide.fareEstimate)}</span></div>
                  <div><span className="text-secondary">Route:</span> <span className="font-bold ml-1 text-xs">{dispatchRide.originAddress?.substring(0, 25)}...</span></div>
                </div>
              </div>

              {/* Driver List */}
              <div className="flex-1 overflow-y-auto p-6">
                {nearbyLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : nearbyDrivers.length === 0 ? (
                  <div className="text-center py-12">
                    <Icon name="person_off" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                    <p className="text-secondary">No nearby drivers available</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {nearbyDrivers.map(d => (
                      <div key={d.id} onClick={() => setSelectedDriverId(d.id)}
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${selectedDriverId === d.id ? 'border-primary bg-primary/5 shadow-sm' : 'border-outline-variant hover:border-primary/30 hover:bg-surface-container-low'}`}>
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-full bg-secondary-container flex items-center justify-center text-sm font-bold overflow-hidden flex-shrink-0">
                            {d.avatarUrl ? <img src={d.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(d.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm">{d.name}</span>
                              <span className="flex items-center gap-0.5 text-xs text-secondary">
                                <Icon name="star" className="text-yellow-500 text-[12px]" filled /> {Number(d.avgRating || 0).toFixed(1)}
                              </span>
                            </div>
                            <div className="text-xs text-secondary mt-0.5">
                              {d.vehicle?.make} {d.vehicle?.model} · {d.vehicle?.plateNumber}
                            </div>
                            <div className="text-xs text-secondary flex items-center gap-1 mt-0.5">
                              {d.distance != null && <><Icon name="near_me" className="text-[12px]" /> {Number(d.distance).toFixed(1)} km away</>}
                              {d.city && <span className="ml-2">· {d.city}</span>}
                            </div>
                          </div>
                          {selectedDriverId === d.id && (
                            <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                              <Icon name="check" className="text-white text-[16px]" />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button onClick={() => setDispatchOpen(false)}
                  className="flex-1 py-2.5 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleAssignDriver} disabled={!selectedDriverId || assignLoading}
                  className="flex-1 py-2.5 bg-primary text-on-primary rounded-xl text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                  {assignLoading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Assigning...</> : <><Icon name="person_add" className="text-[18px]" /> Assign Driver</>}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
