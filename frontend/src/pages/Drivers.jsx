import { useState, useEffect, useCallback, useRef } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'

function getInitials(name) {
  return name ? name.split(' ').map(n => n[0]).join('') : ''
}

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      <td className="px-6 py-4"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-gray-200" /><div><div className="h-4 w-28 bg-gray-200 rounded mb-1" /><div className="h-3 w-20 bg-gray-200 rounded" /></div></div></td>
      <td className="px-6 py-4"><div className="h-4 w-24 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-32 bg-gray-200 rounded mb-1" /><div className="h-3 w-24 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-12 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-6 w-16 bg-gray-200 rounded-full" /></td>
      <td className="px-6 py-4 text-right"><div className="flex justify-end gap-2"><div className="w-8 h-8 bg-gray-200 rounded-lg" /><div className="w-8 h-8 bg-gray-200 rounded-lg" /></div></td>
    </tr>
  )
}

const statusStyles = {
  online: 'bg-green-100 text-green-700',
  offline: 'bg-gray-100 text-gray-600',
  suspended: 'bg-red-100 text-red-700',
}

export default function Drivers() {
  const { socket } = useSocket()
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
  const [infoCard, setInfoCard] = useState(null)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [addStep, setAddStep] = useState(0)
  const [addLoading, setAddLoading] = useState(false)
  const [addError, setAddError] = useState('')
  const [addForm, setAddForm] = useState({
    name: '', email: '', phone: '', password: '', region: 'Delhi NCR', city: '', gender: 'female',
    vehicleMake: '', vehicleModel: '', vehicleYear: '', vehicleColor: '', vehiclePlate: '', vehicleType: 'bike',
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
    } catch (err) {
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

  useEffect(() => { fetchStats() }, [fetchStats])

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

  const debouncedSearch = useCallback((q) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setPage(1)
      fetchDrivers(1, q, cityFilter, statusFilter)
    }, 300)
  }, [cityFilter, statusFilter, fetchDrivers])

  const handleSearchChange = (e) => {
    const v = e.target.value
    setSearchQuery(v)
    debouncedSearch(v)
  }

  const handleSearchEnter = (e) => {
    if (e.key === 'Enter') {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      setPage(1)
      fetchDrivers(1, searchQuery, cityFilter, statusFilter)
    }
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

  const handleSuspend = async () => {
    setSuspendLoading(true)
    try {
      await api.post(`/drivers/${suspendDialog.driver.id}/suspend`)
      setSuspendDialog({ open: false, driver: null })
      fetchDrivers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to suspend driver')
    } finally {
      setSuspendLoading(false)
    }
  }

  const handleActivate = async (driver) => {
    try {
      await api.post(`/drivers/${driver.id}/activate`)
      fetchDrivers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to activate driver')
    }
  }

  const handleExport = async () => {
    try {
      const res = await api.get('/drivers/export', { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'drivers.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      alert('Failed to export drivers')
    }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? ((pagination.page - 1) * pagination.limit) + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  const handleAddChange = (e) => {
    const { name, value } = e.target
    setAddForm(prev => ({ ...prev, [name]: value }))
    setAddError('')
  }

  const handleAddDriver = async () => {
    const required = ['name', 'email', 'phone', 'password', 'city']
    const missing = required.find(k => !addForm[k].trim())
    if (missing) { setAddError(`${missing.charAt(0).toUpperCase() + missing.slice(1)} is required.`); return }
    if (!ALLOWED_CITIES.includes(addForm.city)) { setAddError('Please select a valid city from the list.'); return }
    setAddLoading(true); setAddError('')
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
      setAddForm({ name: '', email: '', phone: '', password: '', region: 'Delhi NCR', city: '', gender: 'female', vehicleMake: '', vehicleModel: '', vehicleYear: '', vehicleColor: '', vehiclePlate: '', vehicleType: 'bike' })
      setCitySearch('')
      setAddStep(0)
      fetchDrivers(1, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      setAddError(err.response?.data?.message || 'Failed to create driver')
    } finally {
      setAddLoading(false)
    }
  }

  const getPageNumbers = () => {
    const pages = []
    const current = pagination.page
    const total = totalPages
    if (total <= 5) {
      for (let i = 1; i <= total; i++) pages.push(i)
    } else {
      pages.push(1)
      if (current > 3) pages.push('...')
      const start = Math.max(2, current - 1)
      const end = Math.min(total - 1, current + 1)
      for (let i = start; i <= end; i++) pages.push(i)
      if (current < total - 2) pages.push('...')
      pages.push(total)
    }
    return pages
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-display text-primary">Driver Management</h2>
          <p className="text-secondary font-body-lg">Manage and monitor female driver partners.</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button onClick={handleExport} className="flex items-center gap-2 bg-white border border-outline-variant px-4 py-2 rounded-xl text-on-surface font-semibold hover:shadow-sm transition-all active:scale-[0.98]">
            <Icon name="download" className="text-[20px]" />
            Export CSV
          </button>
          {/* <button onClick={() => setAddModalOpen(true)} className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl font-semibold hover:shadow-md transition-all active:scale-[0.98]">
            <Icon name="person_add" className="text-[20px]" />
            Add Driver
          </button> */}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          { key: 'total', label: 'Total Drivers', value: stats?.totalDrivers?.toLocaleString('en-IN') || '...', icon: 'groups', info: 'Total number of registered drivers on the platform. Includes all statuses — active, inactive, suspended, and pending verification. This is the cumulative count of every driver who has signed up.' },
          { key: 'active', label: 'Active Now', value: stats?.activeNow?.toLocaleString('en-IN') || '...', live: true, icon: 'sensors', border: true, info: 'Number of drivers currently online and available to accept ride requests. A driver is considered active when they have toggled their availability status to "online" in the app. Updates in real-time.' },
          { key: 'online', label: 'Online Rate', value: stats?.onlineRate ? `${stats.onlineRate}%` : '...', icon: 'speed', info: 'Percentage of total registered drivers who are currently online. Calculated as: (Active Now ÷ Total Drivers) × 100. A higher rate means better ride availability for customers.' },
          { key: 'rating', label: 'Average Rating', value: stats?.averageRating ? `${Number(stats.averageRating).toFixed(2)}/5` : '...', icon: 'star', filled: true, info: 'Average customer rating across all drivers on the platform (out of 5). Calculated from completed ride ratings only. Drivers below 4.0 may be flagged for quality review.' },
        ].map((card, i) => (
          <div key={i} className={`glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow ${card.border ? 'border-l-4 border-l-primary' : ''}`} onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary">
                <Icon name={card.icon} filled={card.filled} />
              </div>
              <div className="flex items-center gap-2">
                {card.live && (
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                    <span className="text-green-600 font-label-md text-xs font-bold">LIVE</span>
                  </div>
                )}
                <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === card.key ? null : card.key) }}
                  className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                  <span className="text-[12px] font-bold">i</span>
                </button>
              </div>
            </div>
            <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider text-[11px]">{card.label}</h4>
            <p className="font-display text-headline-lg text-on-background">{card.value}</p>
            {infoCard === card.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {card.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="glass-card p-4 rounded-xl shadow-sm mb-6 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-0 relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input
            className="w-full bg-surface border border-outline-variant rounded-lg pl-10 pr-4 py-2 font-body-md focus:ring-2 focus:ring-primary/20 outline-none"
            placeholder="Search by name, ID or phone..."
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            onKeyDown={handleSearchEnter}
          />
          {searchQuery && (
            <button onClick={() => { setSearchQuery(''); setPage(1); fetchDrivers(1, '', cityFilter, statusFilter) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface">
              <Icon name="close" className="text-[18px]" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            className="bg-surface border border-outline-variant rounded-lg px-4 py-2 font-body-md text-secondary focus:ring-2 focus:ring-primary/20 outline-none"
            value={statusFilter}
            onChange={handleFilterChange(setStatusFilter)}
          >
            <option value="">Verification Status</option><option value="verified">Verified</option><option value="pending">Pending</option><option value="suspended">Suspended</option>
          </select>
          <select
            className="bg-surface border border-outline-variant rounded-lg px-4 py-2 font-body-md text-secondary focus:ring-2 focus:ring-primary/20 outline-none"
            value={cityFilter}
            onChange={handleFilterChange(setCityFilter)}
          >
            <option value="">City</option><option>Delhi</option><option>Ghaziabad</option><option>Faridabad</option><option>Gurgaon</option><option>Noida</option><option>Greater Noida</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="glass-card rounded-xl shadow-sm overflow-hidden border border-outline-variant">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                {['Driver Partner', 'Contact', 'Region', 'City', 'Vehicle Details', 'Rating', 'Earnings', 'Status', 'Actions'].map((h) => (
                  <th key={h} className={`px-6 py-4 font-label-md text-secondary uppercase tracking-wider ${h === 'Actions' ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {loading ? (
                <>
                  <SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow />
                  <SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow />
                </>
              ) : error ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center">
                    <Icon name="error_outline" className="text-[40px] text-error/40 mx-auto mb-3" />
                    <p className="text-body-md text-secondary mb-3">{error}</p>
                    <button onClick={() => fetchDrivers(page, searchQuery, cityFilter, statusFilter)}
                      className="px-4 py-2 bg-primary text-on-primary rounded-lg text-body-sm font-bold hover:shadow-md transition-all">
                      Retry
                    </button>
                  </td>
                </tr>
              ) : drivers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center">
                    <Icon name="search_off" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                    <p className="text-body-md text-secondary">No drivers found</p>
                    {(searchQuery || cityFilter || statusFilter) && (
                      <button onClick={() => { setSearchQuery(''); setCityFilter(''); setStatusFilter(''); setPage(1); fetchDrivers(1, '', '', '') }}
                        className="mt-3 px-4 py-2 bg-primary/10 text-primary rounded-lg text-body-sm font-bold hover:bg-primary/20 transition-colors">
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                drivers.map((d) => (
                  <tr key={d.id} className="hover:bg-primary/5 transition-colors cursor-pointer" onClick={() => openDrawer(d)}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-secondary-container overflow-hidden flex items-center justify-center font-bold text-sm">
                          {d.avatarUrl ? <img src={d.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(d.name)}
                        </div>
                        <div>
                          <div className="font-body-md font-bold text-on-background">{d.name}</div>
                          <div className="font-mono-data text-secondary text-xs">{d.driverCode || 'DRV-0000'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono-data text-on-background">{d.phone}</td>
                    <td className="px-6 py-4">
                      <span className="font-body-md text-on-background">{d.region || 'Delhi NCR'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-secondary">
                        <Icon name="location_on" className="text-primary text-sm" />
                        <span className="font-body-md">{d.city || '—'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-body-md text-on-background">{d.vehicle?.make} {d.vehicle?.model}</div>
                      <div className="font-mono-data text-secondary text-xs">{d.vehicle?.plateNumber || '—'}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <Icon name="star" className="text-yellow-500 text-sm" filled />
                        <span className="font-mono-data font-bold">{Number(d.avgRating).toFixed(2)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono-data text-on-background">₹{d.totalEarnings?.toLocaleString('en-IN') || '0'}</td>
                    <td className="px-6 py-4">
                      {d.status === 'suspended' ? (
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${statusStyles[d.status]}`}>
                          <Icon name="warning" className="text-xs" /> Suspended
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${d.status === 'online' ? 'bg-green-500' : 'bg-outline'}`}></div>
                          <span className={`font-label-md ${d.status === 'online' ? 'text-green-700' : 'text-secondary'}`}>{d.status?.charAt(0).toUpperCase() + d.status?.slice(1)}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                        <button className="p-1.5 hover:bg-surface-variant rounded-md text-primary transition-colors" onClick={() => openDrawer(d)} title="View Details">
                          <Icon name="visibility" />
                        </button>
                        {d.status === 'suspended' ? (
                          <button className="p-1.5 bg-primary/10 rounded-md text-primary transition-colors" onClick={() => handleActivate(d)} title="Reactivate Driver">
                            <Icon name="check_circle" />
                          </button>
                        ) : (
                          <button className="p-1.5 hover:bg-error-container rounded-md text-error transition-colors" onClick={() => openSuspendDialog(d)} title="Suspend Driver">
                            <Icon name="block" />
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
          <div className="px-6 py-4 flex items-center justify-between bg-surface border-t border-outline-variant">
            <span className="text-secondary font-label-md">
              Showing {showStart} to {showEnd} of {pagination.total?.toLocaleString('en-IN')} drivers
            </span>
            <div className="flex items-center gap-1">
              <button
                className="p-1 hover:bg-surface-container-high rounded-lg text-secondary disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
              >
                <Icon name="chevron_left" />
              </button>
              {getPageNumbers().map((p, i) => (
                p === '...' ? (
                  <span key={`dots-${i}`} className="px-1 text-secondary">...</span>
                ) : (
                  <button
                    key={p}
                    className={`w-8 h-8 flex items-center justify-center ${p === page ? 'bg-primary text-on-primary' : 'hover:bg-surface-container-high text-secondary'} rounded-lg font-label-md font-bold`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                )
              ))}
              <button
                className="p-1 hover:bg-surface-container-high rounded-lg text-secondary disabled:opacity-40"
                disabled={page >= totalPages}
                onClick={() => setPage(p => p + 1)}
              >
                <Icon name="chevron_right" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Side Drawer */}
      {drawerOpen && selectedDriver && (
        <>
          <div className="fixed inset-0 bg-on-background/20 backdrop-blur-sm z-[60]" onClick={() => setDrawerOpen(false)} />
          <div className="fixed top-0 right-0 h-full w-full sm:w-[450px] bg-white shadow-2xl z-[70] border-l border-outline-variant">
            <div className="flex flex-col h-full">
              <div className="p-6 border-b border-outline-variant flex items-center justify-between">
                <h3 className="font-headline-md text-headline-md font-bold text-on-background">Driver Profile</h3>
                <button className="p-2 hover:bg-surface-container rounded-full transition-colors" onClick={() => setDrawerOpen(false)}>
                  <Icon name="close" />
                </button>
              </div>
              <div className="p-8 flex-1 overflow-y-auto">
                <div className="flex flex-col items-center text-center mb-8">
                  <div className="w-24 h-24 rounded-full bg-secondary-container flex items-center justify-center text-2xl font-bold mb-4 ring-4 ring-primary-container/20 overflow-hidden">
                    {selectedDriver.avatarUrl ? <img src={selectedDriver.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(selectedDriver.name)}
                  </div>
                  <h4 className="text-headline-md font-bold">{selectedDriver.name}</h4>
                  <p className="text-secondary">{selectedDriver.city || '—'}</p>
                  <div className="mt-3">
                    <span className={`px-3 py-1 rounded-full text-[12px] font-bold ${statusStyles[selectedDriver.status] || 'bg-gray-100 text-gray-600'}`}>
                      {selectedDriver.status?.charAt(0).toUpperCase() + selectedDriver.status?.slice(1)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-8">
                  <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                    <div className="text-label-md text-secondary uppercase font-bold tracking-wider mb-1">Total Rides</div>
                    <div className="text-headline-md font-display">{selectedDriver.totalRides || 0}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                    <div className="text-label-md text-secondary uppercase font-bold tracking-wider mb-1">Total Earnings</div>
                    <div className="text-headline-md font-display">₹{selectedDriver.totalEarnings?.toLocaleString('en-IN') || '0'}</div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <h5 className="font-label-md text-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2">Contact Details</h5>
                    <div className="space-y-2">
                      <div className="flex justify-between"><span className="text-secondary">Email</span><span className="font-medium">{selectedDriver.email}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Phone</span><span className="font-medium">{selectedDriver.phone}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Gender</span><span className="font-medium capitalize">{selectedDriver.gender || '—'}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Joined</span><span className="font-medium">{selectedDriver.createdAt ? new Date(selectedDriver.createdAt).toLocaleDateString('en-IN') : '—'}</span></div>
                    </div>
                  </div>

                  {selectedDriver.vehicle && (
                    <div>
                      <h5 className="font-label-md text-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2">Vehicle Details</h5>
                      <div className="space-y-2">
                        <div className="flex justify-between"><span className="text-secondary">Make & Model</span><span className="font-medium">{selectedDriver.vehicle.make} {selectedDriver.vehicle.model}</span></div>
                        <div className="flex justify-between"><span className="text-secondary">Plate Number</span><span className="font-medium font-mono-data">{selectedDriver.vehicle.plateNumber}</span></div>
                        <div className="flex justify-between"><span className="text-secondary">Color</span><span className="font-medium">{selectedDriver.vehicle.color || '—'}</span></div>
                        <div className="flex justify-between"><span className="text-secondary">Type</span><span className="font-medium capitalize">{selectedDriver.vehicle.vehicleType || '—'}</span></div>
                        <div className="flex justify-between"><span className="text-secondary">Year</span><span className="font-medium">{selectedDriver.vehicle.year || '—'}</span></div>
                      </div>
                    </div>
                  )}

                  {selectedDriver.documents && selectedDriver.documents.length > 0 && (
                    <div>
                      <h5 className="font-label-md text-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2">Documents</h5>
                      <div className="space-y-2">
                        {selectedDriver.documents.map(doc => (
                          <div key={doc.id} className="flex justify-between items-center p-2 rounded-lg bg-surface-container-low">
                            <div>
                              <p className="text-body-sm font-semibold capitalize">{doc.documentType?.replace(/_/g, ' ')}</p>
                              <p className="text-[10px] text-secondary">{doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('en-IN') : ''}</p>
                            </div>
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${doc.status === 'approved' ? 'bg-green-100 text-green-700' : doc.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{doc.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedDriver.rides && selectedDriver.rides.length > 0 && (
                    <div>
                      <h5 className="font-label-md text-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2">Recent Rides</h5>
                      <div className="space-y-2">
                        {selectedDriver.rides.map(r => (
                          <div key={r.id} className="flex justify-between items-center p-2 rounded-lg bg-surface-container-low">
                            <div>
                              <p className="text-body-sm font-semibold">#{r.rideNumber}</p>
                              <p className="text-[10px] text-secondary">{new Date(r.createdAt).toLocaleDateString('en-IN')}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-body-sm font-bold">₹{r.fareFinal || r.fareEstimate || 0}</p>
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${r.status === 'completed' ? 'bg-green-100 text-green-700' : r.status === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>{r.status}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-6 border-t border-outline-variant bg-surface-container-lowest flex gap-3">
                {selectedDriver.status === 'suspended' ? (
                  <button onClick={async () => { await handleActivate(selectedDriver); setDrawerOpen(false) }}
                    className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold hover:shadow-lg transition-all active:scale-[0.98]">Reactivate Driver</button>
                ) : (
                  <button onClick={() => { setDrawerOpen(false); openSuspendDialog(selectedDriver) }}
                    className="flex-1 py-3 bg-white border border-error text-error rounded-xl font-bold hover:bg-error/5 transition-all">Suspend Driver</button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Suspend Confirmation Dialog */}
      {suspendDialog.open && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setSuspendDialog({ open: false, driver: null })} />
          <div className="fixed inset-0 flex items-center justify-center z-[90] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-outline-variant p-6" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-center w-12 h-12 rounded-full bg-error/10 mx-auto mb-4">
                <Icon name="block" className="text-error text-[24px]" />
              </div>
              <h3 className="font-headline-md font-bold text-on-background text-center mb-2">Suspend Driver?</h3>
              <p className="text-body-md text-secondary text-center mb-6">This driver won't receive new ride requests.</p>
              <div className="flex gap-3">
                <button onClick={() => setSuspendDialog({ open: false, driver: null })}
                  className="flex-1 py-2.5 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleSuspend} disabled={suspendLoading}
                  className="flex-1 py-2.5 bg-error text-on-error rounded-xl text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {suspendLoading ? 'Suspending...' : 'Suspend'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
      {/* Add Driver Modal */}
      {addModalOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setAddModalOpen(false)} />
          <div className="fixed inset-0 flex items-center justify-center z-[90] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-outline-variant flex flex-col max-h-[90dvh] overflow-y-auto" onClick={e => e.stopPropagation()}>
              <div className="p-6 pb-4 border-b border-outline-variant">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-headline-md font-bold text-on-background">Add New Driver</h3>
                    <p className="text-body-sm text-secondary mt-1">Step {addStep + 1} of 2</p>
                  </div>
                  <button onClick={() => { setAddModalOpen(false); setAddStep(0); setAddError('') }} className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center hover:bg-surface-container-high transition-colors">
                    <Icon name="close" className="text-[18px]" />
                  </button>
                </div>
                <div className="flex gap-2 mt-4">
                  <div className={`flex-1 h-1 rounded-full ${addStep === 0 ? 'bg-primary' : 'bg-primary/30'}`} />
                  <div className={`flex-1 h-1 rounded-full ${addStep === 1 ? 'bg-primary' : 'bg-outline-variant'}`} />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {addError && <div className="p-3 rounded-lg bg-error/10 text-error text-body-sm">{addError}</div>}

                {addStep === 0 ? (
                  <>
                    <div>
                      <label className="block text-body-sm font-semibold text-secondary mb-1">Full Name *</label>
                      <input name="name" value={addForm.name} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="e.g. Priya Sharma" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-body-sm font-semibold text-secondary mb-1">Email *</label>
                        <input name="email" type="email" value={addForm.email} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="driver@email.com" />
                      </div>
                      <div>
                        <label className="block text-body-sm font-semibold text-secondary mb-1">Phone *</label>
                        <input name="phone" value={addForm.phone} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="+91 98765 43210" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-body-sm font-semibold text-secondary mb-1">Password *</label>
                      <input name="password" type="password" value={addForm.password} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="Min 6 characters" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-body-sm font-semibold text-secondary mb-1">Region *</label>
                      <input value="Delhi NCR" disabled
                        className="w-full bg-surface-container-low border border-outline-variant rounded-lg px-4 py-2.5 font-body-md text-secondary cursor-not-allowed" />
                    </div>
                    <div className="relative">
                      <label className="block text-body-sm font-semibold text-secondary mb-1">City *</label>
                      <input
                        value={cityDropdownOpen ? citySearch : addForm.city}
                        onChange={(e) => { setCitySearch(e.target.value); setCityDropdownOpen(true) }}
                        onFocus={() => { setCitySearch(addForm.city); setCityDropdownOpen(true) }}
                        onBlur={() => setTimeout(() => setCityDropdownOpen(false), 200)}
                        placeholder="Search or select city..."
                        className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none"
                      />
                      {cityDropdownOpen && (
                        <div className="absolute z-10 w-full mt-1 bg-white border border-outline-variant rounded-lg shadow-lg max-h-40 overflow-y-auto">
                          {ALLOWED_CITIES.filter(c => c.toLowerCase().includes((citySearch || addForm.city).toLowerCase())).map(c => (
                            <button key={c} type="button"
                              onMouseDown={() => { setAddForm(prev => ({ ...prev, city: c })); setCitySearch(''); setCityDropdownOpen(false) }}
                              className={`w-full text-left px-4 py-2.5 text-body-sm hover:bg-surface-container-low transition-colors ${addForm.city === c ? 'bg-primary/5 font-bold' : ''}`}>
                              {c}
                            </button>
                          ))}
                          {ALLOWED_CITIES.filter(c => c.toLowerCase().includes((citySearch || addForm.city).toLowerCase())).length === 0 && (
                            <p className="px-4 py-3 text-body-sm text-secondary">No matching cities</p>
                          )}
                        </div>
                      )}
                    </div>
                    </div>
                    <div>
                      <label className="block text-body-sm font-semibold text-secondary mb-1">Gender</label>
                      <select name="gender" value={addForm.gender} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none">
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-body-sm font-semibold text-secondary mb-1">Vehicle Type</label>
                      <select name="vehicleType" value={addForm.vehicleType} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none">
                        <option value="bike">Bike</option>
                        <option value="auto">Auto</option>
                        <option value="cab">Cab</option>
                        <option value="cab_ev">Cab EV</option>
                        <option value="cab_xl">Cab XL</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-body-sm font-semibold text-secondary mb-1">Make</label>
                        <input name="vehicleMake" value={addForm.vehicleMake} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="e.g. Honda" />
                      </div>
                      <div>
                        <label className="block text-body-sm font-semibold text-secondary mb-1">Model</label>
                        <input name="vehicleModel" value={addForm.vehicleModel} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="e.g. Activa 6G" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-body-sm font-semibold text-secondary mb-1">Year</label>
                        <input name="vehicleYear" type="number" min="2000" max="2030" value={addForm.vehicleYear} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="2024" />
                      </div>
                      <div>
                        <label className="block text-body-sm font-semibold text-secondary mb-1">Color</label>
                        <input name="vehicleColor" value={addForm.vehicleColor} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="White" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-body-sm font-semibold text-secondary mb-1">Plate Number</label>
                      <input name="vehiclePlate" value={addForm.vehiclePlate} onChange={handleAddChange} className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2.5 font-body-md focus:ring-2 focus:ring-primary/20 outline-none" placeholder="DL 01 AB 1234" />
                    </div>
                    <p className="text-body-sm text-secondary italic">Vehicle details are optional — can be added later.</p>
                  </>
                )}
              </div>

              <div className="p-6 border-t border-outline-variant bg-surface-container-lowest flex gap-3">
                {addStep > 0 && (
                  <button onClick={() => setAddStep(0)}
                    className="flex-1 py-3 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">Back</button>
                )}
                <button
                  onClick={addStep === 0 ? () => {
                    const required = ['name', 'email', 'phone', 'password', 'city']
                    const missing = required.find(k => !addForm[k].trim())
                    if (missing) { setAddError(`${missing.charAt(0).toUpperCase() + missing.slice(1)} is required.`); return }
                    if (!ALLOWED_CITIES.includes(addForm.city)) { setAddError('Please select a valid city from the list.'); return }
                    setAddError(''); setAddStep(1)
                  } : handleAddDriver}
                  disabled={addLoading}
                  className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold hover:shadow-md transition-all active:scale-[0.98] disabled:opacity-50">
                  {addLoading ? 'Creating...' : addStep === 0 ? 'Next: Vehicle Info' : 'Create Driver'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
