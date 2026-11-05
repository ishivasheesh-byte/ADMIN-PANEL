import Icon from '../components/Icon'

export const VEHICLE_CONFIG = [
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

export const DEFAULT_VEHICLES = [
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

export function normalizeVehicle(vehicle) {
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

export function getVehicleMeta(type) {
  return (
    VEHICLE_CONFIG.find((vehicle) => vehicle.type === type) ||
    VEHICLE_CONFIG[3]
  )
}

export function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`
}

export function SummaryCard({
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

export function VehicleIcon({ vehicleType, size = 22 }) {
  const meta = getVehicleMeta(vehicleType)

  return (
    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
      <Icon name={meta.icon} size={size} />
    </div>
  )
}

export function StatusBadge({ active }) {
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

export function Field({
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

export function Skeleton() {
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
