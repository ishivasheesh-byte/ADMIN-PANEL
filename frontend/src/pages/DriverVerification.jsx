import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import StatusBadge from '../components/StatusBadge'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { formatDate, formatDateTime } from '../lib/formatDate'

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'DR'
}

function getDefaultAvatar(name = 'Driver') {
  const initials = getInitials(name);
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%233B82F6"/><stop offset="100%" stop-color="%231D4ED8"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="%23ffffff" font-family="-apple-system,BlinkMacSystemFont,sans-serif" font-size="36" font-weight="700">${initials}</text></svg>`;
}

function DriverAvatar({ driver, size = 48, className = '' }) {
  const avatarSrc = driver?.avatarUrl || driver?.profilePhotoUrl || getDefaultAvatar(driver?.name);
  const [currentSrc, setCurrentSrc] = useState(avatarSrc);

  useEffect(() => {
    setCurrentSrc(driver?.avatarUrl || driver?.profilePhotoUrl || getDefaultAvatar(driver?.name));
  }, [driver?.avatarUrl, driver?.profilePhotoUrl, driver?.name]);

  return (
    <div
      className={`rounded-full overflow-hidden shrink-0 bg-surface-container flex items-center justify-center border border-outline-variant/50 shadow-sm ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={currentSrc}
        alt={driver?.name || 'Driver Avatar'}
        className="w-full h-full object-cover"
        onError={() => setCurrentSrc(getDefaultAvatar(driver?.name))}
      />
    </div>
  );
}

function getOfficialDocNumber(doc, driver, dtKey) {
  if (doc?.documentNumber) return doc.documentNumber;
  const ext = doc?.extractedData || {};
  if (dtKey === 'license') {
    return ext.dl_number || ext.dlNumber || ext.licenseNumber || ext.license_number || ext.driving_licence_number || driver?.drivingLicenceNumber || null;
  }
  if (dtKey === 'rc') {
    return ext.rc_number || ext.rcNumber || ext.registrationNumber || ext.regNo || ext.plateNumber || driver?.rcNumber || driver?.vehicle?.plateNumber || null;
  }
  if (dtKey === 'aadhaar') {
    return ext.aadhaar || ext.aadhaar_number || ext.aadhaarNumber || ext.uid || driver?.aadhaarNumber || null;
  }
  return ext.documentNumber || ext.number || null;
}

const DOC_TYPES = [
  { key: 'license', dbType: 'license', label: 'Driving License', icon: 'badge' },
  { key: 'aadhaar', dbType: 'aadhaar', label: 'Aadhaar Card', icon: 'credit_card' },
  { key: 'rc', dbType: 'rc_book', label: 'RC Book', icon: 'description' },
]

export default function DriverVerification() {
  const { socket } = useSocket()
  const { addToast } = useToast()
  const [stats, setStats] = useState(null)
  const [drivers, setDrivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [cityFilter, setCityFilter] = useState('')

  // Modal states
  const [docModal, setDocModal] = useState({
    open: false,
    doc: null,
    driver: null,
    loading: false,
    isMissing: false,
    missingType: null,
  })
  const [imageError, setImageError] = useState(false)
  const [docActionLoading, setDocActionLoading] = useState(false)
  const [docRejectReason, setDocRejectReason] = useState('')
  const [showDocRejectInput, setShowDocRejectInput] = useState(false)
  const [activeScanSide, setActiveScanSide] = useState('front')

  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    type: null,
    driverId: null,
    driverName: '',
    reason: '',
  })
  const [actionLoading, setActionLoading] = useState(false)

  const [reuploadDialog, setReuploadDialog] = useState({
    open: false,
    driverId: null,
    driverName: '',
  })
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

  const openDocModal = async (doc, driver, dt) => {
    const docId = doc.id || doc.docId || doc.doc_id || doc.documentId
    setImageError(false)
    setShowDocRejectInput(false)
    setDocRejectReason('')
    setActiveScanSide('front')
    setDocModal({
      open: true,
      doc: null,
      driver,
      loading: true,
      isMissing: false,
      missingType: dt,
    })
    try {
      const res = await api.get(`/verification/document/${docId}`)
      setDocModal({
        open: true,
        doc: res.data.data,
        driver: driver || res.data.data?.driver,
        loading: false,
        isMissing: false,
        missingType: dt,
      })
    } catch {
      setDocModal({
        open: true,
        doc,
        driver,
        loading: false,
        isMissing: false,
        missingType: dt,
      })
    }
  }

  const openMissingDocModal = (dt, driver) => {
    setDocModal({
      open: true,
      doc: null,
      driver,
      loading: false,
      isMissing: true,
      missingType: dt,
    })
  }

  // Single document actions
  const handleSingleDocApprove = async () => {
    const targetDocId = docModal.doc?.id || docModal.doc?.docId || docModal.doc?.doc_id || docModal.doc?.documentId
    if (!targetDocId) return
    setDocActionLoading(true)
    try {
      await api.put(`/verification/${targetDocId}/approve`)
      addToast({
        type: 'driver_approved',
        title: 'Document Approved',
        message: `${docModal.missingType?.label || 'Document'} (ID #${targetDocId}) has been approved successfully.`,
      })
      setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Approval Failed',
        message: err.response?.data?.message || 'Failed to approve document',
      })
    } finally {
      setDocActionLoading(false)
    }
  }

  const handleSingleDocReject = async () => {
    const targetDocId = docModal.doc?.id || docModal.doc?.docId || docModal.doc?.doc_id || docModal.doc?.documentId
    if (!targetDocId) return
    setDocActionLoading(true)
    try {
      await api.put(`/verification/${targetDocId}/reject`, {
        reason: docRejectReason.trim() || 'Document does not satisfy requirements',
      })
      addToast({
        type: 'driver_rejected',
        title: 'Document Rejected',
        message: `${docModal.missingType?.label || 'Document'} (ID #${targetDocId}) marked as rejected.`,
      })
      setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Rejection Failed',
        message: err.response?.data?.message || 'Failed to reject document',
      })
    } finally {
      setDocActionLoading(false)
    }
  }

  const handleSingleDocReupload = async () => {
    const targetDocId = docModal.doc?.id || docModal.doc?.docId || docModal.doc?.doc_id || docModal.doc?.documentId
    if (!targetDocId) return
    setDocActionLoading(true)
    try {
      await api.put(`/verification/${targetDocId}/re-upload`)
      addToast({
        type: 'driver_document_uploaded',
        title: 'Re-upload Requested',
        message: `Notification sent to driver to re-upload ${docModal.missingType?.label || 'document'} (ID #${targetDocId}).`,
      })
      setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Re-upload Request Failed',
        message: err.response?.data?.message || 'Failed to request document re-upload',
      })
    } finally {
      setDocActionLoading(false)
    }
  }

  // Driver level actions
  const handleApproveConfirm = async () => {
    setActionLoading(true)
    try {
      await api.post(`/verification/${confirmDialog.driverId}/approve-all`)
      addToast({
        type: 'driver_approved',
        title: 'Driver Verified',
        message: `${confirmDialog.driverName} has been approved and activated.`,
      })
      setConfirmDialog({ open: false, type: null, driverId: null, driverName: '', reason: '' })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Verification Failed',
        message: err.response?.data?.message || 'Failed to approve driver',
      })
    } finally {
      setActionLoading(false)
    }
  }

  const handleRejectConfirm = async () => {
    setActionLoading(true)
    try {
      await api.post(`/verification/${confirmDialog.driverId}/reject-all`, {
        reason: confirmDialog.reason.trim() || 'Failed verification checks',
      })
      addToast({
        type: 'driver_rejected',
        title: 'Driver Application Rejected',
        message: `${confirmDialog.driverName} has been rejected.`,
      })
      setConfirmDialog({ open: false, type: null, driverId: null, driverName: '', reason: '' })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Rejection Failed',
        message: err.response?.data?.message || 'Failed to reject driver',
      })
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
      addToast({
        type: 'driver_document_uploaded',
        title: 'Re-upload Notice Sent',
        message: `Requested fresh document uploads from ${reuploadDialog.driverName}.`,
      })
      setReuploadDialog({ open: false, driverId: null, driverName: '' })
      fetchAll(statusFilter, cityFilter)
    } catch (err) {
      addToast({
        type: 'server_error',
        title: 'Request Failed',
        message: err.response?.data?.message || 'Failed to request re-upload',
      })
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

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (docModal.open) setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })
        if (confirmDialog.open) setConfirmDialog({ open: false, type: null, driverId: null, driverName: '', reason: '' })
        if (reuploadDialog.open) setReuploadDialog({ open: false, driverId: null, driverName: '' })
      }
    }
    if (docModal.open || confirmDialog.open || reuploadDialog.open) {
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }
  }, [docModal.open, confirmDialog.open, reuploadDialog.open])

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        title="Driver Verification Queue"
        description="Verify driver KYC credentials and vehicle documents before onboarding."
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
          value={stats?.waitingReview ?? stats?.pendingReview ?? '—'}
          sub="Drivers awaiting KYC decision"
          icon="hourglass_empty"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Number of driver documents currently pending administrative verification."
        />
        <StatCard
          label="Approved Today"
          value={stats?.approvedToday ?? '—'}
          sub="Successfully onboarded today"
          icon="verified"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="Documents reviewed and approved today in IST."
        />
        <StatCard
          label="Rejected"
          value={stats?.rejected ?? stats?.rejectedFlags ?? '—'}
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
          info="Driver partner profiles where mandatory documents are still awaiting initial upload."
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
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[1, 2, 3, 4, 5].map((j) => (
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
                    <DriverAvatar driver={driver} size={48} />
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-semibold text-on-surface">{driver.name}</h4>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-container text-secondary">
                          {driver.driverCode || `DRV-${String(driver.id).padStart(4, '0')}`}
                        </span>
                        <StatusBadge status={overall} />
                      </div>
                      <p className="text-xs text-secondary mt-0.5">
                        {driver.phone} • {driver.city || '—'} • Joined{' '}
                        {driver.createdAt ? formatDate(new Date(driver.createdAt)) : 'Recently'}
                        {driver.vehicle?.model && (
                          <> • <span className="text-on-surface font-medium">{driver.vehicle.model}</span> ({driver.vehicle.plateNumber || 'No Plate'})</>
                        )}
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
                          reason: '',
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
                          reason: '',
                        })
                      }
                      className="app-button app-button-danger px-3.5 py-1.5 text-xs font-semibold rounded-xl"
                    >
                      Reject
                    </button>
                  </div>
                </div>

                {/* Documents Grid - 3 Core Verification Documents */}
                <div className="p-5">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {DOC_TYPES.map((dt) => {
                      const doc = driver.documents?.find((d) => {
                        const rawType = String(d.documentType || d.docType || '').toLowerCase().trim()
                        const upperType = String(d.docType || d.documentType || '').toUpperCase().trim()
                        if (dt.key === 'license') {
                          return (
                            rawType === 'license' ||
                            rawType === 'driving_licence' ||
                            rawType === 'driving_license' ||
                            upperType === 'DRIVING_LICENCE' ||
                            upperType === 'DRIVING_LICENSE' ||
                            upperType === 'LICENSE'
                          )
                        }
                        if (dt.key === 'aadhaar') {
                          return (
                            rawType === 'aadhaar' ||
                            rawType === 'aadhar' ||
                            upperType === 'AADHAAR' ||
                            upperType === 'AADHAR'
                          )
                        }
                        if (dt.key === 'rc') {
                          return rawType === 'rc' || rawType === 'rc_book' || upperType === 'RC' || upperType === 'RC_BOOK'
                        }
                        return d.documentType === dt.dbType || d.docType === dt.dbType
                      })
                      const st = doc ? doc.status : 'missing'
                      const docId = doc?.id || doc?.docId || doc?.doc_id || doc?.documentId
                      const officialNo = getOfficialDocNumber(doc, driver, dt.key)
                      const hasScan = Boolean(doc?.documentUrl || doc?.extractedData?.frontImageUrl || doc?.extractedData?.url || doc?.extractedData?.fileUrl)

                      return (
                        <button
                          key={dt.key}
                          type="button"
                          onClick={() => {
                            if (doc) {
                              openDocModal(doc, driver, dt)
                            } else {
                              openMissingDocModal(dt, driver)
                            }
                          }}
                          className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            doc
                              ? 'cursor-pointer hover:border-primary hover:shadow-soft bg-surface-container-low/70'
                              : 'cursor-pointer bg-surface-container/30 border-dashed border-outline-variant/60 hover:border-outline-variant hover:bg-surface-container/50'
                          }`}
                          title={doc ? `Click to review ${dt.label}${officialNo ? ` (${officialNo})` : ''}${docId ? ` [ID: #${docId}]` : ''}` : `${dt.label} not uploaded yet — click to notify driver`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <Icon
                              name={dt.icon}
                              size={20}
                              className={`shrink-0 ${doc ? 'text-primary' : 'text-secondary/70'}`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-bold text-on-surface truncate">{dt.label}</p>
                                {hasScan && (
                                  <span className="text-[9px] px-1.5 py-0.2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold rounded shrink-0">
                                    Scan Attached
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-secondary mt-0.5">
                                <span className="capitalize">{st.replace(/_/g, ' ')}</span>
                                {officialNo && (
                                  <>
                                    <span>•</span>
                                    <span className="font-mono font-semibold text-on-surface truncate max-w-[110px]" title={`Document Number: ${officialNo}`}>
                                      {officialNo}
                                    </span>
                                  </>
                                )}
                                {docId && (
                                  <>
                                    <span>•</span>
                                    <span className="font-mono font-medium text-primary bg-primary/10 px-1 py-0.5 rounded" title={`Record ID: #${docId}`}>
                                      #{docId}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <StatusBadge status={st === 'missing' ? 'pending' : st} label={st} />
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Document View / Review Modal */}
      {docModal.open && (
        <div className="app-modal-backdrop" onClick={() => setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })}>
          <div className="app-modal max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                  <Icon name={docModal.missingType?.icon || 'description'} size={20} className="text-primary" />
                  <span>{docModal.missingType?.label || docModal.doc?.documentType?.replace(/_/g, ' ').toUpperCase() || 'Document Preview'}</span>
                </h3>
                {docModal.driver && (
                  <div className="flex items-center gap-2 mt-1">
                    <DriverAvatar driver={docModal.driver} size={24} />
                    <p className="text-xs text-secondary">
                      Driver: <span className="font-semibold text-on-surface">{docModal.driver.name}</span> ({docModal.driver.driverCode || `DRV-${docModal.driver.id}`}) • {docModal.driver.phone || 'No phone'}
                    </p>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })}
                className="p-1 rounded-lg text-secondary hover:text-on-surface focus:outline-none"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {docModal.loading ? (
              <div className="h-48 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            ) : docModal.isMissing ? (
              /* Missing Document State */
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-3">
                  <Icon name="info" size={20} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Document Not Submitted</p>
                    <p className="mt-1 text-secondary leading-relaxed">
                      The driver has not uploaded their <strong>{docModal.missingType?.label}</strong> yet. You can send a reminder notification or contact them directly.
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-surface-container-low rounded-xl text-xs space-y-2">
                  <p className="font-semibold text-on-surface">Driver Contact Information:</p>
                  <p className="text-secondary">Phone: <strong className="text-on-surface">{docModal.driver?.phone || 'Not available'}</strong></p>
                  <p className="text-secondary">Email: <strong className="text-on-surface">{docModal.driver?.email || 'Not available'}</strong></p>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
                  <button
                    type="button"
                    onClick={() => {
                      addToast({
                        type: 'system_alert',
                        title: 'Reminder Sent',
                        message: `Upload reminder sent to ${docModal.driver?.name} for ${docModal.missingType?.label}.`,
                      })
                      setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })
                    }}
                    className="app-button app-button-primary px-4 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                  >
                    <Icon name="send" size={15} />
                    <span>Send Upload Reminder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })}
                    className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              /* Existing Document State */
              <div className="space-y-4 text-xs">
                {(() => {
                  const frontUrl = docModal.doc?.documentUrl || docModal.doc?.extractedData?.frontImageUrl || docModal.doc?.extractedData?.front_url || docModal.doc?.extractedData?.url || docModal.doc?.extractedData?.secure_url || docModal.doc?.extractedData?.fileUrl || docModal.doc?.extractedData?.imageUrl;
                  const backUrl = docModal.doc?.backDocumentUrl || docModal.doc?.extractedData?.backImageUrl || docModal.doc?.extractedData?.back_url || docModal.doc?.extractedData?.backUrl;
                  const hasBack = Boolean(backUrl && backUrl !== frontUrl);
                  const activeUrl = activeScanSide === 'back' && hasBack ? backUrl : frontUrl;
                  const officialDocNo = getOfficialDocNumber(docModal.doc, docModal.driver, docModal.missingType?.key);

                  return (
                    <>
                      {/* Scan view toggle if multi-page/side exists */}
                      {hasBack && (
                        <div className="flex items-center justify-between bg-surface-container-low p-2 rounded-xl border border-outline-variant/60">
                          <span className="text-xs font-medium text-secondary">Multi-side Document Scans:</span>
                          <div className="inline-flex p-0.5 rounded-lg bg-surface-container border border-outline-variant/60">
                            <button
                              type="button"
                              onClick={() => { setActiveScanSide('front'); setImageError(false); }}
                              className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                                activeScanSide === 'front' ? 'bg-surface text-primary shadow-sm' : 'text-secondary hover:text-on-surface'
                              }`}
                            >
                              Front Scan
                            </button>
                            <button
                              type="button"
                              onClick={() => { setActiveScanSide('back'); setImageError(false); }}
                              className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                                activeScanSide === 'back' ? 'bg-surface text-primary shadow-sm' : 'text-secondary hover:text-on-surface'
                              }`}
                            >
                              Back Scan
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Visual Attachment or Digital Credential */}
                      {activeUrl ? (
                        (activeUrl.toLowerCase().includes('.pdf') || docModal.doc.extractedData?.format === 'pdf') ? (
                          <div className="space-y-2">
                            <div className="h-72 rounded-xl overflow-hidden border border-outline-variant bg-surface-container">
                              <iframe
                                src={activeUrl}
                                title="Document PDF"
                                className="w-full h-full border-none"
                              />
                            </div>
                            <div className="flex justify-end">
                              <a
                                href={activeUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs text-primary font-semibold hover:underline flex items-center gap-1"
                              >
                                <Icon name="open_in_new" size={14} /> Open PDF in New Tab
                              </a>
                            </div>
                          </div>
                        ) : imageError ? (
                          <div className="p-4 rounded-xl bg-surface-container/60 border border-outline-variant/60 space-y-2">
                            <div className="flex items-start gap-3">
                              <Icon name="broken_image" size={20} className="text-amber-500 shrink-0 mt-0.5" />
                              <div>
                                <p className="text-xs font-semibold text-on-surface">Image preview could not be loaded</p>
                                <p className="text-xs text-secondary mt-0.5">
                                  The document URL may be protected or unreachable. You can attempt opening it directly:
                                </p>
                              </div>
                            </div>
                            <a
                              href={activeUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1"
                            >
                              <Icon name="open_in_new" size={14} /> Open Document Link
                            </a>
                          </div>
                        ) : (
                          <div className="relative rounded-xl overflow-hidden border border-outline-variant bg-black/5 flex items-center justify-center max-h-72">
                            <img
                              src={activeUrl}
                              alt="Document scan"
                              className="max-h-72 w-auto object-contain"
                              onError={() => setImageError(true)}
                            />
                            <a
                              href={activeUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="absolute bottom-2 right-2 px-2.5 py-1 bg-black/70 hover:bg-black text-white text-[11px] rounded-lg flex items-center gap-1 font-semibold"
                            >
                              <Icon name="open_in_new" size={13} /> Full Screen
                            </a>
                          </div>
                        )
                      ) : (
                        <div className="p-4 rounded-xl bg-gradient-to-br from-surface-container-low to-surface-container border border-outline-variant/60 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                <Icon name={docModal.missingType?.icon || 'badge'} size={20} />
                              </div>
                              <div>
                                <h4 className="text-xs font-bold text-on-surface">{docModal.missingType?.label || 'Electronic Credential'}</h4>
                                <p className="text-[10px] text-secondary">Verified electronic document record on driver profile</p>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface text-secondary border border-outline-variant">
                              ID: #{docModal.doc?.id}
                            </span>
                          </div>
                          <div className="p-3 bg-surface rounded-lg border border-outline-variant/40 flex items-center justify-between">
                            <div>
                              <span className="text-[10px] text-secondary uppercase font-semibold block">Official Document Number</span>
                              <span className="font-mono text-sm sm:text-base font-bold text-primary tracking-wider">
                                {officialDocNo || 'Pending Driver Upload'}
                              </span>
                            </div>
                            {officialDocNo && (
                              <Icon name="verified" size={22} className="text-emerald-500" />
                            )}
                          </div>
                        </div>
                      )}

                      {/* Status and Identification Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
                        <div>
                          <span className="text-secondary block text-[10px] uppercase font-bold">Verification Status</span>
                          <div className="mt-1">
                            <StatusBadge status={docModal.doc?.status} />
                          </div>
                        </div>
                        <div>
                          <span className="text-secondary block text-[10px] uppercase font-bold">Uploaded At</span>
                          <span className="font-semibold text-on-surface block mt-1">
                            {docModal.doc?.createdAt ? formatDateTime(new Date(docModal.doc.createdAt)) : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-secondary block text-[10px] uppercase font-bold">System Doc ID</span>
                          <span className="font-mono text-on-surface block mt-1 font-bold">
                            {docModal.doc?.id || docModal.doc?.docId || docModal.doc?.doc_id || docModal.doc?.documentId ? `#${docModal.doc.id || docModal.doc.docId || docModal.doc.doc_id || docModal.doc.documentId}` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-secondary block text-[10px] uppercase font-bold">Official Document ID</span>
                          <span className="font-mono text-primary block mt-1 font-bold truncate" title={officialDocNo || 'Not specified'}>
                            {officialDocNo || '—'}
                          </span>
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Extracted Metadata Card */}
                {docModal.doc?.extractedData && typeof docModal.doc.extractedData === 'object' && Object.keys(docModal.doc.extractedData).length > 0 && (
                  <div className="p-4 rounded-xl border border-outline-variant/60 bg-surface-container-low/50 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Icon name="document_scanner" size={16} className="text-primary" />
                      <h4 className="font-bold text-on-surface text-xs">Extracted OCR Metadata</h4>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {Object.entries(docModal.doc.extractedData)
                        .filter(([k]) => !['documentUrl', 'url', 'document_url', 'file_url'].includes(k))
                        .map(([k, v]) => (
                          <div key={k} className="p-2 rounded-lg bg-surface-container/40">
                            <span className="text-[10px] text-secondary uppercase font-semibold block capitalize">
                              {k.replace(/_/g, ' ')}
                            </span>
                            <span className="font-medium text-on-surface font-mono break-all">
                              {typeof v === 'object' ? JSON.stringify(v) : String(v || '—')}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Optional Inline Reject Reason Input */}
                {showDocRejectInput && (
                  <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20 space-y-2">
                    <label className="block text-xs font-semibold text-red-700 dark:text-red-300">
                      Reason for Document Rejection:
                    </label>
                    <input
                      type="text"
                      value={docRejectReason}
                      onChange={(e) => setDocRejectReason(e.target.value)}
                      placeholder="e.g. Expired license, blurred photo, mismatched name"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-red-300 dark:border-red-700 bg-surface text-on-surface focus:outline-none"
                    />
                  </div>
                )}

                {/* Modal Review Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant/60">
                  <div className="flex items-center gap-2">
                    {docModal.doc?.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={docActionLoading}
                        onClick={handleSingleDocApprove}
                        className="app-button app-button-primary px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                      >
                        <Icon name="check_circle" size={15} />
                        <span>{docActionLoading ? 'Saving...' : 'Approve Document'}</span>
                      </button>
                    )}
                    {docModal.doc?.status !== 'rejected' && (
                      showDocRejectInput ? (
                        <button
                          type="button"
                          disabled={docActionLoading}
                          onClick={handleSingleDocReject}
                          className="app-button app-button-danger px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                        >
                          <Icon name="cancel" size={15} />
                          <span>Confirm Rejection</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowDocRejectInput(true)}
                          className="app-button app-button-danger px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                        >
                          <Icon name="cancel" size={15} />
                          <span>Reject...</span>
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={docActionLoading}
                      onClick={handleSingleDocReupload}
                      className="app-button app-button-secondary px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                    >
                      <Icon name="upload" size={15} />
                      <span>Request Re-upload</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDocModal({ open: false, doc: null, driver: null, loading: false, isMissing: false, missingType: null })}
                    className="app-button app-button-secondary px-4 py-1.5 text-xs font-semibold rounded-xl"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Approve/Reject All Confirmation Modal */}
      {confirmDialog.open && (
        <div className="app-modal-backdrop" onClick={() => setConfirmDialog({ open: false, type: null, driverId: null, driverName: '', reason: '' })}>
          <div className="app-modal max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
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

            {confirmDialog.type === 'reject' && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-secondary">Rejection Reason:</label>
                <input
                  type="text"
                  value={confirmDialog.reason}
                  onChange={(e) => setConfirmDialog((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder="e.g. Inauthentic documentation"
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-outline-variant bg-surface-container-low text-on-surface focus:outline-none focus:border-primary"
                />
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog({ open: false, type: null, driverId: null, driverName: '', reason: '' })}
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

      {/* Driver-Level Re-upload Modal */}
      {reuploadDialog.open && (
        <div className="app-modal-backdrop" onClick={() => setReuploadDialog({ open: false, driverId: null, driverName: '' })}>
          <div className="app-modal max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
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
