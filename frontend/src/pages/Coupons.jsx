import { useState, useEffect, useCallback, useRef } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import { formatDate as formatPreferenceDate } from '../lib/formatDate'
import { formatCurrency } from '../lib/formatCurrency'
import CouponAnalyticsModal from './CouponAnalyticsModal'
import CouponCreateModal from './CouponCreateModal'

function formatDate(d) {
  if (!d) return '—'
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? '—' : formatPreferenceDate(date)
}

const emptyForm = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  maxDiscount: '',
  minFare: '',
  maxUsage: '',
  validFrom: '',
  validUntil: '',
  applicableCity: '',
}

export default function Coupons() {
  const { socket } = useSocket()
  const { addToast } = useToast()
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
        setCoupons(data.data || [])
        setPagination(data.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
      }
    } catch {} finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
  }, [page, sortBy, sortOrder, statusFilter, limit, fetchCoupons])

  useEffect(() => {
    if (!socket) return
    const handler = () => {
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    }
    socket.on('coupon:update', handler)
    return () => {
      socket.off('coupon:update', handler)
    }
  }, [socket, page, searchQuery, sortBy, sortOrder, statusFilter, limit, fetchCoupons, fetchStats])

  const debouncedSearch = useCallback((q) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      setPage(1)
      fetchCoupons(1, q, sortBy, sortOrder, statusFilter, limit)
    }, 300)
  }, [sortBy, sortOrder, statusFilter, limit, fetchCoupons])

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value)
    debouncedSearch(e.target.value)
  }

  const handleExport = async () => {
    try {
      const params = new URLSearchParams()
      if (statusFilter) params.append('status', statusFilter)
      if (searchQuery) params.append('search', searchQuery)
      const { data } = await api.get(`/coupons/export?${params.toString()}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'coupons.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      addToast('Coupons exported successfully', 'success')
    } catch {
      addToast('Failed to export coupons', 'error')
    }
  }

  const handleCreate = async () => {
    setCreateLoading(true)
    setCreateError('')
    try {
      await api.post('/coupons', createForm)
      setCreateOpen(false)
      setCreateForm({ ...emptyForm })
      addToast('Promo coupon created successfully', 'success')
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create coupon')
    } finally {
      setCreateLoading(false)
    }
  }

  const handleEdit = async () => {
    setEditLoading(true)
    try {
      await api.put(`/coupons/${editCoupon.id}`, editForm)
      setEditOpen(false)
      setEditCoupon(null)
      addToast('Coupon updated successfully', 'success')
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to update coupon', 'error')
    } finally {
      setEditLoading(false)
    }
  }

  const handleToggleStatus = async (coupon, newStatus) => {
    try {
      await api.patch(`/coupons/${coupon.id}/status`, { status: newStatus })
      addToast(`Coupon status changed to ${newStatus}`, 'success')
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to change status', 'error')
    }
  }

  const handleDelete = async (coupon) => {
    if (!window.confirm(`Delete coupon "${coupon.code}"? This cannot be undone.`)) return
    try {
      await api.delete(`/coupons/${coupon.id}`)
      addToast(`Coupon "${coupon.code}" deleted successfully`, 'info')
      fetchCoupons(page, searchQuery, sortBy, sortOrder, statusFilter, limit)
      fetchStats()
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to delete coupon', 'error')
    }
  }

  const openAnalytics = async (coupon) => {
    setAnalyticsOpen(true)
    setAnalyticsLoading(true)
    setAnalyticsData(null)
    try {
      const { data } = await api.get(`/coupons/analytics/${coupon.id}`)
      if (data.success) setAnalyticsData(data.data)
    } catch {} finally {
      setAnalyticsLoading(false)
    }
  }

  const openEdit = (coupon) => {
    setEditCoupon(coupon)
    setEditForm({
      description: coupon.description || '',
      maxDiscount: coupon.maxDiscount || '',
      minFare: coupon.minFare || '',
      applicableCity: coupon.applicableCity || '',
    })
    setEditOpen(true)
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? ((pagination.page - 1) * pagination.limit) + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  const getDiscountDisplay = (c) => {
    if (c.discountType === 'percentage') return `${c.discountValue}% Off`
    return `${formatCurrency(c.discountValue)} Off`
  }

  return (
    <main className="px-4 sm:px-6 lg:px-8 xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      <PageHeader
        eyebrow="Marketing & Loyalty"
        title="Coupons & Promotions"
        subtitle="Configure discount codes, rider incentives, redemption caps, and financial budget impact."
        icon="local_offer"
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-outline-variant bg-surface hover:bg-surface-container font-semibold text-on-surface text-body-sm transition-all shadow-xs"
            >
              <Icon name="download" className="text-[18px]" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => setCreateOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl brand-gradient text-white font-semibold text-body-sm shadow-soft hover:opacity-95 active:scale-[0.98] transition-all"
            >
              <Icon name="add" className="text-[18px]" />
              <span>Create Coupon</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Active Campaigns"
          value={stats?.activeCoupons?.toLocaleString('en-IN') ?? '—'}
          icon="local_offer"
          subtext={stats?.disabledCoupons ? `${stats.disabledCoupons} disabled campaigns` : 'Currently valid & redeemable'}
          info="Total coupons with status ACTIVE that have not reached their maximum redemption limits or expired."
        />
        <StatCard
          title="Total Redemptions"
          value={stats?.totalRedemptions?.toLocaleString('en-IN') ?? '—'}
          icon="redeem"
          subtext="Cumulative rider checkouts"
          info="Cumulative count of all coupon discount redemptions applied across completed and booked rides."
        />
        <StatCard
          title="Revenue Discount Impact"
          value={formatCurrency(stats?.totalDiscountGiven)}
          icon="account_balance_wallet"
          subtext={stats?.expiringSoon ? `${stats.expiringSoon} campaigns expiring in 7 days` : 'Platform promotional subsidization'}
          info="Total rupee monetary value of promotional discounts credited to passengers across all campaigns."
        />
      </div>

      {/* Search and Filters Toolbar */}
      <div className="app-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[18px]" />
            <input
              className="app-input w-full pl-9"
              placeholder="Search code, description, city..."
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('')
                  setPage(1)
                  fetchCoupons(1, '', sortBy, sortOrder, statusFilter, limit)
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            )}
          </div>

          <select
            className="app-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="disabled">Disabled</option>
          </select>

          <select
            className="app-select"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [f, o] = e.target.value.split(':')
              setSortBy(f)
              setSortOrder(o)
              setPage(1)
            }}
          >
            <option value="createdAt:desc">Newest First</option>
            <option value="createdAt:asc">Oldest First</option>
            <option value="code:asc">Code A-Z</option>
            <option value="code:desc">Code Z-A</option>
            <option value="usage:desc">Highest Usage</option>
          </select>

          <select
            className="app-select"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value))
              setPage(1)
            }}
          >
            <option value={15}>15 per page</option>
            <option value={25}>25 per page</option>
            <option value={50}>50 per page</option>
          </select>
        </div>
      </div>

      {/* Table Section */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={5} cols={7} />
            </div>
          ) : coupons.length === 0 ? (
            <div className="py-16">
              <EmptyState
                icon="local_offer"
                title="No coupons found"
                description="No marketing promotion coupons match your active search and filter criteria."
                actionLabel={searchQuery || statusFilter ? 'Clear Filters' : 'Create First Coupon'}
                onAction={() => {
                  if (searchQuery || statusFilter) {
                    setSearchQuery('')
                    setStatusFilter('')
                    setPage(1)
                  } else {
                    setCreateOpen(true)
                  }
                }}
              />
            </div>
          ) : (
            <table className="w-full min-w-[1040px] text-left">
              <colgroup>
                <col className="w-[12%]" />
                <col className="w-[15%]" />
                <col className="w-[20%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[11%]" />
                <col className="w-[14%]" />
              </colgroup>
              <thead>
                <tr>
                  <th>Coupon Code</th>
                  <th>Discount Rate</th>
                  <th>Description</th>
                  <th>Usage / Cap</th>
                  <th>Validity</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className="table-id bg-surface-container-high px-2.5 py-1 rounded-md text-primary font-semibold border border-outline-variant/60">
                        {c.code}
                      </span>
                    </td>
                    <td>
                      <div className="text-body-sm font-bold text-on-surface">{getDiscountDisplay(c)}</div>
                      {c.maxDiscount && (
                        <div className="text-[11px] text-secondary tabular-nums">Max {formatCurrency(c.maxDiscount)}</div>
                      )}
                      {c.minFare && (
                        <div className="text-[11px] text-secondary tabular-nums">Min fare {formatCurrency(c.minFare)}</div>
                      )}
                    </td>
                    <td>
                      <p className="text-body-xs text-secondary max-w-[240px] truncate" title={c.description}>
                        {c.description || '—'}
                      </p>
                      {c.applicableCity && (
                        <span className="text-[10px] text-primary font-semibold block mt-0.5">
                          📍 {c.applicableCity}
                        </span>
                      )}
                    </td>
                    <td>
                      {c.maxUsage ? (
                        <div>
                          <div className="text-body-xs font-semibold text-on-surface tabular-nums">
                            {(c.currentUsage || 0).toLocaleString('en-IN')} / {c.maxUsage.toLocaleString('en-IN')}
                          </div>
                          <div className="w-20 h-1.5 bg-surface-container-highest rounded-full mt-1 overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full transition-all"
                              style={{ width: `${Math.min(((c.currentUsage || 0) / c.maxUsage) * 100, 100)}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-body-xs text-secondary">Unlimited</span>
                      )}
                    </td>
                    <td>
                      <div className="text-body-xs text-on-surface font-medium whitespace-nowrap">{formatDate(c.validUntil)}</div>
                      {new Date(c.validUntil) < new Date() ? (
                        <span className="text-[10px] text-error font-semibold">Expired</span>
                      ) : new Date(c.validUntil) < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) ? (
                        <span className="text-[10px] text-amber-600 font-semibold">Expiring soon</span>
                      ) : null}
                    </td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <button
                          onClick={() => openAnalytics(c)}
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                          title="View Analytics"
                        >
                          <Icon name="analytics" className="text-[18px]" />
                        </button>
                        <button
                          onClick={() => openEdit(c)}
                          className="p-1.5 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
                          title="Edit"
                        >
                          <Icon name="edit" className="text-[18px]" />
                        </button>
                        {c.status === 'active' ? (
                          <button
                            onClick={() => handleToggleStatus(c, 'disabled')}
                            className="p-1.5 rounded-lg text-secondary hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                            title="Disable Coupon"
                          >
                            <Icon name="pause_circle" className="text-[18px]" />
                          </button>
                        ) : c.status === 'disabled' ? (
                          <button
                            onClick={() => handleToggleStatus(c, 'active')}
                            className="p-1.5 rounded-lg text-secondary hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                            title="Activate Coupon"
                          >
                            <Icon name="check_circle" className="text-[18px]" />
                          </button>
                        ) : (
                          <span aria-hidden="true" className="w-[30px] h-[30px] shrink-0" />
                        )}
                        <button
                          onClick={() => handleDelete(c)}
                          className="p-1.5 rounded-lg text-secondary hover:text-error hover:bg-error/10 transition-colors"
                          title="Delete Coupon"
                        >
                          <Icon name="delete" className="text-[18px]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {!loading && pagination.total > 0 && (
          <div className="px-6 py-4 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-3 bg-surface-container-low/20">
            <span className="text-body-xs text-secondary font-medium">
              Showing {showStart} to {showEnd} of {pagination.total?.toLocaleString('en-IN')} coupons
            </span>
            <div className="flex items-center gap-1">
              <button
                className="app-btn-secondary py-1 px-2 text-body-xs disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span className="text-body-xs font-semibold px-2 text-on-surface">
                {page} / {totalPages}
              </span>
              <button
                className="app-btn-secondary py-1 px-2 text-body-xs disabled:opacity-40"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <CouponCreateModal createOpen={createOpen} setCreateOpen={setCreateOpen} createForm={createForm} setCreateForm={setCreateForm} emptyForm={emptyForm} createLoading={createLoading} createError={createError} handleCreate={handleCreate} />

      {/* Edit Coupon Modal */}
      {editOpen && editCoupon && (
        <div className="app-modal-backdrop" onClick={() => setEditOpen(false)}>
          <div className="app-modal max-w-lg max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-outline-variant/60 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-on-surface text-body-lg">Edit Coupon</h3>
                <p className="text-body-xs text-primary font-mono-data mt-0.5">{editCoupon.code}</p>
              </div>
              <button
                onClick={() => setEditOpen(false)}
                className="p-1.5 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Description
                </label>
                <input
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                  className="app-input w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Max Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.maxDiscount}
                    onChange={(e) => setEditForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                    className="app-input w-full font-mono-data"
                  />
                </div>
                <div>
                  <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                    Min Fare (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.minFare}
                    onChange={(e) => setEditForm((f) => ({ ...f, minFare: e.target.value }))}
                    className="app-input w-full font-mono-data"
                  />
                </div>
              </div>

              <div>
                <label className="text-label-sm text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Applicable City
                </label>
                <input
                  value={editForm.applicableCity}
                  onChange={(e) => setEditForm((f) => ({ ...f, applicableCity: e.target.value }))}
                  placeholder="All Cities (Leave empty)"
                  className="app-input w-full"
                />
              </div>

              {editCoupon.currentUsage > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-700 dark:text-amber-300 text-body-xs">
                  This coupon has been used {editCoupon.currentUsage} time(s). Base discount type and value are locked to protect historic transactions.
                </div>
              )}
            </div>

            <div className="p-6 border-t border-outline-variant/60 flex items-center justify-end gap-3 shrink-0">
              <button onClick={() => setEditOpen(false)} className="app-btn-secondary">
                Cancel
              </button>
              <button onClick={handleEdit} disabled={editLoading} className="app-btn-primary">
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      <CouponAnalyticsModal analyticsOpen={analyticsOpen} setAnalyticsOpen={setAnalyticsOpen} analyticsData={analyticsData} analyticsLoading={analyticsLoading} formatCurrency={formatCurrency} formatDate={formatDate} />
    </main>
  )
}
