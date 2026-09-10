import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'

function getInitials(name) {
  return name ? name.split(' ').map(n => n[0]).join('') : ''
}

function timeAgo(dateString) {
  const now = new Date()
  const then = new Date(dateString)
  const seconds = Math.floor((now - then) / 1000)
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

const DOC_TYPES = [
  { key: 'license', dbType: 'license', label: 'Driving License', icon: 'badge' },
  { key: 'aadhaar', dbType: 'aadhaar', label: 'Aadhaar Card', icon: 'credit_card' },
  { key: 'rc', dbType: 'rc_book', label: 'RC Book', icon: 'description' },
  { key: 'police', dbType: 'police_clearance', label: 'Police Clearance', icon: 'verified_user' },
]

const docStatusStyles = {
  approved: { bg: 'bg-green-50 border-green-200 dark:bg-green-500/10 dark:border-green-500/30', text: 'text-green-700 dark:text-green-400', label: 'Approved', icon: 'check_circle', iconColor: 'text-green-600' },
  pending: { bg: 'bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30', text: 'text-amber-700 dark:text-amber-300', label: 'Pending', icon: 'pending', iconColor: 'text-amber-500' },
  rejected: { bg: 'bg-red-50 border-red-200 dark:bg-red-500/10 dark:border-red-500/30', text: 'text-red-700 dark:text-red-400', label: 'Rejected', icon: 'cancel', iconColor: 'text-red-600' },
  re_upload: { bg: 'bg-orange-50 border-orange-200 dark:bg-orange-500/10 dark:border-orange-500/30', text: 'text-orange-700 dark:text-orange-400', label: 'Re-upload', icon: 'upload', iconColor: 'text-orange-600' },
}

function SkeletonCard() {
  return (
    <div className="glass-card rounded-xl shadow-sm border border-outline-variant overflow-hidden animate-pulse">
      <div className="p-6 border-b border-outline-variant">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-gray-200" />
            <div>
              <div className="h-5 w-40 bg-gray-200 rounded mb-2" />
              <div className="h-4 w-64 bg-gray-200 rounded mb-1" />
              <div className="h-3 w-32 bg-gray-200 rounded" />
            </div>
          </div>
          <div className="h-6 w-24 bg-gray-200 rounded-full" />
        </div>
      </div>
      <div className="p-6">
        <div className="h-4 w-40 bg-gray-200 rounded mb-4" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[1,2,3,4].map(i => <div key={i} className="h-20 bg-gray-200 rounded-lg" />)}
        </div>
        <div className="flex gap-3">
          <div className="h-10 w-40 bg-gray-200 rounded-xl" />
          <div className="h-10 w-36 bg-gray-200 rounded-xl" />
          <div className="h-10 w-24 bg-gray-200 rounded-xl" />
        </div>
      </div>
    </div>
  )
}

