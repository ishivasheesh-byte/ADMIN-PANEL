import { useState, useEffect, useCallback, useRef } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import StatusBadge from '../components/StatusBadge'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'DR'
}

export default function Drivers() {
  const { socket } = useSocket()
  const { addToast } = useToast()
  const [drivers, setDrivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const [searchQuery, setSearchQuery] = useState('')
  const [cityFilter, setCityFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [stats, setStats] = useState(null)
  const searchTimer = useRef(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedDriver, setSelectedDriver] = useState(null)

  const [suspendDialog, setSuspendDialog] = useState({ open: false, driver: null })
  const [suspendLoading, setSuspendLoading] = useState(false)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [addStep, setAddStep] = useState(0)
  const [addLoading, setAddLoading] = useState(false)
  const [addError, setAddError] = useState('')
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    region: 'Delhi NCR',
    city: '',
    gender: 'female',
    vehicleMake: '',
    vehicleModel: '',
    vehicleYear: '',
    vehicleColor: '',
    vehiclePlate: '',
    vehicleType: 'bike',
  })
  const ALLOWED_CITIES = ['Delhi', 'Ghaziabad', 'Faridabad', 'Gurgaon', 'Noida', 'Greater Noida']
  const [citySearch, setCitySearch] = useState('')
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false)

  const fetchDrivers = useCallback(async (pageNum, search, city, status, silent = false) => {
    if (!silent) setLoading(true)
    if (!silent) setError(null)
    try {
      const params = new URLSearchParams({ page: pageNum, limit: 10 })
      if (search) params.append('search', search)
      if (city) params.append('city', city)
      if (status === 'verified') params.append('isVerified', 'true')
      else if (status === 'pending') params.append('isVerified', 'false')
      else if (status === 'suspended') params.append('status', 'suspended')
      const res = await api.get(`/drivers?${params.toString()}`)
      setDrivers(res.data.data)
      setPagination(res.data.pagination)
    } catch {
      if (!silent) setError('Unable to load drivers.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get('/drivers/stats')
      setStats(res.data.data)
    } catch {}
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchDrivers(page, searchQuery, cityFilter, statusFilter)
  }, [page, fetchDrivers])

  useEffect(() => {
    const iv = setInterval(() => {
      fetchDrivers(page, searchQuery, cityFilter, statusFilter, true)
      fetchStats()
    }, 15000)
    return () => clearInterval(iv)
  }, [page, searchQuery, cityFilter, statusFilter, fetchDrivers, fetchStats])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['drivers', 'vehicles', 'driver_documents', 'driver_wallets'].includes(event.table)) return
      fetchDrivers(page, searchQuery, cityFilter, statusFilter, true)
      fetchStats()
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, page, searchQuery, cityFilter, statusFilter, fetchDrivers, fetchStats])

  const debouncedSearch = useCallback(
    (q) => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = setTimeout(() => {
        setPage(1)
        fetchDrivers(1, q, cityFilter, statusFilter)
      }, 300)
    },
    [cityFilter, statusFilter, fetchDrivers]
  )

  const handleSearchChange = (v) => {
    setSearchQuery(v)
    debouncedSearch(v)
  }

  const handleFilterChange = (setter) => (e) => {
    setter(e.target.value)
    setPage(1)
    const newCity = setter === setCityFilter ? e.target.value : cityFilter
    const newStatus = setter === setStatusFilter ? e.target.value : statusFilter
    fetchDrivers(1, searchQuery, newCity, newStatus)
  }

  const openDrawer = async (driver) => {
    try {
      const res = await api.get(`/drivers/${driver.id}`)
      setSelectedDriver(res.data.data)
    } catch {
      setSelectedDriver(driver)
    }
    setDrawerOpen(true)
  }

  const openSuspendDialog = (driver) => {
    setSuspendDialog({ open: true, driver })
  }

  const handleConfirmSuspend = async () => {
    if (!suspendDialog.driver) return
    setSuspendLoading(true)
    try {
      await api.patch(`/drivers/${suspendDialog.driver.id}/status`, { status: 'suspended' })
      setSuspendDialog({ open: false, driver: null })
      addToast('Driver partner suspended successfully', 'info')
      fetchDrivers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
      if (selectedDriver?.id === suspendDialog.driver.id) {
        setSelectedDriver((prev) => ({ ...prev, status: 'suspended' }))
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to suspend driver', 'error')
    } finally {
      setSuspendLoading(false)
    }
  }

  const handleActivate = async (driver) => {
    try {
      await api.patch(`/drivers/${driver.id}/status`, { status: 'active' })
      addToast('Driver partner activated successfully', 'success')
      fetchDrivers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
      if (selectedDriver?.id === driver.id) {
        setSelectedDriver((prev) => ({ ...prev, status: 'active' }))
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to activate driver', 'error')
    }
  }

  const handleExport = async () => {
    try {
      const res = await api.get('/drivers/export', { responseType: 'blob' })
      const blob = new Blob([res.data], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `drivers_${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      addToast('Driver roster exported successfully', 'success')
    } catch {
      addToast('Failed to export driver records', 'error')
    }
  }

  const handleAddChange = (e) => {
    const { name, value } = e.target
    setAddForm((prev) => ({ ...prev, [name]: value }))
    setAddError('')
  }

  const handleAddDriver = async () => {
    const required = ['name', 'email', 'phone', 'password', 'city']
    const missing = required.find((k) => !addForm[k].trim())
    if (missing) {
      setAddError(`${missing.charAt(0).toUpperCase() + missing.slice(1)} is required.`)
      return
    }
    if (!ALLOWED_CITIES.includes(addForm.city)) {
      setAddError('Please select a valid city from the list.')
      return
    }
    setAddLoading(true)
    setAddError('')
    try {
      const payload = {
        name: addForm.name.trim(),
        email: addForm.email.trim(),
        phone: addForm.phone.trim(),
        password: addForm.password,
        region: 'Delhi NCR',
        city: addForm.city,
        gender: addForm.gender,
      }
      if (addForm.vehicleMake.trim()) {
        payload.vehicleMake = addForm.vehicleMake.trim()
        payload.vehicleModel = addForm.vehicleModel.trim() || 'Unknown'
        payload.vehicleType = addForm.vehicleType
        if (addForm.vehicleColor.trim()) payload.vehicleColor = addForm.vehicleColor.trim()
        if (addForm.vehiclePlate.trim()) payload.vehiclePlate = addForm.vehiclePlate.trim()
        if (addForm.vehicleYear) payload.vehicleYear = parseInt(addForm.vehicleYear)
      }
      await api.post('/drivers', payload)
      setAddModalOpen(false)
      setAddForm({
        name: '',
        email: '',
        phone: '',
        password: '',
        region: 'Delhi NCR',
        city: '',
        gender: 'female',
        vehicleMake: '',
        vehicleModel: '',
        vehicleYear: '',
        vehicleColor: '',
        vehiclePlate: '',
        vehicleType: 'bike',
      })
      setCitySearch('')
      setAddStep(0)
      addToast('Driver partner registered successfully', 'success')
      fetchDrivers(1, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      setAddError(err.response?.data?.message || 'Failed to create driver')
    } finally {
      setAddLoading(false)
    }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total === 0 ? 0 : (page - 1) * 10 + 1
  const showEnd = Math.min(page * 10, pagination.total)

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Driver Management"
        description="Oversee partner registrations, availability, documentation status, and vehicle verification."
        icon="female"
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
              onClick={() => setAddModalOpen(true)}
              className="app-button app-button-primary px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-soft"
            >
              <Icon name="person_add" size={17} />
              <span>Add Driver</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Total Drivers"
          value={stats?.totalDrivers?.toLocaleString('en-IN') || '—'}
          sub="Cumulative registered driver partners"
          icon="groups"
          iconBg="bg-surface-container text-secondary"
          info="Total number of registered drivers on the platform across all statuses."
        />
        <StatCard
          label="Active Now"
          value={stats?.activeNow?.toLocaleString('en-IN') || '—'}
          sub="Drivers online and ready for rides"
          icon="sensors"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          live={true}
          info="Drivers currently marked online in the driver application."
        />
        <StatCard
          label="Online Rate"
          value={stats?.onlineRate ? `${stats.onlineRate}%` : '—'}
          sub="Availability of total fleet"
          icon="speed"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          info="Percentage of registered drivers who are currently online and available."
        />
        <StatCard
          label="Average Rating"
          value={stats?.averageRating ? `${Number(stats.averageRating).toFixed(2)} ★` : '—'}
          sub="Completed ride customer score"
          icon="star"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Average feedback score across all completed trips (out of 5)."
        />
      </div>

      {/* Search & Filter Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        placeholder="Search by name, ID, phone..."
        filters={
          <>
            <select
              value={statusFilter}
              onChange={handleFilterChange(setStatusFilter)}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
            </select>
            <select
              value={cityFilter}
              onChange={handleFilterChange(setCityFilter)}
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
            <TableSkeleton rows={8} cols={7} />
          ) : drivers.length === 0 ? (
            <EmptyState
              icon="female"
              title="No drivers found"
              description="No driver partners match the specified search or filter criteria."
              actionText={searchQuery || statusFilter || cityFilter ? 'Clear Filters' : null}
              onAction={() => {
                setSearchQuery('')
                setStatusFilter('')
                setCityFilter('')
                setPage(1)
                fetchDrivers(1, '', '', '')
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Driver</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">City</th>
                  <th className="px-5 py-3.5">Vehicle</th>
                  <th className="px-5 py-3.5">Rating</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {drivers.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => openDrawer(d)}
                    className="hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center font-bold text-xs text-secondary shrink-0 overflow-hidden">
                          {d.avatarUrl ? (
                            <img src={d.avatarUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            getInitials(d.name)
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-on-surface">{d.name}</p>
                          <p className="table-id text-secondary mt-0.5">{d.driverCode || `DRV-${d.id}`}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono text-secondary">
                      {d.phone || '—'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary">
                      {d.city || '—'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-semibold text-on-surface">
                        {d.vehicle?.make ? `${d.vehicle.make} ${d.vehicle.model || ''}` : 'No vehicle'}
                      </p>
                      <p className="font-mono text-[10px] text-secondary">
                        {d.vehicle?.plateNumber || '—'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-bold text-on-surface">
                        <Icon name="star" size={14} className="text-amber-500" />
                        {Number(d.avgRating || 0).toFixed(1)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDrawer(d)}
                          title="View Driver Details"
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                        >
                          <Icon name="visibility" size={18} />
                        </button>
                        {d.status === 'suspended' ? (
                          <button
                            type="button"
                            onClick={() => handleActivate(d)}
                            title="Reactivate Driver"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                          >
                            <Icon name="check_circle" size={18} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openSuspendDialog(d)}
                            title="Suspend Driver"
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 transition-colors"
                          >
                            <Icon name="block" size={18} />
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
              <strong className="text-on-surface">{pagination.total?.toLocaleString('en-IN')}</strong> drivers
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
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

      {/* Driver Detail Drawer */}
      {drawerOpen && selectedDriver && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-full max-w-md h-full bg-surface border-l border-outline-variant shadow-2xl flex flex-col z-10">
            <div className="p-5 border-b border-outline-variant/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Icon name="female" size={20} className="text-primary" />
                <h3 className="text-base font-bold text-on-surface">Driver Profile</h3>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <div className="flex flex-col items-center text-center">
                <div className="w-20 h-20 rounded-full bg-surface-container flex items-center justify-center text-xl font-bold mb-3 border border-outline-variant shadow-soft overflow-hidden">
                  {selectedDriver.avatarUrl ? (
                    <img src={selectedDriver.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    getInitials(selectedDriver.name)
                  )}
                </div>
                <h4 className="text-lg font-bold text-on-surface">{selectedDriver.name}</h4>
                <p className="text-xs text-secondary mt-0.5">{selectedDriver.city || '—'}</p>
                <div className="mt-2.5">
                  <StatusBadge status={selectedDriver.status} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="app-card p-3 text-center">
                  <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">Total Trips</span>
                  <p className="text-lg font-bold text-on-surface mt-1">{selectedDriver.totalRides || 0}</p>
                </div>
                <div className="app-card p-3 text-center">
                  <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">Total Earnings</span>
                  <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    ₹{selectedDriver.totalEarnings?.toLocaleString('en-IN') || '0'}
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <h5 className="font-bold text-secondary uppercase tracking-wider mb-2.5 text-[10px]">Contact Info</h5>
                  <div className="space-y-2 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                    <div className="flex justify-between"><span className="text-secondary">Email:</span><span className="font-medium text-on-surface">{selectedDriver.email || '—'}</span></div>
                    <div className="flex justify-between"><span className="text-secondary">Phone:</span><span className="font-mono font-medium text-on-surface">{selectedDriver.phone || '—'}</span></div>
                    <div className="flex justify-between"><span className="text-secondary">Gender:</span><span className="capitalize font-medium text-on-surface">{selectedDriver.gender || '—'}</span></div>
                  </div>
                </div>

                {selectedDriver.vehicle && (
                  <div>
                    <h5 className="font-bold text-secondary uppercase tracking-wider mb-2.5 text-[10px]">Assigned Vehicle</h5>
                    <div className="space-y-2 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                      <div className="flex justify-between"><span className="text-secondary">Model:</span><span className="font-medium text-on-surface">{selectedDriver.vehicle.make} {selectedDriver.vehicle.model}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Plate:</span><span className="font-mono font-bold text-on-surface">{selectedDriver.vehicle.plateNumber || '—'}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Type:</span><span className="capitalize font-medium text-on-surface">{selectedDriver.vehicle.vehicleType || '—'}</span></div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-5 border-t border-outline-variant/70 bg-surface flex gap-3">
              {selectedDriver.status === 'suspended' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await handleActivate(selectedDriver)
                    setDrawerOpen(false)
                  }}
                  className="app-button app-button-primary flex-1 py-2.5 text-xs font-bold rounded-xl"
                >
                  Reactivate Driver
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    openSuspendDialog(selectedDriver)
                  }}
                  className="app-button app-button-danger flex-1 py-2.5 text-xs font-bold rounded-xl"
                >
                  Suspend Driver
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Suspend Confirmation Modal */}
      {suspendDialog.open && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-sm p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-600 flex items-center justify-center">
              <Icon name="warning" size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">Suspend Driver Partner</h3>
              <p className="mt-1 text-xs text-secondary leading-relaxed">
                Are you sure you want to suspend <strong>{suspendDialog.driver?.name}</strong>? They will be unable to go online or accept ride requests.
              </p>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSuspendDialog({ open: false, driver: null })}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspendLoading}
                onClick={handleConfirmSuspend}
                className="app-button app-button-danger px-4 py-2 text-xs font-bold rounded-xl"
              >
                {suspendLoading ? 'Suspending...' : 'Confirm Suspension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Driver Multi-step Modal */}
      {addModalOpen && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface">Register Driver Partner</h3>
                <p className="text-xs text-secondary">Step {addStep + 1} of 2: {addStep === 0 ? 'Basic Credentials' : 'Vehicle Details'}</p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 text-xs font-medium border border-red-200 dark:border-red-900/50">
                {addError}
              </div>
            )}

            {addStep === 0 ? (
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-secondary mb-1">Full Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={addForm.name}
                    onChange={handleAddChange}
                    placeholder="e.g. Priya Sharma"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-secondary mb-1">Email *</label>
                    <input
                      type="email"
                      name="email"
                      value={addForm.email}
                      onChange={handleAddChange}
                      placeholder="priya@example.com"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-secondary mb-1">Phone *</label>
                    <input
                      type="text"
                      name="phone"
                      value={addForm.phone}
                      onChange={handleAddChange}
                      placeholder="+91 9876543210"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-secondary mb-1">Password *</label>
                  <input
                    type="password"
                    name="password"
                    value={addForm.password}
                    onChange={handleAddChange}
                    placeholder="Set temporary password"
                    className="app-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-secondary mb-1">Operating City *</label>
                    <select
                      name="city"
                      value={addForm.city}
                      onChange={handleAddChange}
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    >
                      <option value="">Select City</option>
                      {ALLOWED_CITIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-secondary mb-1">Gender *</label>
                    <select
                      name="gender"
                      value={addForm.gender}
                      onChange={handleAddChange}
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-secondary mb-1">Vehicle Make</label>
                    <input
                      type="text"
                      name="vehicleMake"
                      value={addForm.vehicleMake}
                      onChange={handleAddChange}
                      placeholder="e.g. Honda, Hero"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-secondary mb-1">Vehicle Model</label>
                    <input
                      type="text"
                      name="vehicleModel"
                      value={addForm.vehicleModel}
                      onChange={handleAddChange}
                      placeholder="e.g. Activa 6G"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-secondary mb-1">Plate Number</label>
                    <input
                      type="text"
                      name="vehiclePlate"
                      value={addForm.vehiclePlate}
                      onChange={handleAddChange}
                      placeholder="DL 01 AB 1234"
                      className="app-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-secondary mb-1">Vehicle Type</label>
                    <select
                      name="vehicleType"
                      value={addForm.vehicleType}
                      onChange={handleAddChange}
                      className="app-input w-full px-3 py-2 rounded-xl text-xs"
                    >
                      <option value="bike">Bike / Scooter</option>
                      <option value="auto">Auto Rickshaw</option>
                      <option value="car">Car (Sedan/Hatchback)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-between items-center pt-3 border-t border-outline-variant/60">
              {addStep === 1 ? (
                <button
                  type="button"
                  onClick={() => setAddStep(0)}
                  className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                >
                  Back
                </button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                {addStep === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!addForm.name || !addForm.email || !addForm.phone || !addForm.city) {
                        setAddError('Please fill in all required credentials.')
                        return
                      }
                      setAddError('')
                      setAddStep(1)
                    }}
                    className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl"
                  >
                    Next: Vehicle Info
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={addLoading}
                    onClick={handleAddDriver}
                    className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft"
                  >
                    {addLoading ? 'Registering...' : 'Register Driver'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
