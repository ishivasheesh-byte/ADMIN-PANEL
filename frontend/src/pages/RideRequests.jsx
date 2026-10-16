import { useState, useEffect, useCallback, useRef } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
import { formatTime } from '../lib/formatDate'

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
  if (seconds < 60) return `${seconds}s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}

function formatCurrency(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'RR'
}

export default function RideRequests() {
  const { socket } = useSocket()
  const { addToast } = useToast()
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

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedRide, setSelectedRide] = useState(null)
  const [rideTimeline, setRideTimeline] = useState([])

  const [dispatchOpen, setDispatchOpen] = useState(false)
  const [dispatchRide, setDispatchRide] = useState(null)
  const [nearbyDrivers, setNearbyDrivers] = useState([])
  const [nearbyLoading, setNearbyLoading] = useState(false)
  const [selectedDriverId, setSelectedDriverId] = useState(null)
  const [assignLoading, setAssignLoading] = useState(false)
  const [fleetSource, setFleetSource] = useState('nearby')

  const fetchRequests = useCallback(
    async (pageNum, search, tab, sort, order, silent = false) => {
      if (!silent) setLoading(true)
      try {
        const params = new URLSearchParams({
          page: pageNum,
          limit: 10,
          sortBy: sort,
          sortOrder: order,
        })
        if (tab) params.append('tab', tab)
        if (search) params.append('search', search)
        const { data } = await api.get(`/rides/requests?${params.toString()}`)
        if (data.success) {
          setRequests(data.data)
          setPagination(data.pagination)
        }
      } catch {
      } finally {
        if (!silent) setLoading(false)
      }
    },
    []
  )

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/rides/requests/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder)
  }, [page, activeTab, sortBy, sortOrder, fetchRequests])

  useEffect(() => {
    const iv = setInterval(() => {
      fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder, true)
      fetchStats()
    }, 12000)
    return () => clearInterval(iv)
  }, [page, searchQuery, activeTab, sortBy, sortOrder, fetchRequests, fetchStats])

  useEffect(() => {
    if (!socket) return
    const handler = (event) => {
      if (event && event.table && event.table !== 'rides') return
      fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder, true)
      fetchStats()
    }
    socket.on('ride:update', handler)
    socket.on('db:change', handler)
    return () => {
      socket.off('ride:update', handler)
      socket.off('db:change', handler)
    }
  }, [socket, page, searchQuery, activeTab, sortBy, sortOrder, fetchRequests, fetchStats])

  const debouncedSearch = useCallback(
    (q) => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = setTimeout(() => {
        setPage(1)
        fetchRequests(1, q, activeTab, sortBy, sortOrder)
      }, 300)
    },
    [activeTab, sortBy, sortOrder, fetchRequests]
  )

  const handleSearchChange = (v) => {
    setSearchQuery(v)
    debouncedSearch(v)
  }

  const openDrawer = async (ride) => {
    try {
      const { data } = await api.get(`/rides/${ride.id}`)
      if (data.success) setSelectedRide(data.data)
      else setSelectedRide(ride)
    } catch {
      setSelectedRide(ride)
    }
    try {
      const { data } = await api.get(`/rides/${ride.id}/timeline`)
      if (data.success) setRideTimeline(data.data.timeline)
    } catch {
      setRideTimeline([])
    }
    setDrawerOpen(true)
  }

  const loadDriversForDispatch = async (ride, source = 'nearby') => {
    setNearbyLoading(true)
    setSelectedDriverId(null)
    setFleetSource(source)
    try {
      if (source === 'nearby' && (ride.originLat || ride.pickupLat) && (ride.originLng || ride.pickupLng)) {
        const lat = ride.originLat || ride.pickupLat
        const lng = ride.originLng || ride.pickupLng
        const { data } = await api.get(
          `/tracking/drivers/nearby?lat=${lat}&lng=${lng}&radiusKm=15&customerId=${ride.customerId || ''}`
        )
        const driversList = data.data?.drivers || data.data || []
        if (driversList.length > 0) {
          setNearbyDrivers(driversList)
          return
        }
        // If nearby returned 0, fallback to online fleet
        setFleetSource('online')
      }
      const { data } = await api.get('/drivers?status=online&available=true&limit=30')
      setNearbyDrivers(data.data || [])
    } catch {
      try {
        const { data } = await api.get('/drivers?status=online&available=true&limit=30')
        setNearbyDrivers(data.data || [])
      } catch {
        setNearbyDrivers([])
      }
    } finally {
      setNearbyLoading(false)
    }
  }

  const openDispatch = async (ride) => {
    setDispatchRide(ride)
    setDispatchOpen(true)
    await loadDriversForDispatch(ride, 'nearby')
  }

  const handleAssignDriver = async () => {
    if (!selectedDriverId || !dispatchRide || assignLoading) return

    // Gender check to provide immediate helpful feedback
    const chosenDriver = nearbyDrivers.find((d) => d.id === selectedDriverId)
    const driverGender = (chosenDriver?.gender || '').toLowerCase()
    const customerGender = (dispatchRide.customerGender || dispatchRide.customer?.gender || '').toLowerCase()
    if (driverGender === 'female' && customerGender && customerGender !== 'female') {
      addToast({
        type: 'system_alert',
        title: 'Safety Policy Restriction',
        message: `Female driver "${chosenDriver.name}" can only be assigned to female passengers.`,
      })
      return
    }

    setAssignLoading(true)
    try {
      await api.post(`/rides/${dispatchRide.id}/assign-driver`, { driverId: selectedDriverId })
      addToast({
        type: 'ride_accepted',
        title: 'Driver Dispatched',
        message: `Assigned ${chosenDriver?.name || 'driver'} to Ride #${dispatchRide.rideNumber || dispatchRide.id}.`,
      })
      setDispatchOpen(false)
      fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder)
      fetchStats()
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Dispatch Failed',
        message: err.response?.data?.message || 'Failed to assign driver',
      })
    } finally {
      setAssignLoading(false)
    }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  const tabs = [
    { key: 'active', label: 'Active Queue' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'cancelled', label: 'Cancelled / Expired' },
  ]

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        title="Ride Requests Queue"
        description="Real-time incoming trip requests, automated and manual driver dispatch, and demand tracking."
        icon="hail"
        actions={
          <button
            type="button"
            onClick={() => fetchRequests(page, searchQuery, activeTab, sortBy, sortOrder)}
            className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <Icon name="refresh" size={17} />
            <span>Refresh Queue</span>
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Pending Dispatch"
          value={stats?.pendingCount ?? '—'}
          sub="Requests awaiting driver assignment"
          icon="hail"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          live={true}
          info="Current number of customer ride requests waiting for an available driver."
        />
        <StatCard
          label="Avg Acceptance Time"
          value={stats?.avgAcceptanceTime != null ? formatDuration(stats.avgAcceptanceTime) : '—'}
          sub="Time to match and accept"
          icon="timer"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          info="Average time in seconds from booking submission to driver acceptance."
        />
        <StatCard
          label="Peak Demand Level"
          value={stats?.peakDemand || 'Normal'}
          sub="Ratio of requests to online fleet"
          icon="trending_up"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Live platform demand level based on online driver density vs pending requests."
        />
        <StatCard
          label="Estimated Revenue"
          value={formatCurrency(stats?.estimatedRevenue)}
          sub="Potential fare in current queue"
          icon="payments"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Sum of estimated fares for currently active, uncompleted requests."
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-outline-variant/60">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key)
              setPage(1)
            }}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center gap-2 ${
              activeTab === tab.key
                ? 'border-primary text-primary'
                : 'border-transparent text-secondary hover:text-on-surface'
            }`}
          >
            <span>{tab.label}</span>
            {tab.key === 'active' && stats?.pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 text-[10px] font-bold">
                {stats.pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Search & Sort Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        placeholder="Search by Request ID, customer, pickup, drop..."
        filters={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-secondary font-medium">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="requestedAt">Time Requested</option>
              <option value="fare">Estimated Fare</option>
              <option value="distance">Distance</option>
            </select>
            <button
              type="button"
              onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              className="p-2 rounded-xl border border-outline-variant text-secondary hover:text-on-surface hover:bg-surface-container"
              title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            >
              <Icon name={sortOrder === 'asc' ? 'arrow_upward' : 'arrow_downward'} size={16} />
            </button>
          </div>
        }
      />

      {/* Table Card */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={8} cols={7} />
          ) : requests.length === 0 ? (
            <EmptyState
              icon="hail"
              title="No ride requests found"
              description="No incoming bookings match the selected queue filter or query."
              actionText={searchQuery ? 'Clear Search' : null}
              onAction={() => {
                setSearchQuery('')
                setPage(1)
                fetchRequests(1, '', activeTab, sortBy, sortOrder)
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Trip ID</th>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Pickup → Drop</th>
                  <th className="px-5 py-3.5">Est. Fare</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Requested</th>
                  <th className="px-5 py-3.5 text-right">Dispatch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {requests.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openDrawer(r)}
                    className="hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5 table-id text-on-surface whitespace-nowrap">
                      <span>#{r.rideNumber || `RK-${String(r.id).slice(-4)}`}</span>
                      {r.rideType === 'female_safe' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300">
                          FEMALE SAFE
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center font-bold text-[10px] text-secondary shrink-0">
                          {getInitials(r.customer?.name)}
                        </div>
                        <div>
                          <p className="font-bold text-on-surface">{r.customer?.name || 'Customer'}</p>
                          <p className="font-mono text-[10px] text-secondary">{r.customer?.phone || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-secondary max-w-[220px]">
                      <p className="truncate font-medium text-on-surface">
                        {r.pickupAddress || r.originAddress || '—'}
                      </p>
                      <p className="truncate text-[10px] text-secondary mt-0.5">
                        → {r.dropAddress || r.destAddress || '—'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-on-surface whitespace-nowrap">
                      {formatCurrency(r.estimatedFare || r.fareEstimate || 0)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3.5 text-secondary whitespace-nowrap text-[11px]">
                      {timeAgo(r.createdAt || r.requestedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {['requested', 'searching', 'pending', 'driver_assigned', 'accepted'].includes(r.status) ? (
                          <button
                            type="button"
                            onClick={() => openDispatch(r)}
                            className="app-button app-button-primary px-3 py-1 text-[11px] font-bold rounded-lg shadow-soft flex items-center gap-1"
                          >
                            <Icon name="near_me" size={14} />
                            <span>{r.driverId ? 'Reassign' : 'Assign'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openDrawer(r)}
                            className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container"
                          >
                            <Icon name="visibility" size={18} />
                          </button>
                        )}
                      </div>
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
              <strong className="text-on-surface">{pagination.total?.toLocaleString('en-IN')}</strong> requests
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

      {/* Manual Dispatch Modal */}
      {dispatchOpen && dispatchRide && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface">Manual Driver Dispatch</h3>
                <p className="text-xs text-secondary">
                  Trip #{dispatchRide.rideNumber || dispatchRide.id} • Customer: {dispatchRide.customerName || dispatchRide.customer?.name || dispatchRide.customerPhone || 'Guest'}
                  {(dispatchRide.customerGender || dispatchRide.customer?.gender) && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] bg-surface-container font-semibold uppercase text-secondary">
                      {dispatchRide.customerGender || dispatchRide.customer?.gender}
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispatchOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Fleet Source Toggle */}
            <div className="flex items-center gap-1.5 p-1 bg-surface-container-low rounded-xl text-xs border border-outline-variant/60">
              <button
                type="button"
                onClick={() => loadDriversForDispatch(dispatchRide, 'nearby')}
                className={`flex-1 py-1.5 px-3 rounded-lg font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  fleetSource === 'nearby'
                    ? 'bg-surface text-on-surface shadow-soft'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="near_me" size={15} />
                <span>Nearby (GPS 15km)</span>
              </button>
              <button
                type="button"
                onClick={() => loadDriversForDispatch(dispatchRide, 'online')}
                className={`flex-1 py-1.5 px-3 rounded-lg font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  fleetSource === 'online'
                    ? 'bg-surface text-on-surface shadow-soft'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="groups" size={15} />
                <span>All Online Fleet</span>
              </button>
            </div>

            {nearbyLoading ? (
              <div className="py-12 flex items-center justify-center flex-1">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            ) : nearbyDrivers.length === 0 ? (
              <div className="py-8 text-center text-xs text-secondary space-y-2 flex-1 flex flex-col items-center justify-center">
                <Icon name="person_search" size={28} className="text-secondary/50" />
                <p>No available drivers found {fleetSource === 'nearby' ? 'within 15km radius' : 'online right now'}.</p>
                {fleetSource === 'nearby' && (
                  <button
                    type="button"
                    onClick={() => loadDriversForDispatch(dispatchRide, 'online')}
                    className="text-xs text-primary font-semibold hover:underline"
                  >
                    Search all online drivers instead
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar pr-1 flex-1">
                {nearbyDrivers.map((driver) => {
                  const driverGender = (driver.gender || '').toLowerCase()
                  const custGender = (dispatchRide.customerGender || dispatchRide.customer?.gender || '').toLowerCase()
                  const isRestricted = driverGender === 'female' && custGender && custGender !== 'female'

                  return (
                    <div
                      key={driver.id}
                      onClick={() => !isRestricted && setSelectedDriverId(driver.id)}
                      className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                        isRestricted
                          ? 'opacity-60 border-outline-variant/40 bg-surface-container/20 cursor-not-allowed'
                          : selectedDriverId === driver.id
                          ? 'border-primary bg-primary-container/20 ring-2 ring-primary/20 cursor-pointer'
                          : 'border-outline-variant/60 bg-surface-container-low hover:border-outline-variant cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <div className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center font-bold text-xs text-secondary shrink-0">
                          {getInitials(driver.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold text-on-surface truncate">{driver.name}</p>
                            {driver.gender && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-container text-secondary capitalize">
                                {driver.gender}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-secondary truncate mt-0.5">
                            {driver.distance != null ? `${Number(driver.distance).toFixed(1)} km away` : 'Online'} • {driver.phone}
                          </p>
                          {(driver.vehicle?.model || driver.vehicleModel) && (
                            <p className="text-[10px] text-secondary font-mono mt-0.5">
                              {driver.vehicle?.model || driver.vehicleModel} • {driver.vehicle?.plateNumber || driver.vehiclePlateNumber || 'No Plate'}
                              {(driver.vehicle?.vehicleType || driver.vehicleType) && ` • ${driver.vehicle?.vehicleType || driver.vehicleType}`}
                            </p>
                          )}
                          {isRestricted && (
                            <p className="text-[10px] text-red-500 font-semibold mt-0.5">
                              Safety Policy: Female drivers exclusively serve female passengers.
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-bold text-amber-500 flex items-center gap-0.5 justify-end">
                          {Number(driver.avgRating || 5).toFixed(1)} ★
                        </span>
                        <span className="text-[10px] text-secondary block mt-1">
                          {driver.distance != null ? `${Number(driver.distance).toFixed(1)} km` : 'Fleet'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setDispatchOpen(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedDriverId || assignLoading}
                onClick={handleAssignDriver}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft disabled:opacity-40 flex items-center gap-1.5"
              >
                {assignLoading && <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                <span>{assignLoading ? 'Assigning...' : 'Dispatch Selected Driver'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Details Drawer */}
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
                <p className="text-xs text-secondary">Booking inspection and status</p>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
              <div className="flex items-center justify-between bg-surface-container-low p-4 rounded-xl border border-outline-variant/60">
                <div>
                  <span className="text-[10px] text-secondary uppercase font-bold">Fare Estimate</span>
                  <p className="text-xl font-bold text-on-surface">
                    {formatCurrency(selectedRide.estimatedFare || selectedRide.fareEstimate || 0)}
                  </p>
                </div>
                <StatusBadge status={selectedRide.status} />
              </div>

              {/* Customer Info Card */}
              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-2">
                <span className="text-[10px] text-secondary font-bold uppercase block">Customer Details</span>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-on-surface">
                      {selectedRide.customerName || selectedRide.customer?.name || selectedRide.customerPhone || 'Guest'}
                    </p>
                    <p className="text-[11px] text-secondary mt-0.5">
                      {selectedRide.customerPhone || selectedRide.customer?.phone || 'No phone'}
                    </p>
                  </div>
                  {selectedRide.customerRating && (
                    <span className="text-xs font-bold text-amber-500">
                      {Number(selectedRide.customerRating).toFixed(1)} ★
                    </span>
                  )}
                </div>
              </div>

              {/* Driver Info Card if assigned */}
              {(selectedRide.driverId || selectedRide.driver) && (
                <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-2">
                  <span className="text-[10px] text-secondary font-bold uppercase block">Assigned Driver</span>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-on-surface">
                        {selectedRide.driverName || selectedRide.driver?.name || `Driver #${selectedRide.driverId}`}
                      </p>
                      <p className="text-[11px] text-secondary mt-0.5">
                        {selectedRide.driverPhone || selectedRide.driver?.phone || '—'}
                      </p>
                      {(selectedRide.vehicleModel || selectedRide.driver?.vehicle?.model) && (
                        <p className="text-[10px] font-mono text-secondary mt-0.5">
                          {selectedRide.vehicleModel || selectedRide.driver?.vehicle?.model} • {selectedRide.vehiclePlateNumber || selectedRide.plateNumber || selectedRide.driver?.vehicle?.plateNumber || 'No Plate'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Trip Route */}
              <div className="space-y-3">
                <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Trip Route</h5>
                <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                    <div>
                      <span className="text-[10px] text-secondary font-bold uppercase">Pickup Location</span>
                      <p className="font-medium text-on-surface mt-0.5">
                        {selectedRide.pickupAddress || selectedRide.originAddress || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1 shrink-0" />
                    <div>
                      <span className="text-[10px] text-secondary font-bold uppercase">Destination</span>
                      <p className="font-medium text-on-surface mt-0.5">
                        {selectedRide.dropAddress || selectedRide.destAddress || '—'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {rideTimeline.length > 0 && (
                <div className="space-y-3">
                  <h5 className="font-bold text-secondary uppercase tracking-wider text-[10px]">Timeline</h5>
                  <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-3">
                    {rideTimeline.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-3">
                        <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                        <div>
                          <p className="font-semibold text-on-surface capitalize">{item.event || item.status}</p>
                          <p className="text-[10px] text-secondary">{formatTime(new Date(item.timestamp))}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Action Bar */}
            {['requested', 'pending', 'searching', 'driver_assigned', 'accepted'].includes(selectedRide.status) && (
              <div className="p-4 border-t border-outline-variant/60 bg-surface-container-low/50">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    openDispatch(selectedRide)
                  }}
                  className="w-full app-button app-button-primary py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-soft"
                >
                  <Icon name="local_taxi" size={16} />
                  <span>{selectedRide.driverId ? 'Reassign Driver' : 'Manual Dispatch Driver'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
