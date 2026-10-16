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
import { getProfileImageUrl } from '../lib/profileImage'
import { formatDate } from '../lib/formatDate'

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'CU'
}

function getProfileImage(customer) {
  return getProfileImageUrl(customer)
}

function CustomerAvatar({ customer, size = 32, className = '' }) {
  const imageUrl = getProfileImage(customer)
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

  return (
    <div
      className={`rounded-full bg-surface-container flex items-center justify-center font-bold text-xs text-secondary shrink-0 overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      {imageUrl && !imageFailed ? (
        <img
          src={imageUrl}
          alt={customer?.name || 'Customer profile'}
          className="w-full h-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        getInitials(customer?.name)
      )}
    </div>
  )
}

const isCustomerBlocked = (c) => {
  if (!c) return false
  return c.status === 'suspended' || c.status === 'blocked' || c.isActive === false
}

export default function Customers() {
  const { socket } = useSocket()
  const { addToast } = useToast()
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
    } catch {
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

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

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

  const debouncedSearch = useCallback(
    (q) => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = setTimeout(() => {
        setPage(1)
        fetchCustomers(1, q, cityFilter, statusFilter)
      }, 300)
    },
    [cityFilter, statusFilter, fetchCustomers]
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
    setEditForm({
      name: customer.name || '',
      email: customer.email || '',
      phone: customer.phone || '',
      city: customer.city || '',
    })
    setSelectedCustomer(customer)
    setEditOpen(true)
  }

  const handleEditSave = async () => {
    setEditSaving(true)
    try {
      const res = await api.put(`/customers/${selectedCustomer.id}`, editForm)
      setEditOpen(false)
      addToast('Customer profile updated successfully', 'success')
      if (selectedCustomer && selectedCustomer.id) {
        setSelectedCustomer((prev) => ({
          ...prev,
          ...editForm,
          ...(res.data?.data || {}),
        }))
      }
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to update customer', 'error')
    } finally {
      setEditSaving(false)
    }
  }

  const openBlockDialog = (customer) => {
    if (isCustomerBlocked(customer)) {
      addToast(
        `Customer account for ${customer.name || 'this customer'} is already blocked.`,
        'warning',
        'Already Blocked'
      )
      return
    }
    setBlockDialog({ open: true, customer })
  }

  const handleBlock = async () => {
    if (!blockDialog.customer) return
    const customer = blockDialog.customer
    if (isCustomerBlocked(customer)) {
      setBlockDialog({ open: false, customer: null })
      addToast(
        `Customer account for ${customer.name || 'this customer'} is already blocked.`,
        'warning',
        'Already Blocked'
      )
      return
    }
    setBlockLoading(true)
    try {
      const res = await api.post(`/customers/${customer.id}/block`)
      setBlockDialog({ open: false, customer: null })
      if (res.data?.data?.alreadyBlocked) {
        addToast(
          `Customer account for ${customer.name || 'this customer'} is already blocked.`,
          'warning',
          'Already Blocked'
        )
      } else {
        addToast(
          `Account for ${customer.name || 'Customer'} has been blocked successfully. They will not be able to book rides or log in.`,
          'info',
          'Account Blocked'
        )
      }
      if (selectedCustomer && selectedCustomer.id === customer.id) {
        setSelectedCustomer((prev) => ({ ...prev, status: 'suspended', isActive: false }))
      }
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to block customer'
      if (msg.toLowerCase().includes('already') || err.response?.status === 409) {
        addToast(
          `Customer account for ${customer.name || 'this customer'} is already blocked.`,
          'warning',
          'Already Blocked'
        )
        setBlockDialog({ open: false, customer: null })
      } else {
        addToast(msg, 'error', 'Block Failed')
      }
    } finally {
      setBlockLoading(false)
    }
  }

  const handleActivate = async (customer) => {
    try {
      const res = await api.post(`/customers/${customer.id}/activate`)
      if (res.data?.data?.alreadyActive) {
        addToast(
          `Customer account for ${customer.name || 'this customer'} is already active.`,
          'info',
          'Already Active'
        )
      } else {
        addToast(
          `Account for ${customer.name || 'Customer'} has been activated successfully. They can now book rides and log in.`,
          'success',
          'Account Activated'
        )
      }
      if (selectedCustomer && selectedCustomer.id === customer.id) {
        setSelectedCustomer((prev) => ({ ...prev, status: 'active', isActive: true }))
      }
      fetchCustomers(page, searchQuery, cityFilter, statusFilter)
      fetchStats()
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to activate customer'
      if (msg.toLowerCase().includes('already') || err.response?.status === 409) {
        addToast(
          `Customer account for ${customer.name || 'this customer'} is already active.`,
          'info',
          'Already Active'
        )
      } else {
        addToast(msg, 'error', 'Activation Failed')
      }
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
      addToast('Customer records exported successfully', 'success')
    } catch {
      addToast('Failed to export customers', 'error')
    }
  }

  const totalPages = pagination.totalPages || 1
  const showStart = pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0
  const showEnd = Math.min(pagination.page * pagination.limit, pagination.total)

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Customer Management"
        description="Monitor passenger accounts, ride activity, feedback scores, and account access."
        icon="group"
        actions={
          <button
            type="button"
            onClick={handleExport}
            className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <Icon name="download" size={17} />
            <span>Export CSV</span>
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Total Customers"
          value={stats?.totalCustomers?.toLocaleString('en-IN') || '—'}
          sub="Cumulative registered riders"
          icon="group"
          iconBg="bg-surface-container text-secondary"
          info="Total customer accounts created on the platform across all statuses."
        />
        <StatCard
          label="Active This Week"
          value={stats?.activeThisWeek?.toLocaleString('en-IN') || '—'}
          sub="Riders with trips in past 7 days"
          icon="bolt"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          info="Customers who completed at least one ride within the past 7 rolling days."
        />
        <StatCard
          label="New Today"
          value={stats?.newRegistrationsToday?.toString() || '0'}
          sub="Registrations since midnight"
          icon="person_add"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="New customer signups created today in IST."
        />
        <StatCard
          label="Average Rating"
          value={stats?.averageRating ? `${Number(stats.averageRating).toFixed(2)} ★` : '—'}
          sub="Feedback given to drivers"
          icon="star"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Average rating submitted by customers for completed rides."
        />
      </div>

      {/* Search & Filter Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        placeholder="Search by customer name, phone, email..."
        filters={
          <>
            <select
              value={statusFilter}
              onChange={handleFilterChange(setStatusFilter)}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Blocked / Suspended</option>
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

      {/* Customers Table */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : customers.length === 0 ? (
            <EmptyState
              icon="group"
              title="No customers found"
              description="No registered customers match your current search and filter parameters."
              actionText={searchQuery || statusFilter || cityFilter ? 'Clear Filters' : null}
              onAction={() => {
                setSearchQuery('')
                setStatusFilter('')
                setCityFilter('')
                setPage(1)
                fetchCustomers(1, '', '', '')
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">City</th>
                  <th className="px-5 py-3.5">Total Trips</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openDrawer(c)}
                    className="hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <CustomerAvatar customer={c} />
                        <div>
                          <p className="font-semibold text-on-surface">{c.name || 'Unnamed Rider'}</p>
                          <p className="text-xs text-secondary mt-0.5">Joined {c.createdAt ? formatDate(new Date(c.createdAt)) : '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono text-secondary">
                      {c.phone || c.email || '—'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary">
                      {c.city || '—'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-bold text-on-surface">
                      {c.totalRides || 0}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDrawer(c)}
                          title="View Customer"
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                        >
                          <Icon name="visibility" size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          title="Edit Customer"
                          className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                        >
                          <Icon name="edit" size={18} />
                        </button>
                        {isCustomerBlocked(c) ? (
                          <button
                            type="button"
                            onClick={() => handleActivate(c)}
                            title="Unblock / Activate Account"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                          >
                            <Icon name="check_circle" size={18} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openBlockDialog(c)}
                            title="Block Account"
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
              <strong className="text-on-surface">{pagination.total?.toLocaleString('en-IN')}</strong> customers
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

      {/* Customer Detail Drawer */}
      {drawerOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-full max-w-md h-full bg-surface border-l border-outline-variant shadow-2xl flex flex-col z-10">
            <div className="p-5 border-b border-outline-variant/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Icon name="person" size={20} className="text-primary" />
                <h3 className="text-base font-bold text-on-surface">Customer Details</h3>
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
                <CustomerAvatar customer={selectedCustomer} size={80} className="text-xl border border-outline-variant shadow-soft mb-3" />
                <h4 className="text-lg font-bold text-on-surface">{selectedCustomer.name}</h4>
                <p className="text-xs text-secondary mt-0.5">{selectedCustomer.city || '—'}</p>
                <div className="mt-2.5">
                  <StatusBadge status={selectedCustomer.status} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="app-card p-3 text-center">
                  <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">Total Rides</span>
                  <p className="text-lg font-bold text-on-surface mt-1">{selectedCustomer.totalRides || 0}</p>
                </div>
                <div className="app-card p-3 text-center">
                  <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">Wallet Balance</span>
                  <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    ₹{selectedCustomer.walletBalance?.toLocaleString('en-IN') || '0'}
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <h5 className="font-bold text-secondary uppercase tracking-wider mb-2.5 text-[10px]">Contact Info</h5>
                  <div className="space-y-2 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                    <div className="flex justify-between"><span className="text-secondary">Email:</span><span className="font-medium text-on-surface">{selectedCustomer.email || '—'}</span></div>
                    <div className="flex justify-between"><span className="text-secondary">Phone:</span><span className="font-mono font-medium text-on-surface">{selectedCustomer.phone || '—'}</span></div>
                    <div className="flex justify-between"><span className="text-secondary">City:</span><span className="font-medium text-on-surface">{selectedCustomer.city || '—'}</span></div>
                    <div className="flex justify-between"><span className="text-secondary">Gender:</span><span className="capitalize font-medium text-on-surface">{selectedCustomer.gender || '—'}</span></div>
                    <div className="flex justify-between"><span className="text-secondary">Registered:</span><span className="font-medium text-on-surface">{selectedCustomer.createdAt ? formatDate(new Date(selectedCustomer.createdAt)) : '—'}</span></div>
                  </div>
                </div>

                {selectedCustomer.rides && selectedCustomer.rides.length > 0 && (
                  <div>
                    <h5 className="font-bold text-secondary uppercase tracking-wider mb-2.5 text-[10px]">Recent Trips</h5>
                    <div className="space-y-2">
                      {selectedCustomer.rides.map((r) => (
                        <div key={r.id} className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/60 flex justify-between items-center">
                          <div>
                            <p className="font-mono font-bold text-on-surface">#{r.rideNumber}</p>
                            <p className="text-[10px] text-secondary mt-0.5">{formatDate(new Date(r.createdAt))}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-on-surface">₹{r.fareFinal || r.fareEstimate || 0}</p>
                            <StatusBadge status={r.status} className="mt-1" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-5 border-t border-outline-variant/70 bg-surface flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false)
                  openEdit(selectedCustomer)
                }}
                className="app-button app-button-secondary flex-1 py-2 text-xs font-semibold rounded-xl"
              >
                Edit Info
              </button>
              {isCustomerBlocked(selectedCustomer) ? (
                <button
                  type="button"
                  onClick={async () => {
                    await handleActivate(selectedCustomer)
                    setDrawerOpen(false)
                  }}
                  className="app-button app-button-primary flex-1 py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Icon name="check_circle" size={16} />
                  Unblock Account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    openBlockDialog(selectedCustomer)
                  }}
                  className="app-button app-button-danger flex-1 py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Icon name="block" size={16} />
                  Block Account
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editOpen && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="text-base font-bold text-on-surface">Edit Customer Info</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-secondary mb-1">Full Name</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-secondary mb-1">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-secondary mb-1">Phone</label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-secondary mb-1">City</label>
                <input
                  type="text"
                  value={editForm.city}
                  onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))}
                  className="app-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editSaving}
                onClick={handleEditSave}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block Confirmation Modal */}
      {blockDialog.open && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-sm p-6 space-y-4">
            {isCustomerBlocked(blockDialog.customer) ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <Icon name="block" size={24} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">Account Already Blocked</h3>
                  <p className="mt-1 text-xs text-secondary leading-relaxed">
                    <strong>{blockDialog.customer?.name}</strong>'s account is already blocked. They are suspended from booking rides or logging into the application.
                  </p>
                </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setBlockDialog({ open: false, customer: null })}
                    className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = blockDialog.customer
                      setBlockDialog({ open: false, customer: null })
                      handleActivate(target)
                    }}
                    className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl"
                  >
                    Unblock Account
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-600 flex items-center justify-center">
                  <Icon name="warning" size={24} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">Block Customer Account</h3>
                  <p className="mt-1 text-xs text-secondary leading-relaxed">
                    Are you sure you want to block <strong>{blockDialog.customer?.name}</strong>? They will not be able to book rides or log into the application.
                  </p>
                </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setBlockDialog({ open: false, customer: null })}
                    className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={blockLoading}
                    onClick={handleBlock}
                    className="app-button app-button-danger px-4 py-2 text-xs font-bold rounded-xl"
                  >
                    {blockLoading ? 'Blocking...' : 'Confirm Block'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
