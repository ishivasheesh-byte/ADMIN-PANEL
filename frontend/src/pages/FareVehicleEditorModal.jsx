import Icon from '../components/Icon'
import { Field, VehicleIcon } from './FareManagementComponents'

export default function FareVehicleEditorModal({
  selectedVehicle,
  setShowEditor,
  updateSelectedVehicle,
  saveVehicleEditor,
  formatCurrency,
}) {
  return (
    <div
      className="app-modal-backdrop"
      onClick={() => setShowEditor(false)}
    >
      <div
        className="app-modal max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(event) =>
          event.stopPropagation()
        }
      >
        <div className="p-6 border-b border-outline-variant/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <VehicleIcon
              vehicleType={
                selectedVehicle.vehicleType
              }
            />

            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                Customer Tariff
              </p>
              <h3 className="font-bold text-lg">
                Edit {selectedVehicle.vehicleType}
              </h3>
            </div>
          </div>

          <button
            onClick={() => setShowEditor(false)}
            className="p-2 rounded-lg text-secondary hover:bg-surface-container-low transition-colors"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="rounded-xl bg-primary/5 border border-primary/10 p-4">
            <div className="flex gap-3">
              <Icon
                name="info"
                size={19}
                className="text-primary shrink-0"
              />

              <div>
                <p className="font-bold text-sm">
                  Customer-facing tariff
                </p>
                <p className="text-xs text-secondary mt-1">
                  These values influence the fare estimate
                  and pricing information displayed to
                  customers.
                </p>
              </div>
            </div>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider font-bold text-secondary mb-3">
              Distance & Base Pricing
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                label="Base Fare"
                prefix="₹"
                min={0}
                max={2000}
                step={1}
                value={
                  selectedVehicle.baseFare
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'baseFare',
                    value
                  )
                }
              />

              <Field
                label="Base Distance Included"
                suffix="km"
                min={0}
                max={50}
                step={0.1}
                value={
                  selectedVehicle.baseDistanceIncluded
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'baseDistanceIncluded',
                    value
                  )
                }
              />

              <Field
                label="Per-KM Rate"
                prefix="₹"
                suffix="/km"
                min={0}
                max={200}
                step={0.5}
                value={
                  selectedVehicle.perKm
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'perKm',
                    value
                  )
                }
              />

              <Field
                label="Minimum Ride Fare"
                prefix="₹"
                min={0}
                max={3000}
                step={1}
                value={
                  selectedVehicle.minimumRideFare
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'minimumRideFare',
                    value
                  )
                }
              />
            </div>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider font-bold text-secondary mb-3">
              Time & Waiting Pricing
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                label="Per-Minute Fare"
                prefix="₹"
                suffix="/min"
                min={0}
                max={100}
                step={0.5}
                helperText="Duration rate billed per minute of ride"
                value={
                  selectedVehicle.perMinuteFare
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'perMinuteFare',
                    value
                  )
                }
              />

              <Field
                label="Waiting Charge"
                prefix="₹"
                suffix="/min"
                min={0}
                max={100}
                step={0.5}
                helperText="Rate per minute after grace waiting period"
                value={
                  selectedVehicle.waitingCharge
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'waitingCharge',
                    value
                  )
                }
              />

              <Field
                label="Free Waiting Period"
                suffix="mins"
                min={0}
                max={60}
                step={1}
                helperText="Free minutes allowed upon driver arrival"
                value={
                  selectedVehicle.freeWaitingMinutes
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'freeWaitingMinutes',
                    value
                  )
                }
              />

              <Field
                label="Cancellation Fee"
                prefix="₹"
                min={0}
                max={1000}
                step={1}
                helperText="Penalty applied when rider cancels outside free window"
                value={
                  selectedVehicle.cancellationFee
                }
                onChange={(value) =>
                  updateSelectedVehicle(
                    'cancellationFee',
                    value
                  )
                }
              />
            </div>
          </div>

          <div className="border-t border-outline-variant pt-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-sm">
                  Show in Customer App
                </p>

                <p className="text-xs text-secondary mt-1">
                  Customers can select this vehicle
                  category when enabled.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateSelectedVehicle(
                    'isActive',
                    !selectedVehicle.isActive
                  )
                }
                className={`relative w-12 h-7 rounded-full transition-colors ${
                  selectedVehicle.isActive
                    ? 'bg-primary'
                    : 'bg-gray-300 dark:bg-gray-600'
                }`}
              >
                <span
                  className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                    selectedVehicle.isActive
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Formula Preview */}
          <div className="rounded-xl bg-gray-950 text-white p-5">
            <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">
              Customer Fare Formula
            </p>

            <p className="mt-3 font-mono text-sm leading-relaxed">
              {formatCurrency(
                selectedVehicle.baseFare
              )}{' '}
              base
              {' + '}
              {formatCurrency(
                selectedVehicle.perKm
              )}
              /km
              {' + '}
              {formatCurrency(
                selectedVehicle.perMinuteFare
              )}
              /min
            </p>

            <p className="text-[10px] text-gray-400 mt-2">
              First{' '}
              {selectedVehicle.baseDistanceIncluded}{' '}
              km included in base pricing
            </p>
          </div>
        </div>

        <div className="p-6 border-t border-outline-variant flex gap-3 shrink-0">
          <button
            onClick={() =>
              setShowEditor(false)
            }
            className="app-btn-secondary flex-1"
          >
            Cancel
          </button>

          <button
            onClick={saveVehicleEditor}
            className="app-btn-primary flex-1"
          >
            <Icon name="check" size={17} />
            Apply Changes
          </button>
        </div>
      </div>
    </div>
  )
}

