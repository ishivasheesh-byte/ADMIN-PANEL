import { useState, useEffect, useCallback, useRef } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/PageHeader'
import { formatDateTime } from '../lib/formatDate'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

function formatCurrency(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'RH'
}

export default function RideHistory() {
  const { socket } = useSocket()
  const { addToast } = useToast()
  const [stats, setStats] = useState(null)
  const [rides, setRides] = useState([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 })
  const [page, setPage] = useState(1)
  const [limit] = useState(20)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('completedAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const searchTimer = useRef(null)

  const [filters, setFilters] = useState({ status: '', city: '', dateFrom: '', dateTo: '', customerRating: '' })
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedRide, setSelectedRide] = useState(null)

  const [manualOpen, setManualOpen] = useState(false)
  const [manualForm, setManualForm] = useState({
    customerId: '',
    driverId: '',
    originCity: '',
    destCity: '',
    originAddress: '',
    destAddress: '',
    distance: '',
    duration: '',
    fareFinal: '',
    paymentMethod: 'cash',
    completedAt: '',
    status: 'completed',
    notes: '',
  })
  const [manualLoading, setManualLoading] = useState(false)

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/ride-history/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  const fetchRides = useCallback(
    async (pageNum, search, sort, order, activeFilters, pgLimit) => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          page: pageNum,
          limit: pgLimit || 20,
          sortBy: sort,
          sortOrder: order,
        })
        if (search) params.append('search', search)
        Object.entries(activeFilters).forEach(([k, v]) => {
          if (v) params.append(k, v)
        })
        const { data } = await api.get(`/ride-history?${params.toString()}`)
        if (data.success) {
          setRides(data.data)
          setPagination(data.pagination)
        }
      } catch {
      } finally {
        setLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchRides(page, searchQuery, sortBy, sortOrder, filters, limit)
  }, [page, searchQuery, sortBy, sortOrder, filters, limit, fetchRides])

  useEffect(() => {
    if (!socket) return
    const handler = (event) => {
      if (event && event.table && event.table !== 'rides') return
      fetchRides(page, searchQuery, sortBy, sortOrder, filters, limit)
      fetchStats()
    }
    socket.on('ride:update', handler)
    socket.on('db:change', handler)
    return () => {
      socket.off('ride:update', handler)
      socket.off('db:change', handler)
    }
  }, [socket, page, searchQuery, sortBy, sortOrder, filters, limit, fetchRides, fetchStats])

  const debouncedSearch = useCallback(
    (q) => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = setTimeout(() => {
        setPage(1)
        fetchRides(1, q, sortBy, sortOrder, filters, limit)
      }, 300)
    },
    [sortBy, sortOrder, filters, limit, fetchRides]
  )

  const handleSearchChange = (v) => {
    setSearchQuery(v)
    debouncedSearch(v)
  }

  const openDrawer = async (ride) => {
    try {
      const { data } = await api.get(`/ride-history/${ride.id}`)
      if (data.success) setSelectedRide(data.data)
      else setSelectedRide(ride)
    } catch {
      setSelectedRide(ride)
    }
    setDrawerOpen(true)
  }

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (searchQuery) params.append('search', searchQuery)
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.append(k, v)
      })
      const { data } = await api.get(`/ride-history/export?${params.toString()}`, {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `ride_history_${new Date().toISOString().slice(0, 10)}.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      addToast('Ride history exported successfully', 'success')
    } catch {
      addToast('Failed to export history', 'error')
    }
  }

  const handleManualSubmit = async () => {
    setManualLoading(true)
    try {
      await api.post('/ride-history/manual-entry', manualForm)
      setManualOpen(false)
      setManualForm({
        customerId: '',
        driverId: '',
        originCity: '',
        destCity: '',
        originAddress: '',
        destAddress: '',
        distance: '',
        duration: '',
        fareFinal: '',
        paymentMethod: 'cash',
        completedAt: '',
        status: 'completed',
        notes: '',
      })
      addToast('Manual trip entry logged successfully', 'success')
      fetchRides(page, searchQuery, sortBy, sortOrder, filters, limit)
      fetchStats()
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to create manual entry', 'error')
    } finally {
      setManualLoading(false)
    }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Ride History & Audit"
        description="Historical archive of completed and cancelled trips, fare breakdowns, and customer ratings."
        icon="history"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="download" size={17} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="add" size={17} />
              <span>Manual Entry</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Completed Rides"
          value={stats?.totalCompleted?.toLocaleString('en-IN') ?? '—'}
          sub="All-time fulfilled trips"
          icon="check_circle"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Total count of successfully completed rides archived across the platform."
        />
        <StatCard
          label="Total Revenue"
          value={formatCurrency(stats?.totalRevenue)}
          sub="Cumulative gross ride fare"
          icon="payments"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          info="Sum of all final fares collected from completed passenger journeys."
        />
        <StatCard
          label="Average Trip Fare"
          value={formatCurrency(stats?.avgFare)}
          sub="Mean fare per completed ride"
          icon="calculate"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          info="Average fare value calculated across all recorded completed trips."
        />
        <StatCard
          label="Cancellation Rate"
          value={stats?.cancellationRate ? `${stats.cancellationRate}%` : '—'}
          sub="Cancelled vs total booked"
          icon="cancel"
          iconBg="bg-red-500/10 text-red-600 dark:text-red-400"
          info="Percentage of bookings that ended in cancellation by customer or driver."
        />
      </div>

      {/* Search & Filter Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        placeholder="Search by Trip ID, customer, driver, address..."
        filters={
          <>
            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={filters.city}
              onChange={(e) => setFilters((prev) => ({ ...prev, city: e.target.value }))}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="">All Cities</option>
              <option value="Delhi">Delhi</option>
              <option value="Ghaziabad">Ghaziabad</option>
              <option value="Faridabad">Faridabad</option>
              <option value="Gurgaon">Gurgaon</option>
              <option value="Noida">Noida</option>
              <option value="Greater Noida">Greater Noida</option>
            </select>
          </>
        }
      />

      {/* Table Card */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={10} cols={8} />
          ) : rides.length === 0 ? (
            <EmptyState
              icon="history"
              title="No ride history records found"
              description="No past trips match your current filter parameters."
              actionText={searchQuery || filters.status || filters.city ? 'Clear Filters' : null}
              onAction={() => {
                setSearchQuery('')
                setFilters({ status: '', city: '', dateFrom: '', dateTo: '', customerRating: '' })
                setPage(1)
                fetchRides(1, '', sortBy, sortOrder, {}, limit)
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Trip ID</th>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Driver</th>
                  <th className="px-5 py-3.5">Route</th>
                  <th className="px-5 py-3.5">Fare</th>
                  <th className="px-5 py-3.5">Rating</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Completed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {rides.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openDrawer(r)}
                    className="hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5 font-mono font-bold text-on-surface whitespace-nowrap">
                      <span>#{r.rideNumber || `RK-${String(r.id).slice(-4)}`}</span>
                      {r.hasSos && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-600 text-white">
                          SOS
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center font-bold text-[10px] text-secondary shrink-0">
                          {getInitials(r.customer?.name)}
                        </div>
                        <span className="font-bold text-on-surface truncate max-w-[120px]">
                          {r.customer?.name || 'Customer'}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-purple-500/10 flex items-center justify-center font-bold text-[10px] text-purple-600 shrink-0">
                          {getInitials(r.driver?.name)}
                        </div>
                        <span className="text-secondary truncate max-w-[120px]">
                          {r.driver?.name || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-secondary max-w-[200px] truncate">
                      <span className="truncate block">
                        {r.pickupAddress || r.originAddress || '—'} → {r.dropAddress || r.destAddress || '—'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-on-surface whitespace-nowrap">
                      {formatCurrency(r.fareFinal || r.estimatedFare || 0)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {r.rating ? (
                        <span className="inline-flex items-center gap-1 font-bold text-on-surface">
                          <Icon name="star" size={14} className="text-amber-500" />
                          {Number(r.rating).toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-secondary/60">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap text-secondary text-[11px]">
                      {r.completedAt ? formatDateTime(new Date(r.completedAt)) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && pagination.total > 0 && (
          <div className="px-5 py-3.5 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary">
            <span>
              Showing <strong className="text-on-surface">{showStart}</strong> to{' '}
              <strong className="text-on-surface">{showEnd}</strong> of{' '}
              <strong className="text-on-surface">{pagination.total?.toLocaleString('en-IN')}</strong> trips
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_left" size={16} />
              </button>
              <span className="px-3 py-1 font-semibold text-on-surface">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_right" size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Ride Details Drawer */}
      {drawerOpen && selectedRide && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-full max-w-md h-full bg-surface border-l border-outline-variant shadow-2xl flex flex-col z-10">
            <div className="p-5 border-b border-outline-variant/70 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-on-surface">
                  Trip #{selectedRide.rideNumber || selectedRide.id}
                </h3>
                <p className="text-xs text-secondary">Trip summary and financial audit</p>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
              <div className="flex items-center justify-between bg-surface-container-low p-4 rounded-xl border border-outline-variant/60">
                <div>
                  <span className="text-[10px] text-secondary uppercase font-bold">Final Fare</span>
                  <p className="text-xl font-bold text-on-surface">
                    {formatCurrency(selectedRide.fareFinal || selectedRide.estimatedFare || 0)}
                  </p>
                </div>
                <StatusBadge status={selectedRide.status} />
              </div>

              <div className="space-y-3">
                <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Trip Participants</h5>
                <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-3">
                  <div className="flex justify-between">
                    <span className="text-secondary">Customer:</span>
                    <span className="font-bold text-on-surface">{selectedRide.customer?.name || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-secondary">Driver:</span>
                    <span className="font-bold text-on-surface">{selectedRide.driver?.name || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-secondary">Payment Method:</span>
                    <span className="font-semibold text-on-surface uppercase">{selectedRide.paymentMethod || 'Cash'}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Route Details</h5>
                <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-3">
                  <div>
                    <span className="text-[10px] text-secondary font-bold uppercase">Pickup</span>
                    <p className="font-medium text-on-surface mt-0.5">
                      {selectedRide.pickupAddress || selectedRide.originAddress || '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-secondary font-bold uppercase">Destination</span>
                    <p className="font-medium text-on-surface mt-0.5">
                      {selectedRide.dropAddress || selectedRide.destAddress || '—'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Entry Modal */}
      {manualOpen && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="text-base font-bold text-on-surface">Add Manual Trip Record</h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-secondary mb-1">Customer ID *</label>
                  <input
                    type="text"
                    value={manualForm.customerId}
                    onChange={(e) => setManualForm((f) => ({ ...f, customerId: e.target.value }))}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    placeholder="User ID"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary mb-1">Driver ID *</label>
                  <input
                    type="text"
                    value={manualForm.driverId}
                    onChange={(e) => setManualForm((f) => ({ ...f, driverId: e.target.value }))}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    placeholder="Driver ID"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-secondary mb-1">Pickup Address</label>
                <input
                  type="text"
                  value={manualForm.originAddress}
                  onChange={(e) => setManualForm((f) => ({ ...f, originAddress: e.target.value }))}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-secondary mb-1">Destination Address</label>
                <input
                  type="text"
                  value={manualForm.destAddress}
                  onChange={(e) => setManualForm((f) => ({ ...f, destAddress: e.target.value }))}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-secondary mb-1">Final Fare (₹)</label>
                  <input
                    type="number"
                    value={manualForm.fareFinal}
                    onChange={(e) => setManualForm((f) => ({ ...f, fareFinal: e.target.value }))}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary mb-1">Payment Method</label>
                  <select
                    value={manualForm.paymentMethod}
                    onChange={(e) => setManualForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="wallet">Wallet</option>
                    <option value="card">Card</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={manualLoading || !manualForm.customerId || !manualForm.driverId}
                onClick={handleManualSubmit}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40"
              >
                {manualLoading ? 'Saving...' : 'Save Trip Entry'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
