import { useState, useEffect, useCallback, useRef } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'

const statusStyle = {
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  suspended: 'bg-red-50 text-red-700 border border-red-100',
  inactive: 'bg-secondary-container text-secondary border border-outline-variant',
}

function getInitials(name) {
  return name ? name.split(' ').map(n => n[0]).join('') : ''
}

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      <td className="px-6 py-4"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-gray-200" /><div><div className="h-4 w-28 bg-gray-200 rounded mb-1" /><div className="h-3 w-36 bg-gray-200 rounded" /></div></div></td>
      <td className="px-6 py-4"><div className="h-4 w-24 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4"><div className="h-4 w-20 bg-gray-200 rounded" /></td>
      <td className="px-6 py-4 text-right"><div className="h-4 w-16 bg-gray-200 rounded ml-auto" /></td>
      <td className="px-6 py-4 text-center"><div className="h-4 w-8 bg-gray-200 rounded mx-auto" /></td>
      <td className="px-6 py-4 text-center"><div className="h-4 w-12 bg-gray-200 rounded mx-auto" /></td>
      <td className="px-6 py-4"><div className="h-6 w-16 bg-gray-200 rounded-full" /></td>
      <td className="px-6 py-4 text-right"><div className="flex justify-end gap-2"><div className="w-9 h-9 bg-gray-200 rounded-lg" /><div className="w-9 h-9 bg-gray-200 rounded-lg" /><div className="w-9 h-9 bg-gray-200 rounded-lg" /></div></td>
    </tr>
  )
}

