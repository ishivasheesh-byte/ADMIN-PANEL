import Icon from '../components/Icon'

export default function FareManagementConfirmModal({
  open,
  saving,
  activeVehicles,
  nightEnabled,
  setShowConfirm,
  handleSave,
}) {
  if (!open) return null

  return (
    <div
      className="app-modal-backdrop"
      onClick={() =>
        !saving && setShowConfirm(false)
      }
    >
      <div
        className="app-modal max-w-md p-6"
        onClick={(event) =>
          event.stopPropagation()
        }
      >
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-600 flex items-center justify-center shrink-0">
            <Icon name="warning" size={24} />
          </div>

          <div>
            <h3 className="font-bold text-lg">
              Publish Customer Pricing?
            </h3>

            <p className="text-sm text-secondary mt-1 leading-relaxed">
              Saving these changes will update the tariff
              configuration used for new customer rides.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-surface-container-low p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-secondary">
              Active vehicle classes
            </span>

            <span className="font-bold">
              {activeVehicles.length}
            </span>
          </div>

          <div className="flex justify-between text-sm">
            <span className="text-secondary">
              Peak pricing
            </span>

            <span className="font-bold">
              {nightEnabled
                ? 'Enabled'
                : 'Normal'}
            </span>
          </div>

          <div className="flex justify-between text-sm">
            <span className="text-secondary">
              Pricing zone
            </span>

            <span className="font-bold">
              Delhi NCR
            </span>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button
            onClick={() =>
              setShowConfirm(false)
            }
            disabled={saving}
            className="app-btn-secondary flex-1"
          >
            Cancel
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="app-btn-primary flex-1 disabled:opacity-50"
          >
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Publishing...
              </>
            ) : (
              <>
                <Icon name="publish" size={17} />
                Publish Pricing
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

