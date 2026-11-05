import Icon from '../components/Icon'

export default function DriverVerificationActionModals({
  confirmDialog,
  setConfirmDialog,
  actionLoading,
  handleApproveConfirm,
  handleRejectConfirm,
  reuploadDialog,
  setReuploadDialog,
  reuploadLoading,
  handleReuploadConfirm,
}) {
  return (
    <>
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
    </>
  )
}
