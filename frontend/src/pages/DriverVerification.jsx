import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import DriverAvatar from '../components/DriverAvatar'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import StatusBadge from '../components/StatusBadge'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { formatDate, formatDateTime } from '../lib/formatDate'
import { downloadDriverDocument } from '../lib/driverDocumentDownload'
import { matchesDriverDocumentType } from '../lib/driverDocumentTypes'
import DriverVerificationActionModals from './DriverVerificationActionModals'
import DriverVerificationDocumentModal from './DriverVerificationDocumentModal'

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
  { key: 'pan', dbType: 'pan_card', label: 'PAN Card', icon: 'credit_card' },
  { key: 'insurance', dbType: 'vehicle_insurance', label: 'Vehicle Insurance', icon: 'verified_user' },
  { key: 'vehicle_photos', dbType: 'vehicle_photos', label: 'Vehicle Photos', icon: 'directions_car' },
]

function matchesVerificationDoc(doc, key) {
  return matchesDriverDocumentType(doc, key, DOC_TYPES.find((item) => item.key === key)?.dbType)
}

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
  const [docActionLoading, setDocActionLoading] = useState(false)
  const [docRejectReason, setDocRejectReason] = useState('')
  const [showDocRejectInput, setShowDocRejectInput] = useState(false)
  const [activeScanSide, setActiveScanSide] = useState('front')
  const [documentDownloadLoading, setDocumentDownloadLoading] = useState(false)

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

  const handleDocumentDownload = async () => {
    const documentId = docModal.doc?.id || docModal.doc?.docId || docModal.doc?.doc_id || docModal.doc?.documentId
    if (!documentId) {
      addToast('This document does not have a downloadable record.', 'error')
      return
    }
    setDocumentDownloadLoading(true)
    try {
      await downloadDriverDocument(documentId, activeScanSide)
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
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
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
                      const doc = driver.documents?.find((d) => matchesVerificationDoc(d, dt.key))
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
                                <span className="text-[8px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300 shrink-0">Required</span>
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

      <DriverVerificationDocumentModal docModal={docModal} setDocModal={setDocModal} activeScanSide={activeScanSide} setActiveScanSide={setActiveScanSide} docRejectReason={docRejectReason} setDocRejectReason={setDocRejectReason} showDocRejectInput={showDocRejectInput} setShowDocRejectInput={setShowDocRejectInput} addToast={addToast} documentDownloadLoading={documentDownloadLoading} docActionLoading={docActionLoading} handleDocumentDownload={handleDocumentDownload} handleSingleDocApprove={handleSingleDocApprove} handleSingleDocReject={handleSingleDocReject} handleSingleDocReupload={handleSingleDocReupload} formatDateTime={formatDateTime} getOfficialDocNumber={getOfficialDocNumber} />

      <DriverVerificationActionModals
        confirmDialog={confirmDialog}
        setConfirmDialog={setConfirmDialog}
        actionLoading={actionLoading}
        handleApproveConfirm={handleApproveConfirm}
        handleRejectConfirm={handleRejectConfirm}
        reuploadDialog={reuploadDialog}
        setReuploadDialog={setReuploadDialog}
        reuploadLoading={reuploadLoading}
        handleReuploadConfirm={handleReuploadConfirm}
      />
    </main>
  )
}
