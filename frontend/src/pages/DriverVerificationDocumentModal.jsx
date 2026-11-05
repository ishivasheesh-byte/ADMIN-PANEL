import Icon from '../components/Icon'
import DriverAvatar from '../components/DriverAvatar'
import StatusBadge from '../components/StatusBadge'
import DriverDocumentPreview from '../components/DriverDocumentPreview'

export default function DriverVerificationDocumentModal({ docModal, setDocModal, activeScanSide, setActiveScanSide, docRejectReason, setDocRejectReason, showDocRejectInput, setShowDocRejectInput, addToast, documentDownloadLoading, docActionLoading, handleDocumentDownload, handleSingleDocApprove, handleSingleDocReject, handleSingleDocReupload, formatDateTime, getOfficialDocNumber }) {
  return (
    <>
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
                              onClick={() => setActiveScanSide('front')}
                              className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                                activeScanSide === 'front' ? 'bg-surface text-primary shadow-sm' : 'text-secondary hover:text-on-surface'
                              }`}
                            >
                              Front Scan
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveScanSide('back')}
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
                      {frontUrl ? (
                        <DriverDocumentPreview
                          documentId={docModal.doc?.id || docModal.doc?.docId || docModal.doc?.doc_id || docModal.doc?.documentId}
                          side={activeScanSide === 'back' && hasBack ? 'back' : 'front'}
                        />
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
                    {docModal.doc && (docModal.doc.documentUrl || docModal.doc.extractedData?.frontImageUrl || docModal.doc.extractedData?.url || docModal.doc.extractedData?.fileUrl || docModal.doc.extractedData?.imageUrl) && (
                      <button
                        type="button"
                        disabled={documentDownloadLoading}
                        onClick={handleDocumentDownload}
                        className="app-button app-button-secondary px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                      >
                        <Icon name={documentDownloadLoading ? 'progress_activity' : 'download'} size={15} />
                        <span>{documentDownloadLoading ? 'Downloading…' : 'Download'}</span>
                      </button>
                    )}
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


    </>
  )
}
