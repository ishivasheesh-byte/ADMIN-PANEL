import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'

const VEHICLE_CONFIG = [
  {
    type: 'Bike',
    icon: 'two_wheeler',
    emoji: '🛵',
    description: 'Affordable two-wheeler rides',
  },
  {
    type: 'Auto',
    icon: 'local_taxi',
    emoji: '🛺',
    description: 'Everyday auto rides',
  },
  {
    type: 'Cab EV',
    icon: 'electric_car',
    emoji: '⚡',
    description: 'Electric cab rides',
  },
  {
    type: 'Cab',
    icon: 'directions_car',
    emoji: '🚕',
    description: 'Standard cab rides',
  },
  {
    type: 'Cab XL',
    icon: 'airport_shuttle',
    emoji: '🚐',
    description: 'Spacious rides for groups',
  },
]

const DEFAULT_VEHICLES = [
  {
    vehicleType: 'Bike',
    baseFare: 30,
    baseDistanceIncluded: 1.5,
    perKm: 12,
    perMinuteFare: 1,
    minimumRideFare: 30,
    minFare: 30,
    waitingCharge: 1,
    freeWaitingMinutes: 4,
    cancellationFee: 20,
    isActive: true,
    specialRuleEnabled: false,
    specialDistance: null,
    specialBaseFare: null,
    specialPerKm: null,
  },
  {
    vehicleType: 'Auto',
    baseFare: 40,
    baseDistanceIncluded: 1.5,
    perKm: 14,
    perMinuteFare: 1,
    minimumRideFare: 40,
    minFare: 40,
    waitingCharge: 1,
    freeWaitingMinutes: 4,
    cancellationFee: 25,
    isActive: true,
    specialRuleEnabled: false,
    specialDistance: null,
    specialBaseFare: null,
    specialPerKm: null,
  },
  {
    vehicleType: 'Cab EV',
    baseFare: 50,
    baseDistanceIncluded: 2,
    perKm: 16,
    perMinuteFare: 1.5,
    minimumRideFare: 50,
    minFare: 50,
    waitingCharge: 2,
    freeWaitingMinutes: 5,
    cancellationFee: 30,
    isActive: true,
    specialRuleEnabled: false,
    specialDistance: null,
    specialBaseFare: null,
    specialPerKm: null,
  },
  {
    vehicleType: 'Cab',
    baseFare: 50,
    baseDistanceIncluded: 2,
    perKm: 16,
    perMinuteFare: 1.5,
    minimumRideFare: 50,
    minFare: 50,
    waitingCharge: 2,
    freeWaitingMinutes: 5,
    cancellationFee: 30,
    isActive: true,
    specialRuleEnabled: false,
    specialDistance: null,
    specialBaseFare: null,
    specialPerKm: null,
  },
  {
    vehicleType: 'Cab XL',
    baseFare: 70,
    baseDistanceIncluded: 2,
    perKm: 22,
    perMinuteFare: 2,
    minimumRideFare: 70,
    minFare: 70,
    waitingCharge: 2,
    freeWaitingMinutes: 5,
    cancellationFee: 40,
    isActive: true,
    specialRuleEnabled: false,
    specialDistance: null,
    specialBaseFare: null,
    specialPerKm: null,
  },
]

function normalizeVehicle(vehicle) {
  const minFare = Number(
    vehicle.minFare ??
    vehicle.minimumRideFare ??
    vehicle.baseFare ??
    0
  )

  return {
    vehicleType: vehicle.vehicleType,
    baseFare: Number(vehicle.baseFare ?? 0),
    baseDistanceIncluded: Number(
      vehicle.baseDistanceIncluded ??
      vehicle.specialDistance ??
      1.5
    ),
    perKm: Number(vehicle.perKm ?? 0),
    perMinuteFare: Number(vehicle.perMinuteFare ?? 0),
    minimumRideFare: minFare,
    minFare,
    waitingCharge: Number(vehicle.waitingCharge ?? 1),
    freeWaitingMinutes: Number(
      vehicle.freeWaitingMinutes ?? 4
    ),
    cancellationFee: Number(vehicle.cancellationFee ?? 0),
    isActive: vehicle.isActive !== false,
    specialRuleEnabled: Boolean(vehicle.specialRuleEnabled),
    specialDistance:
      vehicle.specialDistance != null
        ? Number(vehicle.specialDistance)
        : null,
    specialBaseFare:
      vehicle.specialBaseFare != null
        ? Number(vehicle.specialBaseFare)
        : null,
    specialPerKm:
      vehicle.specialPerKm != null
        ? Number(vehicle.specialPerKm)
        : null,
  }
}

