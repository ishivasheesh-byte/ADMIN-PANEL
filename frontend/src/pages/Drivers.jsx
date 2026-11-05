import { useState, useEffect, useCallback, useRef } from 'react'
import Icon from '../components/Icon'
import DriverAvatar from '../components/DriverAvatar'
import DriverProfileDrawer from './DriverProfileDrawer'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import StatusBadge from '../components/StatusBadge'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
import { getProfileImageUrl } from '../lib/profileImage'
import { downloadDriverDocument } from '../lib/driverDocumentDownload'
import DriverDocumentPreview from '../components/DriverDocumentPreview'

export default function Drivers() {
  const { socket } = useSocket()
  const { addToast } = useToast()
  const [drivers, setDrivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [stats, setStats] = useState(null)
  const searchTimer = useRef(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedDriver, setSelectedDriver] = useState(null)
  const [previewScan, setPreviewScan] = useState(null)
  const [activeScanSide, setActiveScanSide] = useState('front')
  const [documentDownloadLoading, setDocumentDownloadLoading] = useState(false)

  const [emailModal, setEmailModal] = useState({
    open: false,
    driver: null,
    recipientEmail: '',
    subject: '',
    message: '',
    loading: false,
  })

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
    gender: 'female',
    vehicleMake: '',
    vehicleModel: '',
    vehicleYear: '',
    vehicleColor: '',
    vehiclePlate: '',
    vehicleType: 'bike',
  })
  const fetchDrivers = useCallback(async (pageNum, search, status, silent = false) => {
    if (!silent) setLoading(true)
    if (!silent) setError(null)
    try {
      const params = new URLSearchParams({ page: pageNum, limit: 10 })
      if (search) params.append('search', search)
      if (status === 'verified') params.append('isVerified', 'true')
      else if (status === 'pending') params.append('isVerified', 'false')
      else if (status === 'suspended') params.append('status', 'suspended')
      const res = await api.get(`/drivers?${params.toString()}`)
      setDrivers(res.data.data)
      setPagination(res.data.pagination)
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || err.message || 'Unable to load drivers.')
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

  const handleDocumentDownload = async () => {
    if (!previewScan?.docId) {
      addToast('This document does not have a downloadable record.', 'error')
      return
    }
    setDocumentDownloadLoading(true)
    try {
      await downloadDriverDocument(previewScan.docId, activeScanSide)
      addToast('Document downloaded.', 'success')
    } catch (error) {
      const message = error.response?.data instanceof Blob
        ? 'Could not download this document. Check that the file is available and try again.'
        : error.response?.data?.message || error.message || 'Could not download this document.'
      addToast(message, 'error')
    } finally {
      setDocumentDownloadLoading(false)
    }
  }

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchDrivers(page, searchQuery, statusFilter)
  }, [page, fetchDrivers])

  useEffect(() => {
    const iv = setInterval(() => {
      fetchDrivers(page, searchQuery, statusFilter, true)
      fetchStats()
    }, 15000)
    return () => clearInterval(iv)
  }, [page, searchQuery, statusFilter, fetchDrivers, fetchStats])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['drivers', 'vehicles', 'driver_documents', 'driver_wallets'].includes(event.table)) return
      fetchDrivers(page, searchQuery, statusFilter, true)
      fetchStats()
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, page, searchQuery, statusFilter, fetchDrivers, fetchStats])

  const debouncedSearch = useCallback(
    (q) => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = setTimeout(() => {
        setPage(1)
        fetchDrivers(1, q, statusFilter)
      }, 300)
    },
    [statusFilter, fetchDrivers]
  )

  const handleSearchChange = (v) => {
    setSearchQuery(v)
    debouncedSearch(v)
  }

  const handleFilterChange = (setter) => (e) => {
    setter(e.target.value)
    setPage(1)
    const newStatus = setter === setStatusFilter ? e.target.value : statusFilter
    fetchDrivers(1, searchQuery, newStatus)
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
      await api.put(`/drivers/${suspendDialog.driver.id}`, { status: 'suspended' })
      setSuspendDialog({ open: false, driver: null })
      setDrawerOpen(false)
      setSelectedDriver(null)
      addToast('Driver partner suspended successfully', 'info')
      fetchDrivers(page, searchQuery, statusFilter)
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
      await api.put(`/drivers/${driver.id}`, { status: 'active' })
      addToast('Driver partner activated successfully', 'success')
      fetchDrivers(page, searchQuery, statusFilter)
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
    const required = ['name', 'email', 'phone', 'password']
    const missing = required.find((k) => !addForm[k].trim())
    if (missing) {
      setAddError(`${missing.charAt(0).toUpperCase() + missing.slice(1)} is required.`)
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
        // The API still requires a city value; use the single configured operating region.
        city: addForm.region,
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
        gender: 'female',
        vehicleMake: '',
        vehicleModel: '',
        vehicleYear: '',
        vehicleColor: '',
        vehiclePlate: '',
        vehicleType: 'bike',
      })
      setAddStep(0)
      addToast('Driver partner registered successfully', 'success')
      fetchDrivers(1, searchQuery, statusFilter)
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
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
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
          </>
        }
      />

      {/* Table Card */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : error ? (
            <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold">Could not load drivers</p>
                  <p className="mt-1 break-words text-xs">{error}</p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchDrivers(page, searchQuery, statusFilter)}
                  className="shrink-0 rounded-lg border border-current/20 px-3 py-1.5 text-xs font-semibold hover:bg-red-100 dark:hover:bg-red-900/30"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : drivers.length === 0 ? (
            <EmptyState
              icon="female"
              title="No drivers found"
              description="No driver partners match the specified search or filter criteria."
              actionText={searchQuery || statusFilter ? 'Clear Filters' : null}
              onAction={() => {
                setSearchQuery('')
                setStatusFilter('')
                setPage(1)
                fetchDrivers(1, '', '')
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Driver</th>
                  <th className="px-5 py-3.5">Contact</th>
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
                        <DriverAvatar driver={d} size={36} getImageUrl={getProfileImageUrl} />
                        <div>
                          <p className="font-semibold text-on-surface">{d.name}</p>
                          <p className="table-id text-secondary mt-0.5">{d.driverCode || `DRV-${d.id}`}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono text-secondary">
                      {d.phone || '—'}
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

      {/* Driver Detail Drawer */}
      <DriverProfileDrawer
        open={drawerOpen}
        driver={selectedDriver}
        setDrawerOpen={setDrawerOpen}
        setEmailModal={setEmailModal}
        setActiveScanSide={setActiveScanSide}
        setPreviewScan={setPreviewScan}
        handleActivate={handleActivate}
        openSuspendDialog={openSuspendDialog}
        onDriverUpdated={(updated) => setSelectedDriver(updated)}
      />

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
                       placeholder="+91 00000 00000"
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
                      if (!addForm.name || !addForm.email || !addForm.phone) {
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

      {/* Document Scan Preview Lightbox Modal */}
      {previewScan?.open && (
        <div className="app-modal-backdrop z-60 animate-fade-in">
          <div className="app-modal max-w-2xl p-0 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-outline-variant/60 flex items-center justify-between bg-surface">
              <div>
                <h3 className="text-sm font-bold text-on-surface">{previewScan.title}</h3>
                <div className="flex items-center gap-2 text-xs text-secondary font-mono mt-0.5">
                  {previewScan.docId && <span>Doc ID: <strong className="text-on-surface">#{previewScan.docId}</strong></span>}
                  {previewScan.docNumber && <span>| Official ID: <strong className="text-on-surface">{previewScan.docNumber}</strong></span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewScan(null)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-slate-950/5 min-h-[300px]">
              {previewScan.hasBack && (
                <div className="flex gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setActiveScanSide('front')}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                      activeScanSide === 'front' ? 'bg-primary text-on-primary' : 'bg-surface-container text-secondary hover:text-on-surface'
                    }`}
                  >
                    Front Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveScanSide('back')}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                      activeScanSide === 'back' ? 'bg-primary text-on-primary' : 'bg-surface-container text-secondary hover:text-on-surface'
                    }`}
                  >
                    Back Scan
                  </button>
                </div>
              )}

              <DriverDocumentPreview documentId={previewScan.docId} side={activeScanSide === 'back' && previewScan.hasBack ? 'back' : 'front'} className="w-full" />
            </div>

            <div className="p-3 border-t border-outline-variant/60 flex items-center justify-between bg-surface-container-low text-xs">
              <span className="text-secondary font-mono">Official Uploaded Credential</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={documentDownloadLoading || !previewScan.docId}
                  onClick={handleDocumentDownload}
                  className="app-button app-button-secondary px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Icon name={documentDownloadLoading ? 'progress_activity' : 'download'} size={14} />
                  {documentDownloadLoading ? 'Downloading…' : 'Download'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Send Email to Driver Modal */}
      {emailModal.open && emailModal.driver && (
        <div className="app-modal-backdrop z-60 animate-fade-in">
          <div className="app-modal max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name="mail" size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">Send Email to Driver</h3>
                  <p className="text-xs text-secondary">
                    Driver: <strong className="text-on-surface">{emailModal.driver.name}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmailModal({ open: false, driver: null, recipientEmail: '', subject: '', message: '', loading: false })}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-secondary mb-1">Recipient Email *</label>
                <input
                  type="email"
                  value={emailModal.recipientEmail || ''}
                  onChange={(e) => setEmailModal((prev) => ({ ...prev, recipientEmail: e.target.value }))}
                  placeholder="e.g. driver@torkk.com or enter your own email to test"
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
                <p className="text-[11px] text-secondary mt-1">
                  You can enter your own email address here to test receiving the email directly in your inbox.
                </p>
              </div>

              <div>
                <label className="block font-bold text-secondary mb-1">Subject *</label>
                <input
                  type="text"
                  value={emailModal.subject}
                  onChange={(e) => setEmailModal((prev) => ({ ...prev, subject: e.target.value }))}
                  placeholder="e.g. Account Update / KYC Verification"
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-secondary mb-1">Quick Templates</label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEmailModal((prev) => ({
                      ...prev,
                      subject: 'Document Verification Reminder',
                      message: `Dear ${emailModal.driver.name},\n\nPlease complete your required verification documents on the Torkk Driver App: Driving License, Aadhaar Card, RC Book, PAN Card, Vehicle Insurance, and Vehicle Photos. Please log in and review your submitted files.\n\nBest regards,\nTorkk Operations`,
                    }))}
                    className="px-2 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-secondary hover:text-on-surface transition-colors text-[11px]"
                  >
                    KYC Reminder
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailModal((prev) => ({
                      ...prev,
                      subject: 'Account Status Notification',
                      message: `Dear ${emailModal.driver.name},\n\nWe are contacting you regarding an update to your Torkk Partner account status. Please check your app or contact partner support for more information.\n\nBest regards,\nTorkk Partner Team`,
                    }))}
                    className="px-2 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-secondary hover:text-on-surface transition-colors text-[11px]"
                  >
                    Account Notice
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailModal((prev) => ({
                      ...prev,
                      subject: 'Welcome to Torkk Driver Partner Network',
                      message: `Dear ${emailModal.driver.name},\n\nWelcome to Torkk! We are thrilled to have you as a verified driver partner. Drive safely and earn with confidence.\n\nBest regards,\nTorkk Team`,
                    }))}
                    className="px-2 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-secondary hover:text-on-surface transition-colors text-[11px]"
                  >
                    Welcome
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-secondary mb-1">Message Body *</label>
                <textarea
                  rows={5}
                  value={emailModal.message}
                  onChange={(e) => setEmailModal((prev) => ({ ...prev, message: e.target.value }))}
                  placeholder="Type your message to the driver here..."
                  className="app-input w-full px-3 py-2 rounded-xl text-xs resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setEmailModal({ open: false, driver: null, recipientEmail: '', subject: '', message: '', loading: false })}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={emailModal.loading}
                onClick={async () => {
                  const targetEmail = (emailModal.recipientEmail || '').trim()
                  if (!targetEmail) {
                    addToast('Recipient email is required', 'warning')
                    return
                  }
                  if (!emailModal.subject.trim() || !emailModal.message.trim()) {
                    addToast('Subject and message are required', 'warning')
                    return
                  }
                  setEmailModal((prev) => ({ ...prev, loading: true }))
                  try {
                    const res = await api.post(`/drivers/${emailModal.driver.id}/send-email`, {
                      recipientEmail: targetEmail,
                      subject: emailModal.subject.trim(),
                      message: emailModal.message.trim(),
                    })
                    if (res.data.success) {
                      addToast(res.data.message || `Mail sent successfully to ${targetEmail}!`, 'success')
                      setEmailModal({ open: false, driver: null, recipientEmail: '', subject: '', message: '', loading: false })
                    } else if (res.data.simulated) {
                      addToast(res.data.message, 'warning')
                      setEmailModal({ open: false, driver: null, recipientEmail: '', subject: '', message: '', loading: false })
                    } else {
                      addToast(res.data.message || 'Failed to send email', 'error')
                      setEmailModal((prev) => ({ ...prev, loading: false }))
                    }
                  } catch (err) {
                    addToast(err.response?.data?.message || 'Failed to send email', 'error')
                    setEmailModal((prev) => ({ ...prev, loading: false }))
                  }
                }}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-soft"
              >
                <Icon name="send" size={14} />
                {emailModal.loading ? 'Sending...' : 'Send Email'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
