import { useState, useEffect, useCallback, useRef } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'
import { useSocket } from '../contexts/SocketContext'

const statusColors = {
  completed: 'bg-green-100 text-green-700 border border-green-200',
  cancelled: 'bg-red-100 text-red-700 border border-red-200',
  expired: 'bg-gray-100 text-gray-600 border border-gray-200',
}

const statusLabels = {
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

function formatStatus(status) {
  if (status === 'cancelled') return 'Cancelled'
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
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
      {[1,2,3,4,5,6,7,8,9,10].map(i => (
        <td key={i} className="px-6 py-4"><div className={`h-4 bg-gray-200 rounded ${i === 1 ? 'w-20' : i === 5 ? 'w-16' : i === 8 ? 'w-12' : 'w-24'}`} /></td>
      ))}
    </tr>
  )
}

export default function RideHistory() {
  const { rideUpdates, socket } = useSocket()
  const [stats, setStats] = useState(null)
  const [rides, setRides] = useState([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 })
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('completedAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const searchTimer = useRef(null)

  const [filters, setFilters] = useState({ status: '', city: '', dateFrom: '', dateTo: '', customerRating: '' })
  const [filterOpen, setFilterOpen] = useState(false)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedRide, setSelectedRide] = useState(null)

  const [manualOpen, setManualOpen] = useState(false)
  const [infoCard, setInfoCard] = useState(null)
  const [manualForm, setManualForm] = useState({ customerId: '', driverId: '', originCity: '', destCity: '', originAddress: '', destAddress: '', distance: '', duration: '', fareFinal: '', paymentMethod: 'cash', completedAt: '', status: 'completed', notes: '' })
  const [fareCalcLoading, setFareCalcLoading] = useState(false)
  const CITIES = ['Delhi', 'Gurgaon', 'Noida', 'Faridabad', 'Greater Noida', 'Ghaziabad']
  const [manualLoading, setManualLoading] = useState(false)

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/ride-history/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  const fetchRides = useCallback(async (pageNum, search, sort, order, activeFilters, pgLimit) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: pageNum, limit: pgLimit || 20, sortBy: sort, sortOrder: order })
      if (search) params.append('search', search)
      Object.entries(activeFilters).forEach(([k, v]) => { if (v) params.append(k, v) })
      const { data } = await api.get(`/ride-history?${params.toString()}`)
      if (data.success) {
        setRides(data.data)
        setPagination(data.pagination)
      }
    } catch {} finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])
  useEffect(() => { fetchRides(page, searchQuery, sortBy, sortOrder, filters, limit) }, [page, searchQuery, sortBy, sortOrder, filters, limit, fetchRides])

  useEffect(() => {
    if (!socket) return
    const handler = () => {
      fetchRides(page, searchQuery, sortBy, sortOrder, filters, limit)
      fetchStats()
    }
    socket.on('ride:update', handler)
    return () => { socket.off('ride:update', handler) }
  }, [socket, page, searchQuery, sortBy, sortOrder, filters, limit, fetchRides, fetchStats])

  const debouncedSearch = useCallback((q) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setPage(1)
      fetchRides(1, q, sortBy, sortOrder, filters, limit)
    }, 300)
  }, [sortBy, sortOrder, filters, limit, fetchRides])

  const handleSearchChange = (e) => { setSearchQuery(e.target.value); debouncedSearch(e.target.value) }

  const applyFilters = () => { setPage(1); fetchRides(1, searchQuery, sortBy, sortOrder, filters, limit); setFilterOpen(false) }
  const clearFilters = () => { setFilters({ status: '', city: '', dateFrom: '', dateTo: '', customerRating: '' }); setPage(1); fetchRides(1, searchQuery, sortBy, sortOrder, {}, limit) }

  const activeFilterCount = Object.values(filters).filter(Boolean).length

  const openDrawer = async (ride) => {
    try {
      const { data } = await api.get(`/ride-history/${ride.id}`)
      if (data.success) setSelectedRide(data.data)
      else setSelectedRide(ride)
    } catch { setSelectedRide(ride) }
    setDrawerOpen(true)
  }

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (searchQuery) params.append('search', searchQuery)
      Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v) })
      const { data } = await api.get(`/ride-history/export?${params.toString()}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([data]))
      const link = document.createElement('a')
      link.href = url; link.setAttribute('download', 'ride-history.csv')
      document.body.appendChild(link); link.click(); link.remove()
      window.URL.revokeObjectURL(url)
    } catch { alert('Failed to export') }
  }

  const handleManualSubmit = async () => {
    setManualLoading(true)
    try {
      await api.post('/ride-history/manual-entry', manualForm)
      setManualOpen(false)
      setManualForm({ customerId: '', driverId: '', originCity: '', destCity: '', originAddress: '', destAddress: '', distance: '', duration: '', fareFinal: '', paymentMethod: 'cash', completedAt: '', status: 'completed', notes: '' })
      fetchRides(page, searchQuery, sortBy, sortOrder, filters, limit)
      fetchStats()
    } catch (err) { alert(err.response?.data?.message || 'Failed to create entry') } finally { setManualLoading(false) }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? ((pagination.page - 1) * pagination.limit) + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  const getPageNumbers = () => {
    const pages = []
    const current = pagination.page
    if (totalPages <= 7) { for (let i = 1; i <= totalPages; i++) pages.push(i) }
    else {
      pages.push(1)
      if (current > 4) pages.push('...')
      for (let i = Math.max(2, current - 2); i <= Math.min(totalPages - 1, current + 2); i++) pages.push(i)
      if (current < totalPages - 3) pages.push('...')
      pages.push(totalPages)
    }
    return pages
  }

  const datePresets = [
    { label: 'Today', value: 'today' },
    { label: 'Yesterday', value: 'yesterday' },
    { label: 'Last 7 Days', value: 'last7' },
    { label: 'Last 30 Days', value: 'last30' },
    { label: 'This Month', value: 'thisMonth' },
  ]

  function applyDatePreset(preset) {
    const now = new Date(); let from, to
    if (preset === 'today') { from = to = new Date(now.getFullYear(), now.getMonth(), now.getDate()) }
    else if (preset === 'yesterday') { from = to = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1) }
    else if (preset === 'last7') { to = new Date(); from = new Date(); from.setDate(from.getDate() - 7) }
    else if (preset === 'last30') { to = new Date(); from = new Date(); from.setDate(from.getDate() - 30) }
    else if (preset === 'thisMonth') { from = new Date(now.getFullYear(), now.getMonth(), 1); to = new Date() }
    setFilters(f => ({ ...f, dateFrom: from.toISOString().split('T')[0], dateTo: to.toISOString().split('T')[0] }))
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Ride History</h2>
          <p className="text-body-md text-secondary mt-1">Review and manage historical ride data across all operating regions.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} className="flex items-center gap-2 border border-outline-variant px-4 py-2 rounded-xl text-body-sm font-medium bg-white hover:bg-surface-container-low transition-colors">
            <Icon name="download" className="text-sm" /> Export CSV
          </button>
          <button onClick={() => setManualOpen(true)} className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl text-body-sm font-medium hover:opacity-95 transition-opacity">
            <Icon name="add" className="text-sm" /> Manual Entry
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { key: 'completed', label: 'Total Completed Rides', value: stats?.totalCompleted?.toLocaleString('en-IN') ?? '...', icon: 'check_circle', info: 'Total number of rides with status COMPLETED. This count updates automatically whenever a ride finishes. Does not include cancelled or expired rides.' },
          { key: 'revenue', label: 'Total Revenue Archive', value: formatCurrency(stats?.totalRevenue), icon: 'account_balance_wallet', badge: stats?.avgFare ? `Avg Fare ${formatCurrency(stats.avgFare)}` : null, info: 'Sum of final fares (fareFinal) from all completed rides. This is actual earned revenue, not estimated.\n\nAvg Fare badge shows: Total Revenue ÷ Total Completed Rides.' },
          { key: 'distance', label: 'Average Trip Distance', value: stats?.avgDistance ? `${stats.avgDistance} km` : '...', icon: 'straighten', info: 'Calculated as: Sum of actual distances ÷ Number of completed rides with distance data.\n\nOnly includes rides where distance was recorded during the trip.' },
        ].map((kpi, i) => (
          <div key={i} className="glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary"><Icon name={kpi.icon} /></div>
              <div className="flex items-center gap-2">
                {kpi.badge && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-600">{kpi.badge}</span>}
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

      {/* Search + Sort + Filter */}
      <div className="glass-card p-4 rounded-xl shadow-sm flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-0 sm:min-w-[300px] relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input className="w-full bg-surface border border-outline-variant rounded-lg pl-10 pr-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none"
            placeholder="Search by Ride ID, customer, driver, pickup, destination..." type="text" value={searchQuery} onChange={handleSearchChange} />
          {searchQuery && (
            <button onClick={() => { setSearchQuery(''); setPage(1); fetchRides(1, '', sortBy, sortOrder, filters, limit) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface">
              <Icon name="close" className="text-[18px]" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <select className="bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            value={`${sortBy}:${sortOrder}`} onChange={e => { const [f, o] = e.target.value.split(':'); setSortBy(f); setSortOrder(o); setPage(1) }}>
            <option value="completedAt:desc">Newest First</option>
            <option value="completedAt:asc">Oldest First</option>
            <option value="fareFinal:desc">Highest Fare</option>
            <option value="fareFinal:asc">Lowest Fare</option>
            <option value="distance:desc">Farthest</option>
            <option value="distance:asc">Shortest</option>
            <option value="rating:desc">Highest Rating</option>
            <option value="rating:asc">Lowest Rating</option>
          </select>
          <select className="bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            value={limit} onChange={e => { setLimit(Number(e.target.value)); setPage(1) }}>
            <option value={20}>20 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
          </select>
          <button onClick={() => setFilterOpen(!filterOpen)}
            className={`flex items-center gap-2 border px-4 py-2 rounded-xl text-sm font-medium transition-colors ${activeFilterCount > 0 ? 'bg-primary/10 border-primary text-primary' : 'bg-white border-outline-variant text-secondary hover:bg-surface-container-low'}`}>
            <Icon name="filter_list" className="text-sm" /> Filters
            {activeFilterCount > 0 && <span className="px-1.5 py-0.5 bg-primary text-on-primary rounded-full text-[10px] font-bold">{activeFilterCount}</span>}
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {filterOpen && (
        <div className="glass-card p-6 rounded-xl shadow-sm border border-outline-variant">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-headline-sm font-bold text-on-background">Filter Rides</h3>
            <button onClick={() => setFilterOpen(false)} className="p-1 hover:bg-surface-container rounded-full"><Icon name="close" className="text-[18px]" /></button>
          </div>
          <div className="flex gap-2 mb-4 flex-wrap">
            {datePresets.map(p => (
              <button key={p.value} onClick={() => applyDatePreset(p.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${filters.dateFrom && filters.dateTo ? 'bg-primary/10 border-primary text-primary' : 'border-outline-variant hover:bg-surface-container-low'}`}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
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
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Status</label>
              <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                <option value="">All</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Customer Rating</label>
              <select value={filters.customerRating} onChange={e => setFilters(f => ({ ...f, customerRating: e.target.value }))}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                <option value="">Any</option>
                <option value="5">5 Star</option>
                <option value="4+">4+ Stars</option>
                <option value="3+">3+ Stars</option>
                <option value="below3">Below 3</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={clearFilters} className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-bold hover:bg-surface-container-low transition-colors">Clear All</button>
            <button onClick={applyFilters} className="px-6 py-2 bg-primary text-on-primary rounded-lg text-sm font-bold hover:shadow-md transition-all">Apply Filters</button>
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-outline-variant overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                {['Ride ID', 'Customer', 'Driver', 'Route', 'Fare', 'Dist/Duration', 'Status', 'Rating', 'Date', 'Action'].map(h => (
                  <th key={h} className="px-6 py-4 text-[11px] font-bold text-secondary uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {loading ? (
                <><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /></>
              ) : rides.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center">
                    <Icon name="search_off" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                    <p className="text-secondary">No rides found</p>
                    {(searchQuery || activeFilterCount > 0) && (
                      <button onClick={() => { setSearchQuery(''); clearFilters() }}
                        className="mt-3 px-4 py-2 bg-primary/10 text-primary rounded-lg text-sm font-bold hover:bg-primary/20 transition-colors">Clear Filters</button>
                    )}
                  </td>
                </tr>
              ) : (
                rides.map(r => (
                  <tr key={r.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4">
                      <button onClick={() => openDrawer(r)} className="font-mono-data text-primary font-bold hover:underline">#{r.rideNumber}</button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-secondary-container flex items-center justify-center text-[10px] font-bold overflow-hidden flex-shrink-0">
                          {r.customer?.avatarUrl ? <img src={r.customer.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(r.customer?.name)}
                        </div>
                        <div>
                          <div className="text-sm font-semibold">{r.customer?.name || '—'}</div>
                          <div className="text-[11px] text-secondary">{r.customer?.phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium">{r.driver?.name || '—'}</div>
                      <div className="text-[11px] text-secondary">{r.driver?.vehicle?.make} {r.driver?.vehicle?.model}</div>
                    </td>
                    <td className="px-6 py-4 max-w-[220px]">
                      <div className="flex items-center gap-1.5 text-xs">
                        <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                        <span className="truncate">{r.originAddress}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-secondary mt-0.5">
                        <div className="w-2 h-2 rounded-full border-2 border-primary flex-shrink-0" />
                        <span className="truncate">{r.destAddress}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono-data font-bold text-sm">{formatCurrency(r.fareFinal || r.fareEstimate)}</td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{r.distance ? `${r.distance} km` : '—'}</div>
                      <div className="text-xs text-secondary">{r.duration ? `${r.duration} min` : ''}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${statusColors[r.status] || 'bg-gray-100 text-gray-700'} px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1`}>
                        {formatStatus(r.status)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {r.rating ? (
                        <div className="flex items-center gap-1">
                          <Icon name="star" className="text-yellow-500 text-[14px]" filled />
                          <span className="font-mono-data font-bold text-sm">{r.rating}/5</span>
                        </div>
                      ) : <span className="text-secondary text-sm">—</span>}
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{r.completedAt ? new Date(r.completedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</div>
                      <div className="text-[11px] text-secondary">{r.completedAt ? new Date(r.completedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}</div>
                    </td>
                    <td className="px-6 py-4">
                      <button onClick={() => openDrawer(r)} className="p-2 hover:bg-surface-container rounded-lg text-primary transition-colors" title="View Details">
                        <Icon name="visibility" className="text-[18px]" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && pagination.total > 0 && (
          <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-secondary">Showing {showStart} to {showEnd} of {pagination.total?.toLocaleString('en-IN')} rides</span>
            <div className="flex items-center gap-1">
              <button className="p-1 hover:bg-surface-container-high rounded-lg text-secondary disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                <Icon name="chevron_left" />
              </button>
              {getPageNumbers().map((p, i) => (
                p === '...' ? <span key={`dots-${i}`} className="px-1 text-secondary">...</span> : (
                  <button key={p} onClick={() => setPage(p)}
                    className={`w-8 h-8 flex items-center justify-center ${p === page ? 'bg-primary text-on-primary' : 'hover:bg-surface-container-high text-secondary'} rounded-lg text-sm font-bold`}>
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
              <button className="p-2 hover:bg-surface-container rounded-full" onClick={() => setDrawerOpen(false)}><Icon name="close" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Status */}
              <div className={`p-4 rounded-xl flex items-center gap-3 ${statusColors[selectedRide.status] || 'bg-gray-50'}`}>
                <Icon name={selectedRide.status === 'completed' ? 'check_circle' : 'cancel'} className="text-lg" />
                <div>
                  <div className="font-bold text-sm">{formatStatus(selectedRide.status)}</div>
                  {selectedRide.cancelledBy && <div className="text-xs opacity-70">By {selectedRide.cancelledBy}</div>}
                  {selectedRide.cancelReason && <div className="text-xs opacity-70">Reason: {selectedRide.cancelReason}</div>}
                </div>
              </div>

              {/* Ride Info */}
              <div>
                <h5 className="text-[11px] font-bold text-secondary uppercase tracking-widest mb-3 border-b pb-2">Ride Information</h5>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Ride ID', value: `#${selectedRide.rideNumber}` },
                    { label: 'Booking Time', value: selectedRide.requestedAt ? new Date(selectedRide.requestedAt).toLocaleString('en-IN') : '—' },
                    { label: 'Assigned Time', value: selectedRide.assignedAt ? new Date(selectedRide.assignedAt).toLocaleString('en-IN') : '—' },
                    { label: 'Completed Time', value: selectedRide.completedAt ? new Date(selectedRide.completedAt).toLocaleString('en-IN') : '—' },
                  ].map((item, i) => (
                    <div key={i} className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      <div className="text-[10px] text-secondary uppercase font-bold tracking-wider mb-0.5">{item.label}</div>
                      <div className="text-sm font-bold">{item.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customer */}
              <div>
                <h5 className="text-[11px] font-bold text-secondary uppercase tracking-widest mb-3 border-b pb-2">Customer</h5>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-secondary-container flex items-center justify-center text-sm font-bold">{getInitials(selectedRide.customer?.name)}</div>
                  <div>
                    <div className="font-bold text-sm">{selectedRide.customer?.name}</div>
                    <div className="text-xs text-secondary">{selectedRide.customer?.phone} · {selectedRide.customer?.email}</div>
                  </div>
                </div>
                {selectedRide.rating && (
                  <div className="mt-2 flex items-center gap-1 text-sm"><Icon name="star" className="text-yellow-500 text-[16px]" filled /> Rating: {selectedRide.rating}/5</div>
                )}
              </div>

              {/* Driver */}
              {selectedRide.driver && (
                <div>
                  <h5 className="text-[11px] font-bold text-secondary uppercase tracking-widest mb-3 border-b pb-2">Driver</h5>
        <div className="flex flex-wrap items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">{getInitials(selectedRide.driver?.name)}</div>
                    <div>
                      <div className="font-bold text-sm">{selectedRide.driver?.name}</div>
                      <div className="text-xs text-secondary">{selectedRide.driver?.phone} · {selectedRide.driver?.vehicle?.make} {selectedRide.driver?.vehicle?.model} ({selectedRide.driver?.vehicle?.plateNumber})</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Route */}
              <div>
                <h5 className="text-[11px] font-bold text-secondary uppercase tracking-widest mb-3 border-b pb-2">Route</h5>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-3 h-3 rounded-full bg-primary mt-1 flex-shrink-0" />
                    <div><div className="text-[10px] text-secondary uppercase font-bold">Pickup</div><div className="text-sm font-medium">{selectedRide.originAddress}</div></div>
                  </div>
                  <div className="ml-1.5 border-l-2 border-dashed border-outline-variant h-4" />
                  <div className="flex items-start gap-3">
                    <div className="w-3 h-3 rounded-full border-2 border-primary mt-1 flex-shrink-0" />
                    <div><div className="text-[10px] text-secondary uppercase font-bold">Destination</div><div className="text-sm font-medium">{selectedRide.destAddress}</div></div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <div className="text-[10px] text-secondary uppercase font-bold">Distance</div>
                    <div className="text-sm font-bold">{selectedRide.distance ? `${selectedRide.distance} km` : '—'}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <div className="text-[10px] text-secondary uppercase font-bold">Duration</div>
                    <div className="text-sm font-bold">{selectedRide.duration ? `${selectedRide.duration} min` : '—'}</div>
                  </div>
                </div>
              </div>

              {/* Payment */}
              <div>
                <h5 className="text-[11px] font-bold text-secondary uppercase tracking-widest mb-3 border-b pb-2">Payment</h5>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Payment Method', value: selectedRide.paymentMethod?.toUpperCase() || '—' },
                    { label: 'Payment Status', value: selectedRide.payments?.[0]?.status || '—' },
                    { label: 'Transaction ID', value: selectedRide.payments?.[0]?.transactionId || '—' },
                    { label: 'Final Fare', value: formatCurrency(selectedRide.fareFinal || selectedRide.fareEstimate) },
                  ].map((item, i) => (
                    <div key={i} className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      <div className="text-[10px] text-secondary uppercase font-bold tracking-wider mb-0.5">{item.label}</div>
                      <div className="text-sm font-bold">{item.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Timeline */}
              {selectedRide.rideEvents && selectedRide.rideEvents.length > 0 && (
                <div>
                  <h5 className="text-[11px] font-bold text-secondary uppercase tracking-widest mb-3 border-b pb-2">Timeline</h5>
                  <div className="space-y-0">
                    {selectedRide.rideEvents.map((event, i) => (
                      <div key={i} className="flex gap-3 pb-4 relative">
                        {i < selectedRide.rideEvents.length - 1 && <div className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-outline-variant" />}
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 z-10">
                          <Icon name={event.toStatus === 'completed' ? 'check_circle' : event.toStatus === 'cancelled' ? 'cancel' : 'circle'} className="text-primary text-[14px]" />
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-bold">{formatStatus(event.toStatus || event.status || '')}</div>
                          <div className="text-[11px] text-secondary">by {event.triggeredBy} · {new Date(event.createdAt).toLocaleString('en-IN')}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Manual Entry Dialog */}
      {manualOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setManualOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <h3 className="font-headline-md font-bold">Manual Ride Entry</h3>
                <button onClick={() => setManualOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Customer ID *</label>
                    <input value={manualForm.customerId} onChange={e => setManualForm(f => ({ ...f, customerId: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Driver ID</label>
                    <input value={manualForm.driverId} onChange={e => setManualForm(f => ({ ...f, driverId: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Pickup City</label>
                    <select value={manualForm.originCity} onChange={e => setManualForm(f => ({ ...f, originCity: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                      <option value="">-- Select --</option>
                      {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Drop City</label>
                    <select value={manualForm.destCity} onChange={e => setManualForm(f => ({ ...f, destCity: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                      <option value="">-- Select --</option>
                      {CITIES.map(c => <option key={c} value={c} disabled={c === manualForm.originCity}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Pickup Address *</label>
                  <input value={manualForm.originAddress} onChange={e => setManualForm(f => ({ ...f, originAddress: e.target.value }))}
                    className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Destination Address *</label>
                  <input value={manualForm.destAddress} onChange={e => setManualForm(f => ({ ...f, destAddress: e.target.value }))}
                    className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Distance (km)</label>
                    <input type="number" step="0.1" value={manualForm.distance} onChange={e => setManualForm(f => ({ ...f, distance: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Duration (min)</label>
                    <input type="number" value={manualForm.duration} onChange={e => setManualForm(f => ({ ...f, duration: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Final Fare *</label>
                    <input type="number" step="0.01" value={manualForm.fareFinal} onChange={e => setManualForm(f => ({ ...f, fareFinal: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Payment Method</label>
                    <select value={manualForm.paymentMethod} onChange={e => setManualForm(f => ({ ...f, paymentMethod: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                      <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="wallet">Wallet</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Status</label>
                    <select value={manualForm.status} onChange={e => setManualForm(f => ({ ...f, status: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                      <option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="expired">Expired</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Completed Time</label>
                    <input type="datetime-local" value={manualForm.completedAt} onChange={e => setManualForm(f => ({ ...f, completedAt: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Notes</label>
                  <textarea value={manualForm.notes} onChange={e => setManualForm(f => ({ ...f, notes: e.target.value }))} rows={3}
                    className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
                </div>
              </div>
              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button onClick={() => setManualOpen(false)} className="flex-1 py-2.5 border border-outline-variant rounded-xl text-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleManualSubmit} disabled={manualLoading || !manualForm.customerId || !manualForm.originAddress || !manualForm.destAddress}
                  className="flex-1 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {manualLoading ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