export default function Customers() {
  const { socket } = useSocket()
  const [customers, setCustomers] = useState([])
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
  const [selectedCustomer, setSelectedCustomer] = useState(null)

  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', city: '' })
  const [editSaving, setEditSaving] = useState(false)

  const [blockDialog, setBlockDialog] = useState({ open: false, customer: null })
  const [blockLoading, setBlockLoading] = useState(false)
  const [infoCard, setInfoCard] = useState(null)

  const fetchCustomers = useCallback(async (pageNum, search, city, status) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ page: pageNum, limit: 10 })
      if (search) params.append('search', search)
      if (city) params.append('city', city)
      if (status) params.append('status', status)
      const res = await api.get(`/customers?${params.toString()}`)
      setCustomers(res.data.data)
      setPagination(res.data.pagination)
    } catch (err) {
      setError('Unable to load customers.')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get('/customers/stats')
      setStats(res.data.data)
    } catch {}
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])

  useEffect(() => {
    fetchCustomers(page, searchQuery, cityFilter, statusFilter)
  }, [page, fetchCustomers])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['users', 'customer_wallets', 'rides'].includes(event.table)) return
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, page, searchQuery, cityFilter, statusFilter, fetchCustomers, fetchStats])

  const debouncedSearch = useCallback((q) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setPage(1)
      fetchCustomers(1, q, cityFilter, statusFilter)
    }, 300)
  }, [cityFilter, statusFilter, fetchCustomers])

  const handleSearchChange = (e) => {
    const v = e.target.value
    setSearchQuery(v)
    debouncedSearch(v)
  }

  const handleSearchEnter = (e) => {
    if (e.key === 'Enter') {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      setPage(1)
      fetchCustomers(1, searchQuery, cityFilter, statusFilter)
    }
  }

  const handleFilterChange = (setter) => (e) => {
    setter(e.target.value)
    setPage(1)
    const newCity = setter === setCityFilter ? e.target.value : cityFilter
    const newStatus = setter === setStatusFilter ? e.target.value : statusFilter
    fetchCustomers(1, searchQuery, newCity, newStatus)
  }

  const openDrawer = async (customer) => {
    try {
      const res = await api.get(`/customers/${customer.id}`)
      setSelectedCustomer(res.data.data)
    } catch {
      setSelectedCustomer(customer)
    }
    setDrawerOpen(true)
  }

  const openEdit = (customer) => {
    setEditForm({ name: customer.name || '', email: customer.email || '', phone: customer.phone || '', city: customer.city || '' })
    setSelectedCustomer(customer)
    setEditOpen(true)
  }

  const handleEditSave = async () => {
    setEditSaving(true)
    try {
      await api.put(`/customers/${selectedCustomer.id}`, editForm)
      setEditOpen(false)
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update customer')
    } finally {
      setEditSaving(false)
    }
  }

  const openBlockDialog = (customer) => {
    setBlockDialog({ open: true, customer })
  }

  const handleBlock = async () => {
    setBlockLoading(true)
    try {
      await api.post(`/customers/${blockDialog.customer.id}/block`)
      setBlockDialog({ open: false, customer: null })
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to block customer')
    } finally {
      setBlockLoading(false)
    }
  }

  const handleActivate = async (customer) => {
    try {
      await api.post(`/customers/${customer.id}/activate`)
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to activate customer')
    }
  }

  const handleExport = async () => {
    try {
      const res = await api.get('/customers/export', { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'customers.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      alert('Failed to export customers')
    }
  }

  const kpis = [
    { key: 'total', label: 'Total Customers', value: stats?.totalCustomers?.toLocaleString('en-IN') || '...', trend: `${stats?.totalCustomers || 0} total`, color: 'primary', icon: 'group', info: 'Total number of registered customers (riders) on the platform. Includes all accounts regardless of status — active, blocked, or inactive. This is the cumulative count of every customer who has signed up.' },
    { key: 'active', label: 'Active This Week', value: stats?.activeThisWeek?.toLocaleString('en-IN') || '...', trend: 'Last 7 days', color: 'blue-500', icon: 'bolt', info: 'Number of customers who have completed at least one ride in the past 7 days. This is a rolling metric that refreshes daily. A healthy active rate indicates strong platform engagement.' },
    { key: 'new', label: 'New Registrations', value: stats?.newRegistrationsToday?.toString() || '...', trend: 'Today', color: 'orange-500', icon: 'person_add', info: 'Number of new customer accounts created today (since midnight IST). Resets daily. Spikes may correlate with marketing campaigns or referral pushes.' },
    { key: 'rating', label: 'Average Rating', value: stats?.averageRating ? Number(stats.averageRating).toFixed(2) : '...', trend: 'Out of 5', color: 'amber-500', icon: 'star', suffix: '/5', info: 'Average rating given by customers to drivers across all completed rides (out of 5). Calculated from ride feedback submissions only. A declining trend may indicate service quality issues.' },
  ]

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? ((pagination.page - 1) * pagination.limit) + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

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
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Customer Management</h2>
          <p className="text-body-md text-secondary mt-1">Oversee and manage your platform's passenger base.</p>
        </div>
        <button onClick={handleExport} className="flex items-center gap-2 bg-white border border-outline-variant px-4 py-2 rounded-xl text-on-surface font-semibold hover:shadow-sm transition-all active:scale-[0.98]">
          <Icon name="download" className="text-[20px]" />
          Export CSV
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {kpis.map((kpi, i) => (
          <div key={i} className="bg-white p-6 rounded-xl border border-outline-variant shadow-[0px_4px_12px_rgba(0,0,0,0.02)] cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex justify-between items-start mb-4">
              <div className={`p-2 bg-${kpi.color}/5 rounded-lg text-${kpi.color}`}>
                <Icon name={kpi.icon} />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-label-md text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold">{kpi.trend}</span>
                <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === kpi.key ? null : kpi.key) }}
                  className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                  <span className="text-[12px] font-bold">i</span>
                </button>
              </div>
            </div>
            <p className="text-label-md font-label-md text-secondary uppercase tracking-wider text-[11px]">{kpi.label}</p>
            <h3 className="text-display font-display text-on-background mt-1">
              {kpi.value}{kpi.suffix && <span className="text-headline-md text-secondary">{kpi.suffix}</span>}
            </h3>
            {infoCard === kpi.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {kpi.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-outline-variant mb-6 flex flex-wrap gap-4 items-center">
        <div className="relative flex-1 min-w-0">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[20px]" />
          <input
            className="w-full pl-10 pr-4 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-body-md transition-all"
            placeholder="Search by name, ID or phone..."
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            onKeyDown={handleSearchEnter}
          />
          {searchQuery && (
            <button onClick={() => { setSearchQuery(''); setPage(1); fetchCustomers(1, '', cityFilter, statusFilter) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface">
              <Icon name="close" className="text-[18px]" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <select
            className="border border-outline-variant rounded-lg px-3 py-2 text-body-md bg-white focus:ring-2 focus:ring-primary/20 outline-none"
            value={cityFilter}
            onChange={handleFilterChange(setCityFilter)}
          >
            <option value="">All Cities</option><option>Mumbai</option><option>Bengaluru</option><option>Delhi</option><option>Hyderabad</option>
          </select>
          <select
            className="border border-outline-variant rounded-lg px-3 py-2 text-body-md bg-white focus:ring-2 focus:ring-primary/20 outline-none"
            value={statusFilter}
            onChange={handleFilterChange(setStatusFilter)}
          >
            <option value="">All Status</option><option value="active">Active</option><option value="suspended">Blocked</option><option value="inactive">Inactive</option>
          </select>
          <button className="p-2 bg-primary/5 text-primary rounded-lg hover:bg-primary/10 transition-colors"
            onClick={() => { setPage(1); fetchCustomers(1, searchQuery, cityFilter, statusFilter) }}>
            <Icon name="filter_list" />
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-outline-variant overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                {['Photo & Name', 'Phone Number', 'City', 'Wallet', 'Rides', 'Rating', 'Status', 'Actions'].map((h) => (
                  <th key={h} className={`px-6 py-4 font-label-md text-label-md text-secondary uppercase tracking-wider ${h === 'Wallet' || h === 'Actions' ? 'text-right' : ''} ${h === 'Rides' || h === 'Rating' ? 'text-center' : ''}`}>{h}</th>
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
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <Icon name="error_outline" className="text-[40px] text-error/40 mx-auto mb-3" />
                    <p className="text-body-md text-secondary mb-3">{error}</p>
                    <button onClick={() => fetchCustomers(page, searchQuery, cityFilter, statusFilter)}
                      className="px-4 py-2 bg-primary text-on-primary rounded-lg text-body-sm font-bold hover:shadow-md transition-all">
                      Retry
                    </button>
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <Icon name="search_off" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                    <p className="text-body-md text-secondary">No customers found</p>
                    {(searchQuery || cityFilter || statusFilter) && (
                      <button onClick={() => { setSearchQuery(''); setCityFilter(''); setStatusFilter(''); setPage(1); fetchCustomers(1, '', '', '') }}
                        className="mt-3 px-4 py-2 bg-primary/10 text-primary rounded-lg text-body-sm font-bold hover:bg-primary/20 transition-colors">
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F5F3FF] transition-colors cursor-pointer" onClick={() => openDrawer(c)}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-surface-container-highest flex items-center justify-center text-xs font-bold">{getInitials(c.name)}</div>
                        <div>
                          <div className="font-semibold text-on-background">{c.name}</div>
                          <div className="text-body-sm text-secondary">{c.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono-data">{c.phone}</td>
                    <td className="px-6 py-4 text-body-md">{c.city}</td>
                    <td className="px-6 py-4 font-mono-data text-right">₹{c.walletBalance?.toLocaleString('en-IN', { minimumFractionDigits: 2 }) || '0.00'}</td>
                    <td className="px-6 py-4 text-body-md text-center">{c.totalRides}</td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Icon name="star" className="text-amber-500 text-[16px]" filled />
                        <span className="font-semibold">{Number(c.avgRating).toFixed(2)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${statusStyle[c.status] || statusStyle.active} px-3 py-1 rounded-full text-[12px] font-bold`}>{c.status?.charAt(0).toUpperCase() + c.status?.slice(1)}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                        <button className="p-2 hover:bg-surface-container rounded-lg text-primary transition-colors" onClick={() => openDrawer(c)} title="View Details">
                          <Icon name="visibility" />
                        </button>
                        <button className="p-2 hover:bg-surface-container rounded-lg text-secondary transition-colors" onClick={() => openEdit(c)} title="Edit Customer">
                          <Icon name="edit" />
                        </button>
                        {c.status === 'suspended' ? (
                          <button className="p-2 hover:bg-emerald-100 rounded-lg text-emerald-600 transition-colors" onClick={() => handleActivate(c)} title="Activate Customer">
                            <Icon name="check_circle" />
                          </button>
                        ) : (
                          <button className="p-2 hover:bg-error/10 rounded-lg text-error transition-colors" onClick={() => openBlockDialog(c)} title="Block Customer">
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
          <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex justify-between items-center">
            <span className="text-label-md font-label-md text-secondary">
              Showing {showStart} to {showEnd} of {pagination.total?.toLocaleString('en-IN')} customers
            </span>
            <div className="flex gap-1 items-center">
              <button
                className="p-2 border border-outline-variant rounded-lg hover:bg-white transition-colors disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
              >
                <Icon name="chevron_left" className="text-[20px]" />
              </button>
              {getPageNumbers().map((p, i) => (
                p === '...' ? (
                  <span key={`dots-${i}`} className="px-2 text-secondary">...</span>
                ) : (
                  <button
                    key={p}
                    className={`px-4 py-1 border ${p === page ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant hover:bg-white'} rounded-lg text-body-sm font-bold`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                )
              ))}
              <button
                className="p-2 border border-outline-variant rounded-lg hover:bg-white transition-colors disabled:opacity-40"
                disabled={page >= totalPages}
                onClick={() => setPage(p => p + 1)}
              >
                <Icon name="chevron_right" className="text-[20px]" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Side Drawer */}
      {drawerOpen && selectedCustomer && (
        <>
          <div className="fixed inset-0 bg-on-background/20 backdrop-blur-sm z-[60]" onClick={() => setDrawerOpen(false)} />
          <div className="fixed top-0 right-0 h-full w-full sm:w-[450px] bg-white shadow-2xl z-[70] border-l border-outline-variant">
            <div className="flex flex-col h-full">
              <div className="p-6 border-b border-outline-variant flex items-center justify-between">
                <h3 className="font-headline-md text-headline-md font-bold text-on-background">Customer Profile</h3>
                <button className="p-2 hover:bg-surface-container rounded-full transition-colors" onClick={() => setDrawerOpen(false)}>
                  <Icon name="close" />
                </button>
              </div>
              <div className="p-8 flex-1 overflow-y-auto">
                <div className="flex flex-col items-center text-center mb-8">
                  <div className="w-24 h-24 rounded-full bg-surface-container-highest flex items-center justify-center text-2xl font-bold mb-4 ring-4 ring-primary-container/20">
                    {getInitials(selectedCustomer.name)}
                  </div>
                  <h4 className="text-headline-md font-bold">{selectedCustomer.name}</h4>
                  <p className="text-secondary">{selectedCustomer.city || '—'}</p>
                  <div className="mt-4">
                    <span className={`${statusStyle[selectedCustomer.status] || statusStyle.active} px-3 py-1 rounded-full text-[12px] font-bold`}>{selectedCustomer.status?.charAt(0).toUpperCase() + selectedCustomer.status?.slice(1)} Account</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mb-8">
                  <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                    <div className="text-label-md text-secondary uppercase font-bold tracking-wider mb-1">Total Rides</div>
                    <div className="text-headline-md font-display">{selectedCustomer.totalRides}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                    <div className="text-label-md text-secondary uppercase font-bold tracking-wider mb-1">Wallet Balance</div>
                    <div className="text-headline-md font-display">₹{selectedCustomer.wallet?.balance?.toLocaleString('en-IN', { minimumFractionDigits: 2 }) || selectedCustomer.walletBalance?.toLocaleString('en-IN', { minimumFractionDigits: 2 }) || '0.00'}</div>
                  </div>
                </div>
                <div className="space-y-6">
                  <div>
                    <h5 className="font-label-md text-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2">Contact Details</h5>
                    <div className="space-y-2">
                      <div className="flex justify-between"><span className="text-secondary">Email</span><span className="font-medium">{selectedCustomer.email}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Phone</span><span className="font-medium">{selectedCustomer.phone}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Gender</span><span className="font-medium capitalize">{selectedCustomer.gender || '—'}</span></div>
                      <div className="flex justify-between"><span className="text-secondary">Joined</span><span className="font-medium">{selectedCustomer.createdAt ? new Date(selectedCustomer.createdAt).toLocaleDateString('en-IN') : '—'}</span></div>
                    </div>
                  </div>
                  {selectedCustomer.rides && selectedCustomer.rides.length > 0 && (
                    <div>
                      <h5 className="font-label-md text-label-md text-secondary uppercase tracking-widest mb-3 border-b pb-2">Recent Rides</h5>
                      <div className="space-y-2">
                        {selectedCustomer.rides.map(r => (
                          <div key={r.id} className="flex justify-between items-center p-2 rounded-lg bg-surface-container-low">
                            <div>
                              <p className="text-body-sm font-semibold">#{r.rideNumber}</p>
                              <p className="text-[10px] text-secondary">{new Date(r.createdAt).toLocaleDateString('en-IN')}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-body-sm font-bold">₹{r.fareFinal || 0}</p>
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
                <button onClick={() => { setDrawerOpen(false); openEdit(selectedCustomer) }}
                  className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold hover:shadow-lg transition-all active:scale-[0.98]">Edit Profile</button>
                {selectedCustomer.status === 'suspended' ? (
                  <button onClick={async () => { await handleActivate(selectedCustomer); setDrawerOpen(false) }}
                    className="flex-1 py-3 bg-white border border-emerald-500 text-emerald-600 rounded-xl font-bold hover:bg-emerald-50 transition-all">Activate User</button>
                ) : (
                  <button onClick={() => { setDrawerOpen(false); openBlockDialog(selectedCustomer) }}
                    className="flex-1 py-3 bg-white border border-error text-error rounded-xl font-bold hover:bg-error/5 transition-all">Block User</button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Edit Modal */}
      {editOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setEditOpen(false)} />
          <div className="fixed inset-0 flex items-center justify-center z-[90] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto border border-outline-variant" onClick={e => e.stopPropagation()}>
              <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
                <h3 className="font-headline-md font-bold text-on-background">Edit Customer</h3>
                <button onClick={() => setEditOpen(false)} className="p-1 hover:bg-surface-container rounded-lg"><Icon name="close" className="text-[20px]" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="text-label-md text-secondary uppercase tracking-wider block mb-1.5">Name</label>
                  <input className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
                </div>
                <div>
                  <label className="text-label-md text-secondary uppercase tracking-wider block mb-1.5">Email</label>
                  <input className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} />
                </div>
                <div>
                  <label className="text-label-md text-secondary uppercase tracking-wider block mb-1.5">Phone</label>
                  <input className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} />
                </div>
                <div>
                  <label className="text-label-md text-secondary uppercase tracking-wider block mb-1.5">City</label>
                  <select className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                    value={editForm.city} onChange={e => setEditForm(f => ({ ...f, city: e.target.value }))}>
                    <option value="">Select City</option><option>Mumbai</option><option>Bengaluru</option><option>Delhi</option><option>Hyderabad</option>
                  </select>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-outline-variant flex justify-end gap-3">
                <button onClick={() => setEditOpen(false)} className="px-4 py-2 border border-outline-variant rounded-lg text-body-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleEditSave} disabled={editSaving}
                  className="px-6 py-2 bg-primary text-on-primary rounded-lg text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Block Confirmation Dialog */}
      {blockDialog.open && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setBlockDialog({ open: false, customer: null })} />
          <div className="fixed inset-0 flex items-center justify-center z-[90] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-outline-variant p-6" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-center w-12 h-12 rounded-full bg-error/10 mx-auto mb-4">
                <Icon name="block" className="text-error text-[24px]" />
              </div>
              <h3 className="font-headline-md font-bold text-on-background text-center mb-2">Block Customer?</h3>
              <p className="text-body-md text-secondary text-center mb-6">This customer won't be able to book rides.</p>
              <div className="flex gap-3">
                <button onClick={() => setBlockDialog({ open: false, customer: null })}
                  className="flex-1 py-2.5 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleBlock} disabled={blockLoading}
                  className="flex-1 py-2.5 bg-error text-on-error rounded-xl text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {blockLoading ? 'Blocking...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
