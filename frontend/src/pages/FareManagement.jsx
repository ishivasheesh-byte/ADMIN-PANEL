import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { DEFAULT_VEHICLES, Field, formatCurrency, getVehicleMeta, normalizeVehicle, Skeleton, SummaryCard, StatusBadge, VehicleIcon, VEHICLE_CONFIG } from './FareManagementComponents'
import FareManagementConfirmModal from './FareManagementConfirmModal'
import FareVehicleEditorModal from './FareVehicleEditorModal'
import FareCustomerPreview from './FareCustomerPreview'
import FarePricingRules from './FarePricingRules'

export default function FareManagement() {
  const { hasPermission } = useAuth()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [vehicles, setVehicles] = useState([])
  const [originalVehicles, setOriginalVehicles] = useState([])

  const [regionSettings, setRegionSettings] = useState({})
  const [originalRegionSettings, setOriginalRegionSettings] = useState({})

  const [selectedVehicle, setSelectedVehicle] = useState(null)
  const [showEditor, setShowEditor] = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const [showConfirm, setShowConfirm] = useState(false)

  const [toast, setToast] = useState(null)

  const canEdit = hasPermission('fare.update')

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })

    window.setTimeout(() => {
      setToast(null)
    }, 3000)
  }, [])

  const fetchFare = useCallback(async () => {
    try {
      setLoading(true)

      const response = await api.get('/admin/fare')
      const data = response.data?.data

      const apiVehicles =
        Array.isArray(data?.vehicleFares)
          ? data.vehicleFares.map(normalizeVehicle)
          : []

      /*
       * Keep the customer-facing five categories visible even when
       * the API currently has fewer records.
       */
      const mergedVehicles = VEHICLE_CONFIG.map((config) => {
        const existing = apiVehicles.find(
          (vehicle) => vehicle.vehicleType === config.type
        )

        return (
          existing ||
          normalizeVehicle(
            DEFAULT_VEHICLES.find(
              (vehicle) => vehicle.vehicleType === config.type
            ) || {
              vehicleType: config.type,
            }
          )
        )
      })

      const settings = data?.regionSettings || {}

      setVehicles(mergedVehicles)
      setOriginalVehicles(
        JSON.parse(JSON.stringify(mergedVehicles))
      )

      setRegionSettings(settings)
      setOriginalRegionSettings(
        JSON.parse(JSON.stringify(settings))
      )
    } catch (error) {
      console.error('Fare configuration load failed:', error)
      showToast(
        'Failed to load fare configuration',
        'error'
      )
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    fetchFare()
  }, [fetchFare])

  const hasUnsavedChanges = useMemo(() => {
    return (
      JSON.stringify(vehicles) !==
        JSON.stringify(originalVehicles) ||
      JSON.stringify(regionSettings) !==
        JSON.stringify(originalRegionSettings)
    )
  }, [
    vehicles,
    originalVehicles,
    regionSettings,
    originalRegionSettings,
  ])

  const activeVehicles = useMemo(
    () => vehicles.filter((vehicle) => vehicle.isActive),
    [vehicles]
  )

  const baseRateFloor = useMemo(() => {
    const activeFares = vehicles.filter((vehicle) => vehicle.isActive)
    if (!activeFares.length) return 0

    return Math.min(
      ...activeFares.map((f) =>
        Number(f.minFare ?? f.minimumRideFare ?? f.baseFare ?? 0)
      )
    )
  }, [vehicles])

  const nightEnabled =
    regionSettings?.nightChargeEnabled !== false

  const updateVehicle = (vehicleType, field, value) => {
    setVehicles((current) =>
      current.map((vehicle) =>
        vehicle.vehicleType === vehicleType
          ? {
              ...vehicle,
              [field]: value,
            }
          : vehicle
      )
    )
  }

  const openVehicleEditor = (vehicle) => {
    setSelectedVehicle({
      ...vehicle,
    })

    setShowEditor(true)
  }

  const updateSelectedVehicle = (field, value) => {
    setSelectedVehicle((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const saveVehicleEditor = () => {
    if (!selectedVehicle) return

    const errors = []

    const numericFields = [
      ['Base Fare', selectedVehicle.baseFare, 0, 2000],
      [
        'Base Distance',
        selectedVehicle.baseDistanceIncluded,
        0,
        50,
      ],
      ['Per KM Rate', selectedVehicle.perKm, 0, 200],
      [
        'Per Minute Fare',
        selectedVehicle.perMinuteFare,
        0,
        100,
      ],
      [
        'Minimum Ride Fare',
        selectedVehicle.minimumRideFare,
        0,
        3000,
      ],
      [
        'Waiting Charge',
        selectedVehicle.waitingCharge,
        0,
        100,
      ],
      [
        'Free Waiting Minutes',
        selectedVehicle.freeWaitingMinutes,
        0,
        60,
      ],
      [
        'Cancellation Fee',
        selectedVehicle.cancellationFee,
        0,
        1000,
      ],
    ]

    numericFields.forEach(([label, value, minLimit, maxLimit]) => {
      if (value === '' || value === null || value === undefined || Number.isNaN(Number(value))) {
        errors.push(`${label} cannot be empty`)
      } else if (Number(value) < minLimit) {
        errors.push(`${label} cannot be negative or less than ${minLimit}`)
      } else if (maxLimit !== undefined && Number(value) > maxLimit) {
        errors.push(`${label} cannot exceed ${maxLimit}`)
      }
    })

    if (
      Number(selectedVehicle.baseFare) >
      Number(selectedVehicle.minimumRideFare)
    ) {
      errors.push(
        'Minimum ride fare should be at least the base fare'
      )
    }

    if (errors.length) {
      showToast(errors[0], 'error')
      return
    }

    const minFareVal = Number(
      selectedVehicle.minimumRideFare || selectedVehicle.baseFare || 0
    )

    setVehicles((current) =>
      current.map((vehicle) =>
        vehicle.vehicleType === selectedVehicle.vehicleType
          ? {
              ...selectedVehicle,
              baseFare: Number(selectedVehicle.baseFare),
              baseDistanceIncluded: Number(
                selectedVehicle.baseDistanceIncluded
              ),
              perKm: Number(selectedVehicle.perKm),
              perMinuteFare: Number(
                selectedVehicle.perMinuteFare
              ),
              minimumRideFare: minFareVal,
              minFare: minFareVal,
              waitingCharge: Number(
                selectedVehicle.waitingCharge
              ),
              freeWaitingMinutes: Number(
                selectedVehicle.freeWaitingMinutes
              ),
              cancellationFee: Number(
                selectedVehicle.cancellationFee
              ),
            }
          : vehicle
      )
    )

    setShowEditor(false)
    showToast(
      `${selectedVehicle.vehicleType} tariff updated locally`
    )
  }

  const toggleVehicle = (vehicleType) => {
    setVehicles((current) =>
      current.map((vehicle) =>
        vehicle.vehicleType === vehicleType
          ? {
              ...vehicle,
              isActive: !vehicle.isActive,
            }
          : vehicle
      )
    )
  }

  const handleReset = () => {
    setVehicles(
      JSON.parse(JSON.stringify(originalVehicles))
    )

    setRegionSettings(
      JSON.parse(JSON.stringify(originalRegionSettings))
    )

    showToast('Changes reset to last saved state')
  }

  const validateBeforeSave = () => {
    for (const vehicle of vehicles) {
      if (Number(vehicle.baseFare) < 0) {
        return `${vehicle.vehicleType}: Base fare cannot be negative`
      }

      if (Number(vehicle.baseDistanceIncluded) < 0) {
        return `${vehicle.vehicleType}: Base distance cannot be negative`
      }

      if (Number(vehicle.perKm) < 0) {
        return `${vehicle.vehicleType}: Per-KM rate cannot be negative`
      }

      if (Number(vehicle.perMinuteFare) < 0) {
        return `${vehicle.vehicleType}: Per-minute fare cannot be negative`
      }

      if (Number(vehicle.minimumRideFare) < 0) {
        return `${vehicle.vehicleType}: Minimum ride fare cannot be negative`
      }

      if (
        Number(vehicle.minimumRideFare) <
        Number(vehicle.baseFare)
      ) {
        return `${vehicle.vehicleType}: Minimum ride fare must be at least the base fare`
      }

      if (Number(vehicle.waitingCharge) < 0) {
        return `${vehicle.vehicleType}: Waiting charge cannot be negative`
      }

      if (Number(vehicle.cancellationFee) < 0) {
        return `${vehicle.vehicleType}: Cancellation fee cannot be negative`
      }
    }

    return null
  }

  const handleSave = async () => {
    const validationError = validateBeforeSave()

    if (validationError) {
      showToast(validationError, 'error')
      return
    }

    try {
      setSaving(true)

      /*
       * Customer tariff mutation contract.
       *
       * Existing fields such as baseFare/perKm/isActive remain
       * compatible with the current Torkk fare API.
       *
       * The additional customer-facing tariff fields should be
       * supported by the backend before enabling them in production.
       */
      const payload = {
        vehicleFares: vehicles.map((vehicle) => ({
          vehicleType: vehicle.vehicleType,

          baseFare: Number(vehicle.baseFare),
          baseDistanceIncluded: Number(
            vehicle.baseDistanceIncluded
          ),
          perKm: Number(vehicle.perKm),
          perMinuteFare: Number(
            vehicle.perMinuteFare
          ),
          minimumRideFare: Number(
            vehicle.minimumRideFare
          ),
          waitingCharge: Number(
            vehicle.waitingCharge
          ),
          freeWaitingMinutes: Number(
            vehicle.freeWaitingMinutes
          ),
          cancellationFee: Number(
            vehicle.cancellationFee
          ),

          isActive: Boolean(vehicle.isActive),

          /*
           * Preserve the existing Torkk special-rule contract.
           */
          specialRuleEnabled: Boolean(
            vehicle.specialRuleEnabled
          ),
          specialDistance:
            vehicle.specialRuleEnabled &&
            vehicle.specialDistance != null
              ? Number(vehicle.specialDistance)
              : null,
          specialBaseFare:
            vehicle.specialRuleEnabled &&
            vehicle.specialBaseFare != null
              ? Number(vehicle.specialBaseFare)
              : null,
          specialPerKm:
            vehicle.specialRuleEnabled &&
            vehicle.specialPerKm != null
              ? Number(vehicle.specialPerKm)
              : null,
        })),

        regionSettings: {
          ...regionSettings,

          waitingCharge:
            regionSettings.waitingCharge != null
              ? Number(regionSettings.waitingCharge)
              : undefined,

          freeWaitingMinutes:
            regionSettings.freeWaitingMinutes != null
              ? Number(regionSettings.freeWaitingMinutes)
              : undefined,

          nightPercentage:
            regionSettings.nightPercentage != null
              ? Number(regionSettings.nightPercentage)
              : undefined,

          platformFeeMin:
            regionSettings.platformFeeMin != null
              ? Number(regionSettings.platformFeeMin)
              : undefined,

          platformFeeMax:
            regionSettings.platformFeeMax != null
              ? Number(regionSettings.platformFeeMax)
              : undefined,
        },
      }

      await api.put('/admin/fare', payload)

      await fetchFare()

      setShowConfirm(false)

      showToast(
        'Customer fare configuration saved successfully'
      )
    } catch (error) {
      console.error('Fare save failed:', error)

      showToast(
        error.response?.data?.message ||
          'Failed to save fare configuration',
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  const previewVehicle =
    selectedVehicle ||
    vehicles.find(
      (vehicle) => vehicle.isActive
    ) ||
    vehicles[0]

  if (loading) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto">
        <Skeleton />
      </div>
    )
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8 xl:px-10 max-w-[1800px] mx-auto space-y-6 pb-40 sm:pb-44 lg:pb-48 pt-4">
      {toast && (
        <div
          className={`fixed top-6 right-6 z-[100] px-5 py-3 rounded-xl shadow-xl text-sm font-semibold ${
            toast.type === 'error'
              ? 'bg-error text-white'
              : 'bg-emerald-600 text-white'
          }`}
        >
          <div className="flex items-center gap-2">
            <Icon
              name={
                toast.type === 'error'
                  ? 'error'
                  : 'check_circle'
              }
              size={18}
            />
            {toast.message}
          </div>
        </div>
      )}

      {/* Sticky Header Action Bar */}
      <div className="sticky top-0 z-20 -mt-4 -mx-6 px-6 sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10 xl:-mx-12 xl:px-12 pt-3 pb-3 bg-background/95 backdrop-blur-md border-b border-outline-variant/40 shadow-xs transition-all">
        <PageHeader
          eyebrow="Customer Pricing"
          title="Customer Fare Management"
          subtitle="Configure base tariffs, distance/time pricing, and ride estimates shown in the customer app."
          icon="payments"
          badge={
            <span
              className={`app-badge ${
                hasUnsavedChanges
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-300 dark:border-amber-700'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700'
              }`}
            >
              {hasUnsavedChanges
                ? 'Unsaved Changes'
                : 'Pricing Live'}
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {hasUnsavedChanges && canEdit && (
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saving}
                  className="app-btn-secondary flex items-center gap-2"
                >
                  <Icon name="undo" size={18} />
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setShowPreview((current) => !current)
                }
                className="app-btn-secondary flex items-center gap-2"
              >
                <Icon
                  name={
                    showPreview
                      ? 'visibility_off'
                      : 'visibility'
                  }
                  size={18}
                />
                {showPreview
                  ? 'Hide Preview'
                  : 'App Preview'}
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowConfirm(true)}
                  disabled={
                    saving || !hasUnsavedChanges
                  }
                  className="app-btn-primary flex items-center gap-2 disabled:opacity-50"
                >
                  <Icon name="save" size={18} />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </div>
          }
        />
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard
          icon="directions_car"
          label="Active Vehicle Classes"
          value={activeVehicles.length}
          description={`of ${vehicles.length} configured classes`}
          tone="primary"
        />

        <SummaryCard
          icon="payments"
          label="Base Rate Floor"
          value={formatCurrency(baseRateFloor)}
          description="Lowest minimum ride fare"
          tone="neutral"
        />

        <SummaryCard
          icon="trending_up"
          label="Peak Surge Status"
          value={nightEnabled ? 'Active' : 'Normal'}
          description={
            nightEnabled
              ? `${regionSettings?.nightPercentage ?? 10}% night pricing`
              : 'No active surcharge'
          }
          tone={
            nightEnabled
              ? 'warning'
              : 'success'
          }
        />

        <SummaryCard
          icon="location_on"
          label="City / Zone"
          value="Delhi NCR"
          description={
            regionSettings?.region ||
            'Default pricing zone'
          }
          tone="neutral"
        />
      </div>

      {/* Customer Pricing Workspace */}
      <div
        className={`grid gap-6 ${
          showPreview
            ? 'xl:grid-cols-[minmax(0,1fr)_340px]'
            : 'grid-cols-1'
        }`}
      >
        <section className="app-card overflow-hidden">
          <div className="p-5 border-b border-outline-variant/60 bg-surface-container-low/30">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-on-surface text-body-lg">
                    Vehicle Tariffs
                  </h2>

                  <span className="app-badge bg-primary/10 text-primary">
                    Customer App
                  </span>
                </div>

                <p className="text-xs text-secondary mt-1">
                  These values determine the fare shown to
                  riders during vehicle selection and booking.
                </p>
              </div>

              {hasUnsavedChanges && (
                <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  Changes pending
                </div>
              )}
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden xl:block overflow-x-auto">
            <table className="w-full min-w-[1050px]">
              <thead>
                <tr className="bg-surface-container-low dark:bg-gray-700/40">
                  <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Vehicle
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Base Fare
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Included
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Per KM
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Per Min
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Minimum
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Waiting
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Cancel
                  </th>
                  <th className="text-left px-4 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    App
                  </th>
                  <th className="text-right px-5 py-4 text-[11px] uppercase tracking-wider font-bold text-secondary">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-outline-variant">
                {vehicles.map((vehicle) => {
                  const meta = getVehicleMeta(
                    vehicle.vehicleType
                  )

                  return (
                    <tr
                      key={vehicle.vehicleType}
                      className="hover:bg-surface-container-low/60 dark:hover:bg-gray-700/20 transition-colors"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <VehicleIcon
                            vehicleType={
                              vehicle.vehicleType
                            }
                          />

                          <div>
                            <p className="font-bold">
                              {vehicle.vehicleType}
                            </p>
                            <p className="text-[11px] text-secondary">
                              {meta.description}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono font-bold">
                          {formatCurrency(
                            vehicle.baseFare
                          )}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono font-bold">
                          {vehicle.baseDistanceIncluded}
                          <span className="text-secondary text-xs ml-1">
                            km
                          </span>
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono font-bold">
                          {formatCurrency(
                            vehicle.perKm
                          )}
                        </span>
                        <span className="text-[10px] text-secondary">
                          /km
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono font-bold">
                          {formatCurrency(
                            vehicle.perMinuteFare
                          )}
                        </span>
                        <span className="text-[10px] text-secondary">
                          /min
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono font-bold">
                          {formatCurrency(
                            vehicle.minimumRideFare
                          )}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div>
                          <span className="font-mono font-bold">
                            {formatCurrency(
                              vehicle.waitingCharge
                            )}
                          </span>
                          <p className="text-[10px] text-secondary">
                            after{' '}
                            {vehicle.freeWaitingMinutes}
                            min
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono font-bold">
                          {formatCurrency(
                            vehicle.cancellationFee
                          )}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <StatusBadge
                          active={vehicle.isActive}
                        />
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex justify-end gap-1">
                          {canEdit && (
                            <button
                              onClick={() =>
                                toggleVehicle(
                                  vehicle.vehicleType
                                )
                              }
                              className="p-2 rounded-lg text-secondary hover:text-primary hover:bg-primary/10 transition-colors"
                              title={
                                vehicle.isActive
                                  ? 'Hide from customer app'
                                  : 'Show in customer app'
                              }
                            >
                              <Icon
                                name={
                                  vehicle.isActive
                                    ? 'visibility_off'
                                    : 'visibility'
                                }
                                size={18}
                              />
                            </button>
                          )}

                          <button
                            onClick={() =>
                              openVehicleEditor(vehicle)
                            }
                            className="p-2 rounded-lg text-primary hover:bg-primary/10 transition-colors"
                            title="Edit tariff"
                          >
                            <Icon
                              name="edit"
                              size={17}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Cards */}
          <div className="xl:hidden divide-y divide-outline-variant">
            {vehicles.map((vehicle) => (
              <div
                key={vehicle.vehicleType}
                className="p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <VehicleIcon
                      vehicleType={
                        vehicle.vehicleType
                      }
                    />

                    <div>
                      <p className="font-bold">
                        {vehicle.vehicleType}
                      </p>
                      <p className="text-xs text-secondary">
                        {getVehicleMeta(
                          vehicle.vehicleType
                        ).description}
                      </p>
                    </div>
                  </div>

                  <StatusBadge
                    active={vehicle.isActive}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Base
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(
                        vehicle.baseFare
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Included
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {vehicle.baseDistanceIncluded} km
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Per KM
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(
                        vehicle.perKm
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Per Min
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(
                        vehicle.perMinuteFare
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Minimum
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(
                        vehicle.minimumRideFare
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Waiting
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(
                        vehicle.waitingCharge
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Grace
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {vehicle.freeWaitingMinutes} min
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface-container-low p-3">
                    <p className="text-[10px] uppercase font-bold text-secondary">
                      Cancel
                    </p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(
                        vehicle.cancellationFee
                      )}
                    </p>
                  </div>
                </div>

                {canEdit && (
                  <div className="flex gap-2">
                    <button
                      onClick={() =>
                        toggleVehicle(
                          vehicle.vehicleType
                        )
                      }
                      className="app-btn-secondary flex-1"
                    >
                      <Icon
                        name={
                          vehicle.isActive
                            ? 'visibility_off'
                            : 'visibility'
                        }
                        size={17}
                      />
                      {vehicle.isActive
                        ? 'Hide'
                        : 'Show'}{' '}
                      in App
                    </button>

                    <button
                      onClick={() =>
                        openVehicleEditor(vehicle)
                      }
                      className="app-btn-primary flex-1"
                    >
                      <Icon
                        name="edit"
                        size={17}
                      />
                      Edit Tariff
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <FareCustomerPreview
          showPreview={showPreview}
          previewVehicle={previewVehicle}
          vehicles={vehicles}
          setSelectedVehicle={setSelectedVehicle}
        />
      </div>

      <FarePricingRules
        canEdit={canEdit}
        regionSettings={regionSettings}
        setRegionSettings={setRegionSettings}
        nightEnabled={nightEnabled}
        formatCurrency={formatCurrency}
      />
      {/* Edit Vehicle Modal */}
      <FareVehicleEditorModal selectedVehicle={selectedVehicle} setShowEditor={setShowEditor} updateSelectedVehicle={updateSelectedVehicle} saveVehicleEditor={saveVehicleEditor} formatCurrency={formatCurrency} />

      {/* Save Confirmation */}
      <FareManagementConfirmModal open={showConfirm} saving={saving} activeVehicles={activeVehicles} nightEnabled={nightEnabled} setShowConfirm={setShowConfirm} handleSave={handleSave} />

      {/* Sticky Bottom Action Drawer / Bar */}
      <div className="fixed bottom-4 left-6 right-6 lg:left-[304px] lg:right-10 xl:right-12 z-30 max-w-[1500px] mx-auto pointer-events-none">
        <div className="pointer-events-auto p-3.5 sm:p-4 rounded-2xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-xl border border-outline-variant/80 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-2.5 h-2.5 rounded-full ${
                hasUnsavedChanges ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <div>
              <p className="text-xs font-semibold text-on-surface">
                {hasUnsavedChanges
                  ? 'Unsaved tariff modifications'
                  : 'Customer tariff synchronized'}
              </p>
              <p className="text-[11px] text-secondary">
                {hasUnsavedChanges
                  ? 'Click "Save Changes" to publish updated rates to all rider applications'
                  : `${activeVehicles.length} active vehicle categories · Base rate floor ${formatCurrency(baseRateFloor)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {hasUnsavedChanges && canEdit && (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className="app-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <Icon name="undo" size={16} />
                <span>Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPreview((current) => !current)}
              className="app-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon
                name={showPreview ? 'visibility_off' : 'visibility'}
                size={16}
              />
              <span>{showPreview ? 'Hide Preview' : 'App Preview'}</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => setShowConfirm(true)}
                disabled={saving || !hasUnsavedChanges}
                className="app-btn-primary flex items-center gap-2 px-5 py-2 text-xs font-semibold shadow-soft disabled:opacity-50"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="save" size={16} />
                )}
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