function getVehicleMeta(type) {
  return (
    VEHICLE_CONFIG.find((vehicle) => vehicle.type === type) ||
    VEHICLE_CONFIG[3]
  )
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`
}

function SummaryCard({
  icon,
  label,
  value,
  description,
  tone = 'primary',
}) {
  const toneClasses = {
    primary:
      'bg-primary/10 text-primary',
    success:
      'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400',
    warning:
      'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400',
    neutral:
      'bg-surface-container-low text-secondary',
  }

  return (
    <div className="app-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-bold text-secondary">
            {label}
          </p>

          <p className="mt-2 text-2xl font-bold text-on-surface tabular-nums">
            {value}
          </p>

          {description && (
            <p className="mt-1 text-xs text-secondary">
              {description}
            </p>
          )}
        </div>

        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            toneClasses[tone]
          }`}
        >
          <Icon name={icon} size={21} />
        </div>
      </div>
    </div>
  )
}

function VehicleIcon({ vehicleType, size = 22 }) {
  const meta = getVehicleMeta(vehicleType)

  return (
    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
      <Icon name={meta.icon} size={size} />
    </div>
  )
}

function StatusBadge({ active }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
        active
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
          : 'bg-gray-100 text-gray-500 dark:bg-gray-700'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          active ? 'bg-emerald-500' : 'bg-gray-400'
        }`}
      />
      {active ? 'Visible in App' : 'Hidden'}
    </span>
  )
}

function Field({
  label,
  prefix,
  suffix,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  placeholder,
  helperText,
}) {
  const hasPrefix = Boolean(prefix || suffix === '₹')
  const prefixText = prefix || (suffix === '₹' ? '₹' : null)
  const suffixText = suffix === '₹' ? null : suffix

  const handleChange = (event) => {
    const valStr = event.target.value
    if (valStr === '') {
      onChange('')
      return
    }
    const num = Number(valStr)
    if (Number.isNaN(num)) return
    if (max !== undefined && num > max) {
      onChange(max)
      return
    }
    if (min !== undefined && num < min) {
      onChange(min)
      return
    }
    onChange(num)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-[11px] uppercase tracking-wider font-bold text-secondary">
          {label}
        </label>
        {max !== undefined && (
          <span className="text-[10px] text-secondary font-medium">
            Limit: {prefixText || ''}{max}{suffixText ? ` ${suffixText}` : ''}
          </span>
        )}
      </div>

      <div className="relative">
        {hasPrefix && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary font-bold select-none text-sm pointer-events-none">
            {prefixText}
          </span>
        )}

        <input
          type="number"
          min={min}
          max={max}
          step={step}
          placeholder={placeholder}
          value={value ?? ''}
          onChange={handleChange}
          className={`w-full px-3 py-2.5 rounded-xl border border-outline-variant bg-surface font-mono font-bold outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 dark:bg-gray-700 ${
            hasPrefix ? 'pl-8' : ''
          } ${suffixText ? (suffixText.length > 3 ? 'pr-16' : 'pr-12') : ''}`}
        />

        {suffixText && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-secondary font-bold select-none pointer-events-none">
            {suffixText}
          </span>
        )}
      </div>

      {helperText && (
        <p className="mt-1 text-[11px] text-secondary">
          {helperText}
        </p>
      )}
    </div>
  )
}

function Skeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-72" />
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-96 max-w-full" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-28 bg-gray-200 dark:bg-gray-700 rounded-2xl"
          />
        ))}
      </div>

      <div className="h-96 bg-gray-200 dark:bg-gray-700 rounded-2xl" />
    </div>
  )
}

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
      <div className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1600px] mx-auto">
        <Skeleton />
      </div>
    )
  }

  return (
    <div className="px-6 sm:px-8 lg:px-10 xl:px-12 max-w-[1600px] mx-auto space-y-6 pb-40 sm:pb-44 lg:pb-48 pt-4">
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

        {/* Rider App Preview */}
        {showPreview && (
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
        )}
      </div>

      {/* Pricing Rules */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="app-card p-5">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                Global Rules
              </p>
              <h3 className="font-bold text-lg mt-1">
                Waiting & Peak Pricing
              </h3>
            </div>

            <Icon
              name="schedule"
              size={21}
              className="text-secondary"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 py-3 border-b border-outline-variant">
              <div>
                <p className="font-bold text-sm">
                  Default Waiting Charge
                </p>
                <p className="text-xs text-secondary">
                  Applied after the grace period
                </p>
              </div>

              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={
                    regionSettings?.waitingCharge ??
                    1
                  }
                  onChange={(event) =>
                    setRegionSettings({
                      ...regionSettings,
                      waitingCharge:
                        Number(
                          event.target.value
                        ),
                    })
                  }
                  className="w-24 px-3 py-2 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold">
                  {formatCurrency(
                    regionSettings?.waitingCharge ??
                      1
                  )}
                  /min
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 py-3 border-b border-outline-variant">
              <div>
                <p className="font-bold text-sm">
                  Free Waiting Period
                </p>
                <p className="text-xs text-secondary">
                  Customer grace period
                </p>
              </div>

              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={
                    regionSettings?.freeWaitingMinutes ??
                    4
                  }
                  onChange={(event) =>
                    setRegionSettings({
                      ...regionSettings,
                      freeWaitingMinutes:
                        Number(
                          event.target.value
                        ),
                    })
                  }
                  className="w-24 px-3 py-2 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold">
                  {regionSettings?.freeWaitingMinutes ??
                    4}{' '}
                  min
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-bold text-sm">
                  Night / Peak Pricing
                </p>
                <p className="text-xs text-secondary">
                  Global surcharge for eligible rides
                </p>
              </div>

              <span
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold ${
                  nightEnabled
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400'
                    : 'bg-gray-100 text-gray-500 dark:bg-gray-700'
                }`}
              >
                {nightEnabled
                  ? `${
                      regionSettings?.nightPercentage ??
                      10
                    }% Active`
                  : 'Normal'}
              </span>
            </div>
          </div>
        </div>

        <div className="app-card p-5">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                Customer Experience
              </p>
              <h3 className="font-bold text-lg mt-1">
                Pricing Behaviour
              </h3>
            </div>

            <Icon
              name="tune"
              size={21}
              className="text-secondary"
            />
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-surface-container-low p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon
                    name="payments"
                    size={17}
                  />
                </div>

                <div>
                  <p className="font-bold text-sm">
                    Minimum fare protection
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Customers will never be charged below
                    the configured minimum ride fare for a
                    vehicle category.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon
                    name="route"
                    size={17}
                  />
                </div>

                <div>
                  <p className="font-bold text-sm">
                    Distance-based pricing
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Base distance is included first, followed
                    by the configured per-kilometre tariff.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon
                    name="timer"
                    size={17}
                  />
                </div>

                <div>
                  <p className="font-bold text-sm">
                    Time-based pricing
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Ride duration can contribute to the final
                    fare using the configured per-minute rate.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Edit Vehicle Modal */}
      {showEditor && selectedVehicle && (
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
      )}

      {/* Save Confirmation */}
      {showConfirm && (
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
      )}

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
