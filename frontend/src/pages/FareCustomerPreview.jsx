import Icon from '../components/Icon'
import { formatCurrency, VehicleIcon } from './FareManagementComponents'

export default function FareCustomerPreview({
  showPreview,
  previewVehicle,
  vehicles,
  setSelectedVehicle,
}) {
  if (!showPreview) return null

  return (
      <aside className="space-y-4">
        <div className="app-card overflow-hidden sticky top-6">
          <div className="p-5 border-b border-outline-variant/60">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                  Live Simulation
                </p>
                <h3 className="font-bold text-lg mt-1">
                  Rider App Preview
                </h3>
              </div>

              <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center">
                <Icon
                  name="smartphone"
                  size={19}
                  className="text-secondary"
                />
              </div>
            </div>
          </div>

          <div className="p-5">
            {/* Phone */}
            <div className="mx-auto max-w-[290px] rounded-[28px] border-[6px] border-gray-900 dark:border-gray-950 bg-white dark:bg-gray-900 shadow-xl overflow-hidden">
              <div className="h-6 bg-gray-900 flex justify-center">
                <div className="w-20 h-4 bg-black rounded-b-xl" />
              </div>

              <div className="p-4 space-y-4">
                <div>
                  <p className="text-[10px] text-secondary">
                    Where are you going?
                  </p>

                  <p className="font-bold text-sm mt-1">
                    Select a ride
                  </p>
                </div>

                {previewVehicle && (
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <VehicleIcon
                          vehicleType={
                            previewVehicle.vehicleType
                          }
                          size={20}
                        />

                        <div>
                          <p className="font-bold text-sm">
                            {
                              previewVehicle.vehicleType
                            }
                          </p>
                          <p className="text-[10px] text-secondary">
                            4 seats • 8 min away
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="font-mono font-bold text-sm">
                          {formatCurrency(
                            Math.max(
                              previewVehicle.minimumRideFare,
                              previewVehicle.baseFare
                            )
                          )}
                        </p>
                        <p className="text-[11px] text-secondary">
                          estimated
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      <span className="px-2 py-1 rounded-md bg-white dark:bg-gray-800 border border-outline-variant text-[10px] font-bold">
                        {formatCurrency(
                          previewVehicle.baseFare
                        )}{' '}
                        base
                      </span>

                      <span className="px-2 py-1 rounded-md bg-white dark:bg-gray-800 border border-outline-variant text-[10px] font-bold">
                        +
                        {formatCurrency(
                          previewVehicle.perKm
                        )}
                        /km
                      </span>

                      <span className="px-2 py-1 rounded-md bg-white dark:bg-gray-800 border border-outline-variant text-[10px] font-bold">
                        +
                        {formatCurrency(
                          previewVehicle.perMinuteFare
                        )}
                        /min
                      </span>
                    </div>
                  </div>
                )}

                {vehicles
                  .filter(
                    (vehicle) =>
                      vehicle.isActive &&
                      vehicle.vehicleType !==
                        previewVehicle?.vehicleType
                  )
                  .slice(0, 2)
                  .map((vehicle) => (
                    <button
                      key={vehicle.vehicleType}
                      onClick={() =>
                        setSelectedVehicle({
                          ...vehicle,
                        })
                      }
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-outline-variant hover:border-primary/30 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2">
                        <VehicleIcon
                          vehicleType={
                            vehicle.vehicleType
                          }
                          size={17}
                        />

                        <div>
                          <p className="font-bold text-xs">
                            {vehicle.vehicleType}
                          </p>
                          <p className="text-[11px] text-secondary">
                            From{' '}
                            {formatCurrency(
                              vehicle.minimumRideFare
                            )}
                          </p>
                        </div>
                      </div>

                      <Icon
                        name="chevron_right"
                        size={16}
                        className="text-secondary"
                      />
                    </button>
                  ))}
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-surface-container-low p-3">
              <div className="flex gap-2">
                <Icon
                  name="info"
                  size={17}
                  className="text-primary shrink-0"
                />

                <p className="text-[11px] leading-relaxed text-secondary">
                  Preview updates automatically from the
                  selected tariff. This represents the
                  pricing information customers can see
                  before booking.
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
  )
}
