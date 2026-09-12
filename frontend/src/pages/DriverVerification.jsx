import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import StatusBadge from '../components/StatusBadge'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'DR'
}

const DOC_TYPES = [
  { key: 'license', dbType: 'license', label: 'Driving License', icon: 'badge' },
  { key: 'aadhaar', dbType: 'aadhaar', label: 'Aadhaar Card', icon: 'credit_card' },
  { key: 'rc', dbType: 'rc_book', label: 'RC Book', icon: 'description' },
  { key: 'police', dbType: 'police_clearance', label: 'Police Clearance', icon: 'verified_user' },
]

export default function DriverVerification() {
  const { socket } = useSocket()
  const [stats, setStats] = useState(null)
  const [drivers, setDrivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [cityFilter, setCityFilter] = useState('')
  const [docModal, setDocModal] = useState({ open: false, doc: null, loading: false })
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: null, driverId: null, driverName: '' })
  const [actionLoading, setActionLoading] = useState(false)
  const [reuploadDialog, setReuploadDialog] = useState({ open: false, driverId: null, driverName: '' })
  const [reuploadLoading, setReuploadLoading] = useState(false)

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get('/verification/stats')
      if (res.data.success) setStats(res.data.data)
    } catch {}
  }, [])

  const fetchDrivers = useCallback(async (status, city) => {
    const params = new URLSearchParams()
    if (status) params.append('status', status)
    if (city) params.append('city', city)
    const qs = params.toString()
    try {
      const res = await api.get(`/verification${qs ? `?${qs}` : ''}`)
      if (res.data.success) setDrivers(res.data.data)
    } catch {
      throw new Error('Unable to load verification queue.')
    }
  }, [])

  const fetchAll = useCallback(
    async (status, city) => {
      setLoading(true)
      try {
        await Promise.all([fetchStats(), fetchDrivers(status, city)])
      } catch {
      } finally {
        setLoading(false)
      }
    },
    [fetchStats, fetchDrivers]
  )

  useEffect(() => {
    fetchAll('', '')
  }, [fetchAll])

  useEffect(() => {
    const iv = setInterval(() => {
      fetchDrivers(statusFilter, cityFilter)
      fetchStats()
    }, 15000)
    return () => clearInterval(iv)
  }, [statusFilter, cityFilter, fetchDrivers, fetchStats])

  useEffect(() => {
    if (!socket) return
    const refresh = (event) => {
      if (!['drivers', 'driver_documents', 'vehicles'].includes(event.table)) return
      fetchAll(statusFilter, cityFilter)
    }
    socket.on('db:change', refresh)
    return () => socket.off('db:change', refresh)
  }, [socket, statusFilter, cityFilter, fetchAll])

  const openDocModal = async (doc) => {
    setDocModal({ open: true, doc: null, loading: true })
    try {
      const res = await api.get(`/verification/document/${doc.id}`)
      setDocModal({ open: true, doc: res.data.data, loading: false })
    } catch {
      setDocModal({ open: true, doc, loading: false })
    }
  }

  const handleApproveConfirm = async () => {
    setActionLoading(true)
    try {
      await api.post(`/verification/${confirmDialog.driverId}/approve-all`)
      setConfirmDialog({ open: false, type: null, driverId: null, driverName: '' })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to approve driver')
    } finally {
      setActionLoading(false)
    }
  }

  const handleRejectConfirm = async () => {
    setActionLoading(true)
    try {
      await api.post(`/verification/${confirmDialog.driverId}/reject-all`)
      setConfirmDialog({ open: false, type: null, driverId: null, driverName: '' })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reject driver')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReuploadConfirm = async () => {
    setReuploadLoading(true)
    try {
      const driver = drivers.find((d) => d.id === reuploadDialog.driverId)
      if (driver?.documents?.length) {
        await Promise.all(
          driver.documents
            .filter((doc) => doc.status !== 'approved')
            .map((doc) => api.put(`/verification/${doc.id}/re-upload`))
        )
      }
      setReuploadDialog({ open: false, driverId: null, driverName: '' })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to request re-upload')
    } finally {
      setReuploadLoading(false)
    }
  }

  function getOverallStatus(driver) {
    if (driver.isVerified) return 'approved'
    const docs = driver.documents || []
    if (docs.length === 0) return 'pending'
    if (docs.some((d) => d.status === 'rejected')) return 'rejected'
    if (docs.some((d) => d.status === 're_upload')) return 're_upload'
    return 'pending'
  }

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        title="Driver Verification Queue"
        description="Verify driver KYC credentials, vehicle documents, and police clearances before onboarding."
        icon="verified_user"
        actions={
          <button
            type="button"
            onClick={() => fetchAll(statusFilter, cityFilter)}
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
          label="Waiting Review"
          value={stats?.waitingReview ?? '—'}
          sub="Drivers awaiting KYC decision"
          icon="hourglass_empty"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Number of driver partners who submitted documents that are currently pending administrative verification."
        />
        <StatCard
          label="Approved Today"
          value={stats?.approvedToday ?? '—'}
          sub="Successfully onboarded today"
          icon="verified"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Drivers whose documents were reviewed and approved today in IST."
        />
        <StatCard
          label="Rejected"
          value={stats?.rejected ?? '—'}
          sub="Failed document validation"
          icon="cancel"
          iconBg="bg-red-500/10 text-red-600 dark:text-red-400"
          info="Applications where one or more documents failed authenticity or eligibility checks."
        />
        <StatCard
          label="Missing Documents"
          value={stats?.documentsMissing ?? '—'}
          sub="Incomplete submission sets"
          icon="upload_file"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          info="Driver partner profiles where some mandatory documents are still awaiting initial upload."
        />
      </div>

      {/* Filters Toolbar */}
      <SearchToolbar
        placeholder=""
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                fetchAll(e.target.value, cityFilter)
              }}
              className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
            >
              <option value="">All Verification Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="re_upload">Re-upload Required</option>
            </select>
            <select
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value)
                fetchAll(statusFilter, e.target.value)
              }}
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

      {/* Driver Verification Cards Grid */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="app-card p-6 animate-pulse space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-surface-container-high" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-40 bg-surface-container-high rounded" />
                  <div className="h-3 w-56 bg-surface-container-high rounded" />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((j) => (
                  <div key={j} className="h-16 bg-surface-container-high rounded-xl" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : drivers.length === 0 ? (
        <div className="app-card p-8">
          <EmptyState
            icon="verified_user"
            title="Verification queue is clear"
            description="There are currently no driver partners awaiting document review."
            actionText={statusFilter || cityFilter ? 'Clear Filters' : null}
            onAction={() => {
              setStatusFilter('')
              setCityFilter('')
              fetchAll('', '')
            }}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {drivers.map((driver) => {
            const overall = getOverallStatus(driver)
            return (
              <div key={driver.id} className="app-card overflow-hidden transition-all hover:shadow-card-hover">
                <div className="p-5 border-b border-outline-variant/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-low/40">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center font-bold text-sm text-secondary shrink-0 overflow-hidden">
                      {driver.avatarUrl ? (
                        <img src={driver.avatarUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(driver.name)
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-semibold text-on-surface">{driver.name}</h4>
                        <StatusBadge status={overall} />
                      </div>
                      <p className="text-xs text-secondary mt-0.5">
                        {driver.phone} • {driver.city || 'Delhi NCR'} • Joined{' '}
                        {driver.createdAt ? new Date(driver.createdAt).toLocaleDateString('en-IN') : 'Recently'}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 sm:self-center">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          open: true,
                          type: 'approve',
                          driverId: driver.id,
                          driverName: driver.name,
                        })
                      }
                      className="app-button app-button-primary px-3.5 py-1.5 text-xs font-semibold rounded-xl shadow-soft"
                    >
                      Approve All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReuploadDialog({
                          open: true,
                          driverId: driver.id,
                          driverName: driver.name,
                        })
                      }
                      className="app-button app-button-secondary px-3.5 py-1.5 text-xs font-semibold rounded-xl"
                    >
                      Request Re-upload
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          open: true,
                          type: 'reject',
                          driverId: driver.id,
                          driverName: driver.name,
                        })
                      }
                      className="app-button app-button-danger px-3.5 py-1.5 text-xs font-semibold rounded-xl"
                    >
                      Reject
                    </button>
                  </div>
                </div>

                {/* Documents Grid */}
                <div className="p-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {DOC_TYPES.map((dt) => {
                      const doc = driver.documents?.find((d) => d.documentType === dt.dbType)
                      const st = doc ? doc.status : 'missing'
                      return (
                        <div
                          key={dt.key}
                          onClick={() => doc && openDocModal(doc)}
                          className={`p-3.5 rounded-xl border flex items-center justify-between transition-colors ${
                            doc
                              ? 'cursor-pointer hover:border-primary bg-surface-container-low/70'
                              : 'bg-surface-container/30 border-dashed border-outline-variant/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon name={dt.icon} size={20} className="text-secondary shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-on-surface truncate">{dt.label}</p>
                              <p className="text-[10px] text-secondary capitalize">{st.replace(/_/g, ' ')}</p>
                            </div>
                          </div>
                          <StatusBadge status={st === 'missing' ? 'pending' : st} label={st} />
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Document View Modal */}
      {docModal.open && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="text-base font-bold text-on-surface">
                {docModal.doc?.documentType?.replace(/_/g, ' ').toUpperCase() || 'Document Preview'}
              </h3>
              <button
                type="button"
                onClick={() => setDocModal({ open: false, doc: null, loading: false })}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {docModal.loading ? (
              <div className="h-48 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                {docModal.doc?.documentUrl ? (
                  <div className="h-64 rounded-xl overflow-hidden border border-outline-variant bg-black/5 flex items-center justify-center">
                    <img
                      src={docModal.doc.documentUrl}
                      alt="Document"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-32 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                    No image preview available for this document.
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3 bg-surface-container-low p-3 rounded-xl">
                  <div>
                    <span className="text-secondary block text-[10px]">Status</span>
                    <StatusBadge status={docModal.doc?.status} />
                  </div>
                  <div>
                    <span className="text-secondary block text-[10px]">Uploaded Date</span>
                    <span className="font-semibold text-on-surface">
                      {docModal.doc?.createdAt ? new Date(docModal.doc.createdAt).toLocaleDateString('en-IN') : '—'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setDocModal({ open: false, doc: null, loading: false })}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve/Reject Confirmation Modal */}
      {confirmDialog.open && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-sm p-6 space-y-4">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                confirmDialog.type === 'approve'
                  ? 'bg-emerald-500/10 text-emerald-600'
                  : 'bg-red-500/10 text-red-600'
              }`}
            >
              <Icon name={confirmDialog.type === 'approve' ? 'verified' : 'cancel'} size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">
                {confirmDialog.type === 'approve' ? 'Approve Driver Partner' : 'Reject Driver Partner'}
              </h3>
              <p className="mt-1 text-xs text-secondary leading-relaxed">
                {confirmDialog.type === 'approve'
                  ? `Are you sure you want to approve all documents for ${confirmDialog.driverName}? This will verify the driver and allow them to start accepting ride requests.`
                  : `Are you sure you want to reject all documents for ${confirmDialog.driverName}?`}
              </p>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog({ open: false, type: null, driverId: null, driverName: '' })}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={confirmDialog.type === 'approve' ? handleApproveConfirm : handleRejectConfirm}
                className={`app-button ${
                  confirmDialog.type === 'approve' ? 'app-button-primary' : 'app-button-danger'
                } px-4 py-2 text-xs font-bold rounded-xl`}
              >
                {actionLoading ? 'Processing...' : confirmDialog.type === 'approve' ? 'Approve' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Re-upload Modal */}
      {reuploadDialog.open && (
        <div className="app-modal-backdrop">
          <div className="app-modal max-w-sm p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <Icon name="upload" size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">Request Document Re-upload</h3>
              <p className="mt-1 text-xs text-secondary leading-relaxed">
                Send a notification to <strong>{reuploadDialog.driverName}</strong> to re-upload their unapproved documents with clearer copies.
              </p>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setReuploadDialog({ open: false, driverId: null, driverName: '' })}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reuploadLoading}
                onClick={handleReuploadConfirm}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl"
              >
                {reuploadLoading ? 'Requesting...' : 'Request Re-upload'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
