import { useState, useEffect, useCallback, useRef } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'
import { useSocket } from '../contexts/SocketContext'

const statusColors = {
  active: 'bg-green-100 text-green-700 border border-green-200',
  expired: 'bg-gray-100 text-gray-600 border border-gray-200',
  disabled: 'bg-red-100 text-red-700 border border-red-200',
}
const statusLabels = { active: 'Active', expired: 'Expired', disabled: 'Disabled' }

function formatCurrency(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function formatDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      {[1,2,3,4,5,6,7,8].map(i => (
        <td key={i} className="px-6 py-4"><div className={`h-4 bg-gray-200 rounded ${i === 1 ? 'w-24' : i === 4 ? 'w-16' : 'w-20'}`} /></td>
      ))}
    </tr>
  )
}

const emptyForm = { code: '', description: '', discountType: 'percentage', discountValue: '', maxDiscount: '', minFare: '', maxUsage: '', validFrom: '', validUntil: '', applicableCity: '' }

export default function Coupons() {
  const { socket } = useSocket()
  const [stats, setStats] = useState(null)
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(15)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const searchTimer = useRef(null)

  const [statusFilter, setStatusFilter] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({ ...emptyForm })
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState('')

  const [editOpen, setEditOpen] = useState(false)
  const [editCoupon, setEditCoupon] = useState(null)
  const [editForm, setEditForm] = useState({ description: '', maxDiscount: '', minFare: '', applicableCity: '' })
  const [editLoading, setEditLoading] = useState(false)

  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [analyticsData, setAnalyticsData] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)

  const [infoCard, setInfoCard] = useState(null)

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/coupons/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  const fetchCoupons = useCallback(async (pageNum, search, sort, order, status, pgLimit) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: pageNum, limit: pgLimit || 15, sortBy: sort, sortOrder: order })
      if (search) params.append('search', search)
      if (status) params.append('status', status)
      const { data } = await api.get(`/coupons?${params.toString()}`)
      if (data.success) {
        setCoupons(data.data)
        setPagination(data.pagination)
      }
    } catch {} finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])
  useEffect(() => { fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit) }, [page, sortBy, sortOrder, statusFilter, limit, fetchCoupons])

  useEffect(() => {
    if (!socket) return
    const handler = () => { fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit); fetchStats() }
    socket.on('coupon:update', handler)
    return () => { socket.off('coupon:update', handler) }
  }, [socket, page, searchQuery, sortBy, sortOrder, statusFilter, limit, fetchCoupons, fetchStats])

  const debouncedSearch = useCallback((q) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setPage(1)
      fetchCoupons(1, q, sortBy, sortOrder, statusFilter, limit)
    }, 300)
  }, [sortBy, sortOrder, statusFilter, limit, fetchCoupons])

  const handleSearchChange = (e) => { setSearchQuery(e.target.value); debouncedSearch(e.target.value) }

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (statusFilter) params.append('status', statusFilter)
      if (searchQuery) params.append('search', searchQuery)
      const { data } = await api.get(`/coupons/export?${params.toString()}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([data]))
      const link = document.createElement('a')
      link.href = url; link.setAttribute('download', 'coupons.csv')
      document.body.appendChild(link); link.click(); link.remove()
      window.URL.revokeObjectURL(url)
    } catch { alert('Failed to export coupons') }
  }

  const handleCreate = async () => {
    setCreateLoading(true)
    setCreateError('')
    try {
      await api.post('/coupons', createForm)
      setCreateOpen(false)
      setCreateForm({ ...emptyForm })
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) { setCreateError(err.response?.data?.message || 'Failed to create coupon') } finally { setCreateLoading(false) }
  }

  const handleEdit = async () => {
    setEditLoading(true)
    try {
      await api.put(`/coupons/${editCoupon.id}`, editForm)
      setEditOpen(false)
      setEditCoupon(null)
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) { alert(err.response?.data?.message || 'Failed to update coupon') } finally { setEditLoading(false) }
  }

  const handleToggleStatus = async (coupon, newStatus) => {
    try {
      await api.patch(`/coupons/${coupon.id}/status`, { status: newStatus })
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) { alert(err.response?.data?.message || 'Failed to change status') }
  }

  const handleDelete = async (coupon) => {
    if (!window.confirm(`Delete coupon "${coupon.code}"? This cannot be undone.`)) return
    try {
      await api.delete(`/coupons/${coupon.id}`)
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) { alert(err.response?.data?.message || 'Failed to delete coupon') }
  }

  const openAnalytics = async (coupon) => {
    setAnalyticsOpen(true)
    setAnalyticsLoading(true)
    setAnalyticsData(null)
    try {
      const { data } = await api.get(`/coupons/analytics/${coupon.id}`)
      if (data.success) setAnalyticsData(data.data)
    } catch {} finally { setAnalyticsLoading(false) }
  }

  const openEdit = (coupon) => {
    setEditCoupon(coupon)
    setEditForm({ description: coupon.description || '', maxDiscount: coupon.maxDiscount || '', minFare: coupon.minFare || '', applicableCity: coupon.applicableCity || '' })
    setEditOpen(true)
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

  const getDiscountDisplay = (c) => {
    if (c.discountType === 'percentage') return `${c.discountValue}% Off`
    return `${formatCurrency(c.discountValue)} Off`
  }

  const activeFilterCount = statusFilter ? 1 : 0

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Coupons & Promotions</h2>
          <p className="text-body-md text-secondary mt-1">Manage and monitor marketing campaigns and rider incentives.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={handleExport} className="flex items-center gap-2 border border-outline-variant px-4 py-2 rounded-xl text-body-sm font-medium bg-white hover:bg-surface-container-low transition-colors">
            <Icon name="download" className="text-sm" /> Export CSV
          </button>
          <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl text-body-sm font-medium hover:opacity-95 transition-opacity">
            <Icon name="add" className="text-sm" /> Create New Coupon
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { key: 'active', label: 'Active Coupons', value: stats?.activeCoupons?.toLocaleString('en-IN') ?? '...', icon: 'local_offer', badge: stats?.disabledCoupons ? `${stats.disabledCoupons} disabled` : null, info: 'Total coupons with status ACTIVE. Includes coupons within their valid date range that have not been manually disabled or expired by reaching their usage limit.' },
          { key: 'redeemed', label: 'Total Redeemed', value: stats?.totalRedemptions?.toLocaleString('en-IN') ?? '...', icon: 'redeem', info: 'Cumulative count of all coupon redemptions across all coupons. Each time a customer applies a valid coupon to a ride, the counter increments.' },
          { key: 'revenue', label: 'Revenue Impact', value: formatCurrency(stats?.totalDiscountGiven), icon: 'account_balance_wallet', badge: stats?.expiringSoon ? `${stats.expiringSoon} expiring soon` : null, info: 'Total monetary value of all discounts given through coupons. This represents revenue foregone due to coupon campaigns.\n\nThe "expiring soon" badge shows active coupons expiring within the next 7 days.' },
        ].map((kpi, i) => (
          <div key={i} className="glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary"><Icon name={kpi.icon} /></div>
              <div className="flex items-center gap-2">
                {kpi.badge && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">{kpi.badge}</span>}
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

      {/* Search + Sort */}
      <div className="glass-card p-4 rounded-xl shadow-sm flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-0 sm:min-w-[300px] relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input className="w-full bg-surface border border-outline-variant rounded-lg pl-10 pr-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none"
            placeholder="Search by code, description, city..." type="text" value={searchQuery} onChange={handleSearchChange} />
          {searchQuery && (
            <button onClick={() => { setSearchQuery(''); setPage(1); fetchCoupons(1, '', sortBy, sortOrder, statusFilter, limit) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface">
              <Icon name="close" className="text-[18px]" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select className="bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            value={`${sortBy}:${sortOrder}`} onChange={e => { const [f, o] = e.target.value.split(':'); setSortBy(f); setSortOrder(o); setPage(1) }}>
            <option value="createdAt:desc">Newest First</option>
            <option value="createdAt:asc">Oldest First</option>
            <option value="code:asc">Code A-Z</option>
            <option value="code:desc">Code Z-A</option>
            <option value="expiry:asc">Expiring Soonest</option>
            <option value="expiry:desc">Expiring Latest</option>
            <option value="usage:desc">Most Used</option>
            <option value="usage:asc">Least Used</option>
          </select>
          <select className="bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            value={limit} onChange={e => { setLimit(Number(e.target.value)); setPage(1) }}>
            <option value={15}>15 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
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
            <h3 className="font-headline-sm font-bold text-on-background">Filter Coupons</h3>
            <button onClick={() => setFilterOpen(false)} className="p-1 hover:bg-surface-container rounded-full"><Icon name="close" className="text-[18px]" /></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Status</label>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                <option value="">All</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={() => { setStatusFilter(''); setPage(1) }} className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-bold hover:bg-surface-container-low transition-colors">Clear All</button>
            <button onClick={() => { setPage(1); setFilterOpen(false) }} className="px-6 py-2 bg-primary text-on-primary rounded-lg text-sm font-bold hover:shadow-md transition-all">Apply Filters</button>
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-outline-variant overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                {['Coupon Code', 'Type', 'Description', 'Usage', 'Expiry Date', 'Status', 'Actions'].map(h => (
                  <th key={h} className="px-6 py-4 text-[11px] font-bold text-secondary uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {loading ? (
                <><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /></>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <Icon name="search_off" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                    <p className="text-secondary">No coupons found</p>
                    {(searchQuery || activeFilterCount > 0) && (
                      <button onClick={() => { setSearchQuery(''); setStatusFilter(''); setPage(1) }}
                        className="mt-3 px-4 py-2 bg-primary/10 text-primary rounded-lg text-sm font-bold hover:bg-primary/20 transition-colors">Clear Filters</button>
                    )}
                  </td>
                </tr>
              ) : (
                coupons.map(c => (
                  <tr key={c.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-mono-data bg-surface-container-low px-3 py-1 rounded-lg text-primary font-bold text-[13px]">{c.code}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-bold">{getDiscountDisplay(c)}</div>
                      {c.maxDiscount && <div className="text-[11px] text-secondary">Max discount {formatCurrency(c.maxDiscount)}</div>}
                      {c.minFare && <div className="text-[11px] text-secondary">Min fare {formatCurrency(c.minFare)}</div>}
                    </td>
                    <td className="px-6 py-4 text-sm text-secondary max-w-[200px] truncate">{c.description}</td>
                    <td className="px-6 py-4">
                      {c.maxUsage ? (
                        <div>
                          <div className="text-sm font-bold">{(c.currentUsage || 0).toLocaleString('en-IN')} / {c.maxUsage.toLocaleString('en-IN')}</div>
                          <div className="w-20 h-1.5 bg-surface-container-highest rounded-full mt-1 overflow-hidden">
                            <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(((c.currentUsage || 0) / c.maxUsage) * 100, 100)}%` }} />
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-secondary">No Limit</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{formatDate(c.validUntil)}</div>
                      {new Date(c.validUntil) < new Date() && <div className="text-[11px] text-red-500 font-bold">Expired</div>}
                      {new Date(c.validUntil) > new Date() && new Date(c.validUntil) < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) && <div className="text-[11px] text-amber-600 font-bold">Expiring soon</div>}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`${statusColors[c.status] || ''} px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1`}>
                        {statusLabels[c.status] || c.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openAnalytics(c)} className="p-2 hover:bg-surface-container rounded-lg text-primary transition-colors" title="Analytics">
                          <Icon name="analytics" className="text-[18px]" />
                        </button>
                        <button onClick={() => openEdit(c)} className="p-2 hover:bg-surface-container rounded-lg text-secondary transition-colors" title="Edit">
                          <Icon name="edit" className="text-[18px]" />
                        </button>
                        {c.status === 'active' ? (
                          <button onClick={() => handleToggleStatus(c, 'disabled')} className="p-2 hover:bg-red-50 rounded-lg text-red-500 transition-colors" title="Disable">
                            <Icon name="block" className="text-[18px]" />
                          </button>
                        ) : c.status === 'disabled' ? (
                          <button onClick={() => handleToggleStatus(c, 'active')} className="p-2 hover:bg-green-50 rounded-lg text-green-600 transition-colors" title="Activate">
                            <Icon name="check_circle" className="text-[18px]" />
                          </button>
                        ) : null}
                        <button onClick={() => handleDelete(c)} className="p-2 hover:bg-red-50 rounded-lg text-red-400 transition-colors" title="Delete">
                          <Icon name="delete" className="text-[18px]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && pagination.total > 0 && (
          <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-secondary">Showing {showStart} to {showEnd} of {pagination.total?.toLocaleString('en-IN')} coupons</span>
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

      {/* Create Coupon Dialog */}
      {createOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setCreateOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col m-0 sm:mx-4" onClick={e => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <h3 className="font-headline-md font-bold">Create New Coupon</h3>
                <button onClick={() => setCreateOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {createError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{createError}</div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Coupon Code *</label>
                    <input value={createForm.code} onChange={e => setCreateForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                      placeholder="e.g. SUMMER50"
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm font-mono-data outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Discount Type *</label>
                    <select value={createForm.discountType} onChange={e => setCreateForm(f => ({ ...f, discountType: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20">
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (₹)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Description *</label>
                  <input value={createForm.description} onChange={e => setCreateForm(f => ({ ...f, description: e.target.value }))}
                    placeholder="e.g. Summer special 50% off"
                    className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Discount Value *</label>
                    <input type="number" step="1" min="1" value={createForm.discountValue} onChange={e => setCreateForm(f => ({ ...f, discountValue: e.target.value }))}
                      placeholder={createForm.discountType === 'percentage' ? 'e.g. 50' : 'e.g. 100'}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Max Discount (₹)</label>
                    <input type="number" step="1" min="0" value={createForm.maxDiscount} onChange={e => setCreateForm(f => ({ ...f, maxDiscount: e.target.value }))}
                      placeholder="e.g. 200"
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Min Fare (₹)</label>
                    <input type="number" step="1" min="0" value={createForm.minFare} onChange={e => setCreateForm(f => ({ ...f, minFare: e.target.value }))}
                      placeholder="e.g. 150"
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Max Usage Limit *</label>
                    <input type="number" min="1" value={createForm.maxUsage} onChange={e => setCreateForm(f => ({ ...f, maxUsage: e.target.value }))}
                      placeholder="e.g. 1000"
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Applicable City</label>
                    <input value={createForm.applicableCity} onChange={e => setCreateForm(f => ({ ...f, applicableCity: e.target.value }))}
                      placeholder="Leave empty for all cities"
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Valid From *</label>
                    <input type="datetime-local" value={createForm.validFrom} onChange={e => setCreateForm(f => ({ ...f, validFrom: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Valid Until *</label>
                    <input type="datetime-local" value={createForm.validUntil} onChange={e => setCreateForm(f => ({ ...f, validUntil: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
              </div>
              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button onClick={() => setCreateOpen(false)} className="flex-1 py-2.5 border border-outline-variant rounded-xl text-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleCreate} disabled={createLoading || !createForm.code || !createForm.description || !createForm.discountValue || !createForm.maxUsage || !createForm.validFrom || !createForm.validUntil}
                  className="flex-1 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {createLoading ? 'Creating...' : 'Create Coupon'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Edit Coupon Dialog */}
      {editOpen && editCoupon && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setEditOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col m-0 sm:mx-4" onClick={e => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <div>
                  <h3 className="font-headline-md font-bold">Edit Coupon</h3>
                  <p className="text-sm text-secondary font-mono-data mt-1">{editCoupon.code}</p>
                </div>
                <button onClick={() => setEditOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Description</label>
                  <input value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))}
                    className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Max Discount (₹)</label>
                    <input type="number" step="1" min="0" value={editForm.maxDiscount} onChange={e => setEditForm(f => ({ ...f, maxDiscount: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Min Fare (₹)</label>
                    <input type="number" step="1" min="0" value={editForm.minFare} onChange={e => setEditForm(f => ({ ...f, minFare: e.target.value }))}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary uppercase tracking-wider mb-1">Applicable City</label>
                  <input value={editForm.applicableCity} onChange={e => setEditForm(f => ({ ...f, applicableCity: e.target.value }))}
                    placeholder="Leave empty for all cities"
                    className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                {editCoupon.currentUsage > 0 && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs">
                    This coupon has been used {editCoupon.currentUsage} time(s). Discount type and value cannot be changed.
                  </div>
                )}
              </div>
              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button onClick={() => setEditOpen(false)} className="flex-1 py-2.5 border border-outline-variant rounded-xl text-sm font-bold hover:bg-surface-container-low transition-colors">Cancel</button>
                <button onClick={handleEdit} disabled={editLoading}
                  className="flex-1 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {editLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Analytics Dialog */}
      {analyticsOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setAnalyticsOpen(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col m-0 sm:mx-4" onClick={e => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <div>
                  <h3 className="font-headline-md font-bold">Coupon Analytics</h3>
                  {analyticsData?.coupon && <p className="text-sm text-secondary font-mono-data mt-1">{analyticsData.coupon.code}</p>}
                </div>
                <button onClick={() => setAnalyticsOpen(false)} className="p-2 hover:bg-surface-container rounded-full"><Icon name="close" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {analyticsLoading ? (
                  <div className="p-12 text-center text-secondary">Loading analytics...</div>
                ) : analyticsData ? (
                  <>
                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {[
                        { label: 'Total Redemptions', value: analyticsData.stats.totalRedemptions.toLocaleString('en-IN'), icon: 'redeem' },
                        { label: 'Total Discount Given', value: formatCurrency(analyticsData.stats.totalDiscountGiven), icon: 'account_balance_wallet' },
                        { label: 'Unique Customers', value: analyticsData.stats.uniqueCustomers.toLocaleString('en-IN'), icon: 'people' },
                        { label: 'Usage Progress', value: `${analyticsData.stats.usagePercentage}%`, icon: 'trending_up' },
                      ].map((s, i) => (
                        <div key={i} className="p-4 rounded-xl bg-surface-container-low border border-outline-variant">
                          <div className="flex items-center gap-2 mb-2">
                            <Icon name={s.icon} className="text-primary text-[18px]" />
                            <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">{s.label}</span>
                          </div>
                          <div className="text-lg font-bold">{s.value}</div>
                        </div>
                      ))}
                    </div>

                    {/* Usage Progress Bar */}
                    {analyticsData.coupon && (
                      <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant">
                        <div className="flex justify-between text-sm mb-2">
                          <span className="font-bold">Usage Progress</span>
                          <span className="text-secondary">{analyticsData.stats.totalRedemptions} / {analyticsData.coupon.maxUsage}</span>
                        </div>
                        <div className="w-full h-3 bg-surface-container-highest rounded-full overflow-hidden">
                          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${Math.min(analyticsData.stats.usagePercentage, 100)}%` }} />
                        </div>
                      </div>
                    )}

                    {/* Daily Redemptions Chart */}
                    {analyticsData.dailyRedemptions.length > 0 && (
                      <div>
                        <h4 className="font-bold text-on-background mb-3">Redemption Trend (Last 30 Days)</h4>
                        <div className="flex items-end gap-1 h-24">
                          {analyticsData.dailyRedemptions.slice().reverse().map((d, i) => {
                            const maxCount = Math.max(...analyticsData.dailyRedemptions.map(x => x.count), 1)
                            return (
                              <div key={i} className="flex-1 flex flex-col items-center gap-1" title={`${d.date}: ${d.count} redemptions, ${formatCurrency(d.discount)} discount`}>
                                <div className="w-full bg-primary/20 hover:bg-primary/40 rounded-t transition-colors" style={{ height: `${(d.count / maxCount) * 100}%`, minHeight: '2px' }} />
                              </div>
                            )
                          })}
                        </div>
                        <div className="flex justify-between text-[10px] text-secondary font-mono-data mt-1">
                          <span>{analyticsData.dailyRedemptions[analyticsData.dailyRedemptions.length - 1]?.date?.split('T')[0]}</span>
                          <span>{analyticsData.dailyRedemptions[0]?.date?.split('T')[0]}</span>
                        </div>
                      </div>
                    )}

                    {/* Recent Redemptions */}
                    {analyticsData.recentRedemptions.length > 0 && (
                      <div>
                        <h4 className="font-bold text-on-background mb-3">Recent Redemptions</h4>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {analyticsData.recentRedemptions.map((r, i) => (
                            <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                              <div>
                                <div className="text-sm font-bold">{r.customer?.name || 'Unknown'}</div>
                                <div className="text-[11px] text-secondary">{r.customer?.phone}</div>
                              </div>
                              <div className="text-right">
                                <div className="text-sm font-bold text-primary">-{formatCurrency(r.discountAmount)}</div>
                                <div className="text-[11px] text-secondary">{formatDate(r.createdAt)}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {analyticsData.dailyRedemptions.length === 0 && analyticsData.recentRedemptions.length === 0 && (
                      <div className="p-8 text-center text-secondary">
                        <Icon name="bar_chart" className="text-[40px] text-secondary/30 mx-auto mb-3" />
                        <p>No redemption data yet for this coupon.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="p-8 text-center text-secondary">Failed to load analytics.</div>
                )}
              </div>
              <div className="p-6 border-t border-outline-variant flex-shrink-0">
                <button onClick={() => setAnalyticsOpen(false)} className="w-full py-2.5 border border-outline-variant rounded-xl text-sm font-bold hover:bg-surface-container-low transition-colors">Close</button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