export default function DriverVerification() {
  const { socket } = useSocket()
  const [stats, setStats] = useState(null)
  const [drivers, setDrivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [filterOpen, setFilterOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState('')
  const [cityFilter, setCityFilter] = useState('')

  const [docModal, setDocModal] = useState({ open: false, doc: null, loading: false })

  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: null, driverId: null, driverName: '' })
  const [actionLoading, setActionLoading] = useState(false)

  const [reuploadDialog, setReuploadDialog] = useState({ open: false, driverId: null, driverName: '' })
  const [reuploadLoading, setReuploadLoading] = useState(false)
  const [infoCard, setInfoCard] = useState(null)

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

  const fetchAll = useCallback(async (status, city) => {
    setLoading(true)
    setError(null)
    try {
      await Promise.all([fetchStats(), fetchDrivers(status, city)])
    } catch (err) {
      setError(err.message || 'Unable to load verification queue.')
    } finally {
      setLoading(false)
    }
  }, [fetchStats, fetchDrivers])

  useEffect(() => { fetchAll() }, [])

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

  const handleApplyFilters = () => {
    fetchAll(statusFilter, cityFilter)
    setFilterOpen(false)
  }

  const handleClearFilters = () => {
    setStatusFilter('')
    setCityFilter('')
    fetchAll('', '')
    setFilterOpen(false)
  }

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
      const driver = drivers.find(d => d.id === reuploadDialog.driverId)
      if (driver?.documents?.length) {
        await Promise.all(
          driver.documents
            .filter(doc => doc.status !== 'approved')
            .map(doc => api.put(`/verification/${doc.id}/re-upload`))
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

  function getDriverDocStatus(driver, dbType) {
    const doc = driver.documents?.find(d => d.documentType === dbType)
    if (!doc) return 'pending'
    return doc.status
  }

  function getOverallStatus(driver) {
    if (driver.isVerified) return 'approved'
    const docs = driver.documents || []
    if (docs.length === 0) return 'pending'
    if (docs.some(d => d.status === 'rejected')) return 'rejected'
    if (docs.some(d => d.status === 're_upload')) return 're_upload'
    return 'pending'
  }

  const overallStatusStyles = {
    pending: { bg: 'bg-amber-50 dark:bg-amber-500/10', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-500/30' },
    approved: { bg: 'bg-green-50 dark:bg-green-500/10', text: 'text-green-700 dark:text-green-400', border: 'border-green-200 dark:border-green-500/30' },
    rejected: { bg: 'bg-red-50 dark:bg-red-500/10', text: 'text-red-700 dark:text-red-400', border: 'border-red-200 dark:border-red-500/30' },
    re_upload: { bg: 'bg-orange-50 dark:bg-orange-500/10', text: 'text-orange-700 dark:text-orange-400', border: 'border-orange-200 dark:border-orange-500/30' },
  }

  const overallLabels = {
    pending: 'Pending Review',
    approved: 'Approved',
    rejected: 'Rejected',
    re_upload: 'Re-upload Required',
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Driver Verification Queue</h2>
          <p className="text-body-md text-secondary mt-1">Review and validate documentation for new driver partners.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setFilterOpen(!filterOpen)}
            className={`flex items-center gap-2 border px-4 py-2 rounded-xl text-body-sm font-medium transition-colors ${
              filterOpen || statusFilter || cityFilter
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-outline-variant dark:border-outline bg-white dark:bg-surface-container-high text-on-background card-shadow hover:bg-surface-container-low'
            }`}
          >
            <Icon name="filter_list" className="text-sm" /> Filter
            {(statusFilter || cityFilter) && (
              <span className="w-2 h-2 bg-primary rounded-full" />
            )}
          </button>
          <button onClick={() => fetchAll(statusFilter, cityFilter)}
            className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl text-body-sm font-medium hover:opacity-95 transition-opacity">
            <Icon name="refresh" className="text-sm" /> Refresh Queue
          </button>
        </div>
      </div>

      {/* Filter Dropdown */}
      {filterOpen && (
        <div className="glass-card p-4 rounded-xl shadow-sm flex flex-wrap items-center gap-4">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="bg-surface border border-outline-variant rounded-lg px-4 py-2 font-body-md text-secondary focus:ring-2 focus:ring-primary/20 outline-none">
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="re_upload">Re-upload</option>
          </select>
          <select value={cityFilter} onChange={e => setCityFilter(e.target.value)}
            className="bg-surface border border-outline-variant rounded-lg px-4 py-2 font-body-md text-secondary focus:ring-2 focus:ring-primary/20 outline-none">
            <option value="">All Cities</option>
            <option>Mumbai</option>
            <option>Bengaluru</option>
            <option>Delhi</option>
            <option>Hyderabad</option>
            <option>Pune</option>
            <option>Chennai</option>
          </select>
          <button onClick={handleApplyFilters}
            className="px-4 py-2 bg-primary text-on-primary rounded-lg font-label-md font-bold hover:shadow-lg transition-all active:scale-95">
            Apply
          </button>
          <button onClick={handleClearFilters}
            className="px-4 py-2 border border-outline-variant dark:border-outline bg-white dark:bg-surface-container-high rounded-lg font-label-md font-bold text-on-background hover:bg-surface-container-low dark:hover:bg-surface-container-highest transition-colors">
            Clear
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { key: 'pending', label: 'Pending Review', value: stats?.pendingReview ?? '—', icon: 'pending_actions', color: 'text-amber-500', bg: 'bg-amber-500/10', info: 'Number of driver verification applications currently awaiting admin review. These are submissions where a driver has uploaded their documents (license, insurance, profile photo, etc.) but no admin action has been taken yet. Prioritize older submissions to reduce wait times.' },
          { key: 'approved', label: 'Approved Today', value: stats?.approvedToday ?? '—', icon: 'check_circle', color: 'text-green-500', bg: 'bg-green-500/10', info: 'Number of driver verification applications approved by admins today (since midnight IST). Resets daily. Approved drivers gain full access to accept ride requests on the platform.' },
          { key: 'rejected', label: 'Rejected / Flags', value: stats?.rejectedFlags ?? '—', icon: 'cancel', color: 'text-red-500', bg: 'bg-red-500/10', info: 'Number of driver verification applications rejected or flagged today. Includes submissions denied due to invalid documents, policy violations, or quality concerns. Flagged drivers may need follow-up communication.' },
        ].map((kpi, i) => (
          <div key={i} className="glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow" onClick={() => setInfoCard(infoCard === kpi.key ? null : kpi.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className={`p-2 ${kpi.bg} rounded-lg ${kpi.color}`}>
                <Icon name={kpi.icon} />
              </div>
              <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === kpi.key ? null : kpi.key) }}
                className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                <span className="text-[12px] font-bold">i</span>
              </button>
            </div>
            <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider text-[11px]">{kpi.label}</h4>
            <p className="font-display text-headline-lg text-on-background">{kpi.value}</p>
            {infoCard === kpi.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {kpi.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Loading State */}
      {loading && (
        <div className="space-y-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="glass-card rounded-xl p-12 text-center">
          <Icon name="error_outline" className="text-[48px] text-error/40 mx-auto mb-4" />
          <p className="text-body-lg text-secondary mb-4">{error}</p>
          <button onClick={() => fetchAll(statusFilter, cityFilter)}
            className="px-6 py-2.5 bg-primary text-on-primary rounded-xl font-bold text-sm hover:shadow-lg transition-all">
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && drivers.length === 0 && (
        <div className="glass-card rounded-xl p-12 text-center">
          <Icon name="verified_user" className="text-[48px] text-secondary/20 mx-auto mb-4" />
          <p className="text-body-lg text-secondary mb-2">No pending driver verifications.</p>
          <p className="text-body-sm text-secondary/70">All caught up! Check back later for new applications.</p>
        </div>
      )}

      {/* Driver Cards */}
      {!loading && !error && drivers.length > 0 && (
        <div className="space-y-6">
          {drivers.map((driver) => {
            const overall = getOverallStatus(driver)
            const oStyle = overallStatusStyles[overall]
            const progress = driver.documentProgress || '0/4'

            return (
              <div key={driver.id} className="glass-card rounded-xl shadow-sm border border-outline-variant overflow-hidden">
                {/* Header */}
                <div className="p-6 border-b border-outline-variant">
                  <div className="flex flex-wrap justify-between items-start gap-3">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container font-bold text-lg overflow-hidden">
                        {driver.avatarUrl
                          ? <img src={driver.avatarUrl} alt="" className="w-full h-full object-cover" />
                          : getInitials(driver.name)
                        }
                      </div>
                      <div>
                        <h3 className="font-headline-md font-bold text-on-background">{driver.name}</h3>
                        <p className="text-body-sm text-secondary">
                          {driver.driverCode || driver.id?.slice(0, 8)} &middot; {driver.city}
                        </p>
                        <p className="text-body-sm text-secondary">Applied {timeAgo(driver.createdAt)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-body-sm text-secondary font-mono-data">{progress} docs</span>
                      <span className={`px-3 py-1 ${oStyle.bg} ${oStyle.text} text-[12px] font-bold rounded-full border ${oStyle.border}`}>
                        {overallLabels[overall]}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Body */}
                <div className="p-6">
                  <h4 className="font-label-md text-label-md text-secondary uppercase tracking-wider mb-4">Document Checklist</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    {DOC_TYPES.map((docType) => {
                      const docStatus = getDriverDocStatus(driver, docType.dbType)
                      const style = docStatusStyles[docStatus] || docStatusStyles.pending
                      const docRecord = driver.documents?.find(d => d.documentType === docType.dbType)

                      return (
                        <div key={docType.key} className={`p-3 rounded-lg border ${style.bg}`}>
                          <div className="flex items-center gap-2 mb-2">
                            <Icon name={style.icon} className={`text-[18px] ${style.iconColor}`} />
                            <span className="font-label-md text-[11px]">{docType.label}</span>
                          </div>
                          <button
                            onClick={() => docRecord && openDocModal(docRecord)}
                            className={`w-full py-1.5 rounded text-[11px] font-bold ${
                              docRecord ? 'bg-white/80 hover:bg-white dark:bg-surface-container-high dark:hover:bg-surface-container-highest transition-colors' : 'bg-white/50 cursor-default dark:bg-surface-container-low'
                            } ${style.text}`}
                          >
                            {style.label}
                          </button>
                        </div>
                      )
                    })}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-3">
                    <button onClick={() => setConfirmDialog({ open: true, type: 'approve', driverId: driver.id, driverName: driver.name })}
                      className="flex items-center gap-2 px-6 py-2.5 bg-primary text-on-primary rounded-xl font-bold text-sm hover:shadow-lg transition-all active:scale-[0.98]">
                      <Icon name="check_circle" className="text-[18px]" /> Approve Application
                    </button>
                    <button onClick={() => setReuploadDialog({ open: true, driverId: driver.id, driverName: driver.name })}
                      className="flex items-center gap-2 px-6 py-2.5 border border-outline-variant dark:border-outline bg-white dark:bg-surface-container-high rounded-xl font-bold text-sm text-on-background hover:bg-surface-container-low dark:hover:bg-surface-container-highest transition-colors">
                      <Icon name="upload_file" className="text-[18px]" /> Request Re-upload
                    </button>
                    <button onClick={() => setConfirmDialog({ open: true, type: 'reject', driverId: driver.id, driverName: driver.name })}
                      className="flex items-center gap-2 px-6 py-2.5 bg-error/10 text-error rounded-xl font-bold text-sm hover:bg-error/20 transition-colors">
                      <Icon name="cancel" className="text-[18px]" /> Reject
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Document View Modal */}
      {docModal.open && (
        <>
          <div className="fixed inset-0 bg-on-background/20 backdrop-blur-sm z-[60]" onClick={() => setDocModal({ open: false, doc: null, loading: false })} />
          <div className="fixed inset-0 flex items-center justify-center z-[70] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto border border-outline-variant" onClick={e => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between">
                <h3 className="font-headline-md font-bold text-on-background">Document Details</h3>
                <button className="p-2 hover:bg-surface-container rounded-full transition-colors"
                  onClick={() => setDocModal({ open: false, doc: null, loading: false })}>
                  <Icon name="close" />
                </button>
              </div>
              <div className="p-6">
                {docModal.loading ? (
                  <div className="flex items-center justify-center h-32">
                    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : docModal.doc ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 p-4 bg-surface-container-low rounded-xl">
                      <Icon name="description" className="text-primary text-2xl" />
                      <div>
                        <p className="font-bold text-on-background capitalize">{docModal.doc.documentType?.replace(/_/g, ' ')}</p>
                        <p className="text-body-sm text-secondary">Uploaded {docModal.doc.createdAt ? timeAgo(docModal.doc.createdAt) : '—'}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-secondary">Status</span>
                        <span className={`font-bold capitalize ${docStatusStyles[docModal.doc.status]?.text || 'text-secondary'}`}>
                          {docModal.doc.status?.replace(/_/g, ' ')}
                        </span>
                      </div>
                      {docModal.doc.rejectionReason && (
                        <div className="flex justify-between">
                          <span className="text-secondary">Reason</span>
                          <span className="font-medium text-error">{docModal.doc.rejectionReason}</span>
                        </div>
                      )}
                      {docModal.doc.driver && (
                        <div className="flex justify-between">
                          <span className="text-secondary">Driver</span>
                          <span className="font-medium">{docModal.doc.driver.name} ({docModal.doc.driver.driverCode})</span>
                        </div>
                      )}
                    </div>
                    {docModal.doc.documentUrl && (
                      <div className="mt-4">
                        <a href={docModal.doc.documentUrl} target="_blank" rel="noopener noreferrer"
                          className="flex items-center justify-center gap-2 w-full py-3 bg-primary/10 text-primary rounded-xl font-bold text-sm hover:bg-primary/20 transition-colors">
                          <Icon name="open_in_new" className="text-[18px]" /> View Document
                        </a>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Approve / Reject Confirmation Dialog */}
      {confirmDialog.open && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setConfirmDialog({ open: false, type: null, driverId: null, driverName: '' })} />
          <div className="fixed inset-0 flex items-center justify-center z-[90] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-outline-variant p-6" onClick={e => e.stopPropagation()}>
              <div className={`flex items-center justify-center w-12 h-12 rounded-full mx-auto mb-4 ${
                confirmDialog.type === 'approve' ? 'bg-green-100' : 'bg-error/10'
              }`}>
                <Icon name={confirmDialog.type === 'approve' ? 'check_circle' : 'cancel'}
                  className={`text-[24px] ${confirmDialog.type === 'approve' ? 'text-green-600' : 'text-error'}`} />
              </div>
              <h3 className="font-headline-md font-bold text-on-background text-center mb-2">
                {confirmDialog.type === 'approve' ? 'Approve Application?' : 'Reject Application?'}
              </h3>
              <p className="text-body-md text-secondary text-center mb-6">
                {confirmDialog.type === 'approve'
                  ? `Approve ${confirmDialog.driverName}'s application? They will be able to accept rides.`
                  : `Reject ${confirmDialog.driverName}'s application? All documents will be marked as rejected.`
                }
              </p>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDialog({ open: false, type: null, driverId: null, driverName: '' })}
                  className="flex-1 py-2.5 border border-outline-variant dark:border-outline rounded-xl text-body-sm font-bold text-on-background hover:bg-surface-container-low dark:hover:bg-surface-container-high transition-colors">
                  Cancel
                </button>
                <button
                  onClick={confirmDialog.type === 'approve' ? handleApproveConfirm : handleRejectConfirm}
                  disabled={actionLoading}
                  className={`flex-1 py-2.5 rounded-xl text-body-sm font-bold transition-all disabled:opacity-50 ${
                    confirmDialog.type === 'approve'
                      ? 'bg-primary text-on-primary hover:shadow-md'
                      : 'bg-error text-on-error hover:shadow-md'
                  }`}>
                  {actionLoading ? 'Processing...' : confirmDialog.type === 'approve' ? 'Approve' : 'Reject'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Re-upload Confirmation Dialog */}
      {reuploadDialog.open && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setReuploadDialog({ open: false, driverId: null, driverName: '' })} />
          <div className="fixed inset-0 flex items-center justify-center z-[90] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-outline-variant p-6" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-center w-12 h-12 rounded-full bg-orange-100 mx-auto mb-4">
                <Icon name="upload_file" className="text-orange-600 text-[24px]" />
              </div>
              <h3 className="font-headline-md font-bold text-on-background text-center mb-2">Request Re-upload?</h3>
              <p className="text-body-md text-secondary text-center mb-6">
                Request {reuploadDialog.driverName} to re-upload pending documents. They will be notified in the app.
              </p>
              <div className="flex gap-3">
                <button onClick={() => setReuploadDialog({ open: false, driverId: null, driverName: '' })}
                  className="flex-1 py-2.5 border border-outline-variant dark:border-outline rounded-xl text-body-sm font-bold text-on-background hover:bg-surface-container-low dark:hover:bg-surface-container-high transition-colors">
                  Cancel
                </button>
                <button onClick={handleReuploadConfirm} disabled={reuploadLoading}
                  className="flex-1 py-2.5 bg-orange-500 text-white rounded-xl text-body-sm font-bold hover:shadow-md transition-all disabled:opacity-50">
                  {reuploadLoading ? 'Processing...' : 'Request Re-upload'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
