import { useState } from 'react'
import Icon from '../components/Icon'

const CATEGORY_META = {
  general: {
    label: 'General Settings',
    icon: 'business',
    desc: 'Platform identity, contact endpoints, and default operating region',
    badge: 'Core Identity',
  },
  rides: {
    label: 'Rides & Pricing Rules',
    icon: 'local_taxi',
    desc: 'Commission tariffs, minimum fare constraints, and driver dispatch automation',
    badge: 'Operations',
  },
  wallet: {
    label: 'Wallet & Payout Controls',
    icon: 'account_balance_wallet',
    desc: 'Driver withdrawal thresholds, wallet top-up caps, and payout disbursement cycles',
    badge: 'Finance',
  },
  system: {
    label: 'System & Maintenance',
    icon: 'tune',
    desc: 'Operational kill switches, maintenance messages, and onboarding approval policies',
    badge: 'Governance',
  },
}

const TABS = [
  { key: 'general', label: 'General', icon: 'settings' },
  { key: 'operations', label: 'Operations & Map', icon: 'map' },
  { key: 'rides', label: 'Rides & Pricing', icon: 'local_taxi' },
  { key: 'wallet', label: 'Wallet & Payouts', icon: 'account_balance_wallet' },
  { key: 'system', label: 'System & Safety', icon: 'security' },
  { key: 'subscriptions', label: 'Subscriptions', icon: 'card_membership' },
  { key: 'display', label: 'Display & Time', icon: 'schedule' },
  { key: 'profile', label: 'Profile', icon: 'person' },
  { key: 'password', label: 'Change Password', icon: 'lock' },
]

// ─── Reusable Toggle Component with Status Indicator ─────────────────────────
function Toggle({ checked, onChange, disabled, label, description }) {
  return (
    <div className="flex items-center justify-between gap-4">
      {(label || description) && (
        <div className="min-w-0 flex-1">
          {label && <p className="text-[13.5px] font-semibold text-on-surface">{label}</p>}
          {description && <p className="text-xs text-secondary mt-0.5 leading-relaxed">{description}</p>}
        </div>
      )}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && onChange(!checked)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 ${
            checked ? 'bg-primary' : 'bg-surface-container-highest dark:bg-gray-700'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          role="switch"
          aria-checked={checked}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
              checked ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
        <span className={`text-[11px] font-semibold uppercase tracking-wider min-w-[50px] ${
          checked ? 'text-emerald-600 dark:text-emerald-400' : 'text-secondary'
        }`}>
          {checked ? 'Active' : 'Disabled'}
        </span>
      </div>
    </div>
  )
}

// ─── Operational Location & Live Rides Map Center Component ─────────────────
const PRESET_OPERATIONAL_CITIES = [
  { city: 'Delhi NCR', label: 'Delhi NCR', state: 'Delhi', address: 'Connaught Place, Central Delhi, New Delhi', lat: 28.6139, lng: 77.2090 },
  { city: 'Bengaluru', label: 'Bengaluru', state: 'Karnataka', address: 'MG Road / Indiranagar, Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Mumbai', label: 'Mumbai', state: 'Maharashtra', address: 'Bandra Kurla Complex (BKC), Mumbai, Maharashtra', lat: 19.0760, lng: 72.8777 },
  { city: 'Hyderabad', label: 'Hyderabad', state: 'Telangana', address: 'Hitec City, Madhapur, Hyderabad, Telangana', lat: 17.3850, lng: 78.4867 },
  { city: 'Pune', label: 'Pune', state: 'Maharashtra', address: 'Koregaon Park / Shivajinagar, Pune, Maharashtra', lat: 18.5204, lng: 73.8567 },
  { city: 'Chennai', label: 'Chennai', state: 'Tamil Nadu', address: 'T. Nagar / Anna Salai, Chennai, Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Kolkata', label: 'Kolkata', state: 'West Bengal', address: 'Park Street, Kolkata, West Bengal', lat: 22.5726, lng: 88.3639 },
  { city: 'Jaipur', label: 'Jaipur', state: 'Rajasthan', address: 'C-Scheme, Ashok Nagar, Jaipur, Rajasthan', lat: 26.9124, lng: 75.7873 },
  { city: 'Ahmedabad', label: 'Ahmedabad', state: 'Gujarat', address: 'SG Highway, Bodakdev, Ahmedabad, Gujarat', lat: 23.0225, lng: 72.5714 },
  { city: 'Kochi', label: 'Kochi', state: 'Kerala', address: 'MG Road, Ernakulam, Kochi, Kerala', lat: 9.9312, lng: 76.2673 },
]

// Keep manually typed, supported city names in sync with their map centers.
// A city change previously left the old latitude/longitude in place, which
// could label the map "Delhi" while it still displayed Bengaluru.
const OPERATIONAL_CITY_COORDINATES = {
  'bengaluru': { lat: 12.9716, lng: 77.5946 },
  'bangalore': { lat: 12.9716, lng: 77.5946 },
  'delhi': { lat: 28.6139, lng: 77.2090 },
  'delhi ncr': { lat: 28.6139, lng: 77.2090 },
  'new delhi': { lat: 28.6139, lng: 77.2090 },
  'mumbai': { lat: 19.0760, lng: 72.8777 },
  'hyderabad': { lat: 17.3850, lng: 78.4867 },
  'pune': { lat: 18.5204, lng: 73.8567 },
  'chennai': { lat: 13.0827, lng: 80.2707 },
  'kolkata': { lat: 22.5726, lng: 88.3639 },
  'jaipur': { lat: 26.9124, lng: 75.7873 },
  'ahmedabad': { lat: 23.0225, lng: 72.5714 },
  'kochi': { lat: 9.9312, lng: 76.2673 },
}

function OperationalLocationCard({ items, onChange }) {
  const citySetting = items.find((s) => s.key === 'platform_city') || { key: 'platform_city', value: '' }
  const addressSetting = items.find((s) => s.key === 'platform_address') || { key: 'platform_address', value: '' }
  const latSetting = items.find((s) => s.key === 'platform_latitude') || { key: 'platform_latitude', value: '' }
  const lngSetting = items.find((s) => s.key === 'platform_longitude') || { key: 'platform_longitude', value: '' }

  const [detectingGps, setDetectingGps] = useState(false)
  const [gpsMessage, setGpsMessage] = useState(null)

  const handleApplyPreset = (preset) => {
    onChange('platform_city', preset.city)
    onChange('platform_address', preset.address)
    onChange('platform_latitude', String(preset.lat))
    onChange('platform_longitude', String(preset.lng))
    setGpsMessage(`Selected operational hub: ${preset.city} (${preset.lat}, ${preset.lng})`)
    setTimeout(() => setGpsMessage(null), 4000)
  }

  const handleCityChange = (city) => {
    onChange('platform_city', city)
    const coordinates = OPERATIONAL_CITY_COORDINATES[city.trim().toLowerCase()]
    if (coordinates) {
      onChange('platform_latitude', String(coordinates.lat))
      onChange('platform_longitude', String(coordinates.lng))
      setGpsMessage(`Map center updated to ${city.trim()}: ${coordinates.lat}, ${coordinates.lng}`)
      setTimeout(() => setGpsMessage(null), 4000)
    }
  }

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsMessage('Geolocation is not supported by this browser.')
      return
    }
    setDetectingGps(true)
    setGpsMessage('Acquiring high-accuracy browser coordinates...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDetectingGps(false)
        const lat = pos.coords.latitude.toFixed(6)
        const lng = pos.coords.longitude.toFixed(6)
        onChange('platform_latitude', String(lat))
        onChange('platform_longitude', String(lng))
        setGpsMessage(`GPS lock acquired: ${lat}, ${lng}`)
        setTimeout(() => setGpsMessage(null), 4000)
      },
      (err) => {
        setDetectingGps(false)
        setGpsMessage(`Geolocation error: ${err.message}`)
        setTimeout(() => setGpsMessage(null), 4000)
      },
      { enableHighAccuracy: true, timeout: 12000 }
    )
  }

  const activePreset = PRESET_OPERATIONAL_CITIES.find(
    (p) => p.city.toLowerCase() === (citySetting.value || '').trim().toLowerCase()
  )

  return (
    <div className="p-5 rounded-2xl border border-primary/20 bg-primary/[0.02] dark:bg-primary/[0.04] space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
            <Icon name="explore" className="text-[20px]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-semibold text-on-surface text-body-sm">
                Operational Region & Live Rides Map Center
              </h4>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 uppercase tracking-wider">
                Live Rides Base
              </span>
            </div>
            <p className="text-xs text-secondary mt-0.5">
              Configures the platform's primary operating region and fallback map center for the Live Rides operations screen.
            </p>
          </div>
        </div>

        {/* GPS Detect Action */}
        <button
          type="button"
          onClick={handleDetectGps}
          disabled={detectingGps}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-outline-variant hover:border-primary/40 bg-surface hover:bg-surface-container-low text-xs font-semibold text-on-surface transition-all shrink-0 shadow-xs"
        >
          {detectingGps ? (
            <div className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          ) : (
            <Icon name="my_location" className="text-[16px] text-primary" />
          )}
          <span>{detectingGps ? 'Detecting GPS...' : 'Detect Current GPS'}</span>
        </button>
      </div>

      {/* Quick City Preset Chips */}
      <div>
        <label className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-2">
          Quick Hub Presets
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_OPERATIONAL_CITIES.map((p) => {
            const isSelected = activePreset?.city === p.city
            const isAvailable = p.city === 'Delhi NCR'
            return (
              <button
                key={p.city}
                type="button"
                disabled={!isAvailable}
                onClick={() => handleApplyPreset(p)}
                title={isAvailable ? `Use ${p.label} as the operational hub` : `${p.label} is coming soon`}
                aria-label={isAvailable ? p.label : `${p.label}, coming soon`}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                  isSelected
                    ? 'bg-primary text-on-primary border-primary shadow-xs'
                    : isAvailable
                      ? 'bg-surface hover:bg-surface-container-low text-secondary hover:text-on-surface border-outline-variant/70'
                      : 'cursor-not-allowed border-outline-variant/50 bg-surface-container-low/70 text-secondary/70'
                }`}
              >
                <Icon name="location_on" size={14} />
                <span>{p.label}</span>
                {!isAvailable && <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-secondary">Coming soon</span>}
              </button>
            )
          })}
        </div>
      </div>

      {/* Location Fields Form Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* City / Region */}
        <div className="sm:col-span-2">
          <label className="text-[13px] font-semibold text-on-surface block mb-1">
            Operating City / Region
          </label>
          <input
            type="text"
            value={citySetting.value || ''}
            onChange={(e) => handleCityChange(e.target.value)}
            placeholder="e.g. Delhi NCR"
            className="app-input w-full px-3.5 text-[13.5px]"
          />
          <p className="text-[11px] text-secondary mt-1">
            Delhi NCR is the only preset currently available. Other listed city presets are coming soon; custom region and coordinate entry remains available.
          </p>
        </div>

        {/* Operating Hub Address */}
        <div className="sm:col-span-2">
          <label className="text-[13px] font-semibold text-on-surface block mb-1">
            Operating Hub Base Address
          </label>
          <input
            type="text"
            value={addressSetting.value || ''}
            onChange={(e) => onChange('platform_address', e.target.value)}
            placeholder="e.g. Indiranagar 100ft Road, Bengaluru, Karnataka"
            className="app-input w-full px-3.5 text-[13.5px]"
          />
          <p className="text-[11px] text-secondary mt-1">
            Central dispatch headquarters or depot facility address.
          </p>
        </div>

        {/* Latitude */}
        <div>
          <label className="text-[13px] font-semibold text-on-surface block mb-1">
            Hub Center Latitude
          </label>
          <div className="relative flex items-center">
            <input
              type="number"
              step="any"
              value={latSetting.value || ''}
              onChange={(e) => onChange('platform_latitude', e.target.value)}
              placeholder="e.g. 28.6139"
              className="app-input w-full px-3.5 pr-8 font-mono text-[13px] font-semibold tabular-nums"
            />
            <span className="absolute right-3 text-[11px] text-secondary font-semibold font-mono select-none">°N</span>
          </div>
          <p className="text-[11px] text-secondary mt-1">Decimal degrees (-90 to 90)</p>
        </div>

        {/* Longitude */}
        <div>
          <label className="text-[13px] font-semibold text-on-surface block mb-1">
            Hub Center Longitude
          </label>
          <div className="relative flex items-center">
            <input
              type="number"
              step="any"
              value={lngSetting.value || ''}
              onChange={(e) => onChange('platform_longitude', e.target.value)}
              placeholder="e.g. 77.2090"
              className="app-input w-full px-3.5 pr-8 font-mono text-[13px] font-semibold tabular-nums"
            />
            <span className="absolute right-3 text-[11px] text-secondary font-semibold font-mono select-none">°E</span>
          </div>
          <p className="text-[11px] text-secondary mt-1">Decimal degrees (-180 to 180)</p>
        </div>

        {/* Operational Context Summary Callout */}
        <div className="sm:col-span-2 flex items-center gap-3 p-3 rounded-xl bg-surface border border-outline-variant/60">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
            <Icon name="verified" className="text-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-on-surface">
              Live Rides Map Focus:{' '}
              <span className="font-mono text-primary font-bold">
                {Number(latSetting.value || 0).toFixed(4)}, {Number(lngSetting.value || 0).toFixed(4)}
              </span>
            </p>
            <p className="text-[11px] text-secondary truncate">
              {citySetting.value ? `${citySetting.value} — ` : ''}{addressSetting.value || 'Configured operational hub center'}
            </p>
          </div>
        </div>
      </div>

      {gpsMessage && (
        <div className="px-3 py-2 rounded-xl bg-primary/10 text-primary border border-primary/20 text-xs font-medium flex items-center gap-2 animate-fade-in">
          <Icon name="info" className="text-[16px]" />
          <span>{gpsMessage}</span>
        </div>
      )}
    </div>
  )
}

// ─── Modern Form Field Component (Fixes wide label-input gaps) ───────────────
function SettingField({ setting, onChange }) {
  const isBool = setting.dataType === 'boolean'
  const isNum = setting.dataType === 'number'
  const isCurrency = setting.key.includes('fare') || setting.key.includes('withdrawal') || setting.key.includes('topup')
  const isPercent = setting.key.includes('percent') || setting.key.includes('percentage')
  const isDistance = setting.key.includes('distance') || setting.key.includes('km')
  const isSchedule = setting.key === 'driver_payout_schedule'
  const isTextarea = setting.key === 'maintenance_message'

  return (
    <div className={`p-4 rounded-xl border border-outline-variant/60 bg-surface-container-low/30 hover:bg-surface-container-low/50 transition-all flex flex-col justify-between gap-3 ${
      isTextarea ? 'lg:col-span-2' : ''
    }`}>
      {/* Label and description header */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="text-[13.5px] font-semibold text-on-surface block">
            {setting.label}
          </label>
          {isBool && (
            <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
              setting.value === 'true'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-surface-container text-secondary'
            }`}>
              {setting.value === 'true' ? 'Enabled' : 'Disabled'}
            </span>
          )}
        </div>
        {setting.description && (
          <p className="text-xs text-secondary mt-1 leading-relaxed">{setting.description}</p>
        )}
      </div>

      {/* Input controls with decorators */}
      <div className="pt-1">
        {isBool ? (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-secondary font-medium">
              {setting.key === 'maintenance_mode' && setting.value === 'true' ? (
                <span className="text-error font-semibold flex items-center gap-1">
                  <Icon name="warning" size={14} /> Passenger booking currently paused
                </span>
              ) : setting.value === 'true' ? (
                'Currently active in operations'
              ) : (
                'Feature disabled'
              )}
            </span>
            <Toggle
              checked={setting.value === 'true'}
              onChange={(v) => onChange(setting.key, v ? 'true' : 'false')}
            />
          </div>
        ) : isSchedule ? (
          <select
            value={setting.value || 'weekly'}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="app-input w-full px-3.5 text-[13.5px] font-medium"
          >
            <option value="daily">Daily Settlement (Every midnight)</option>
            <option value="weekly">Weekly Settlement (Every Monday - Recommended)</option>
            <option value="monthly">Monthly Settlement (1st of month)</option>
          </select>
        ) : isTextarea ? (
          <textarea
            rows={3}
            value={setting.value || ''}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="app-input w-full text-[13.5px] p-3 rounded-xl leading-relaxed"
            placeholder="Enter public announcement displayed to users during platform downtime..."
          />
        ) : isCurrency ? (
          <div className="relative flex items-center">
            <span className="absolute left-3 text-secondary font-semibold text-sm select-none">₹</span>
            <input
              type="number"
              min="0"
              value={setting.value || ''}
              onChange={(e) => onChange(setting.key, e.target.value)}
              className="app-input w-full pl-8 pr-4 font-semibold tabular-nums text-[13.5px]"
            />
          </div>
        ) : isPercent ? (
          <div className="relative flex items-center">
            <input
              type="number"
              min="0"
              max={setting.key.startsWith('rain_') ? '30' : '100'}
              step={setting.key.startsWith('rain_') ? '1' : '0.5'}
              value={setting.value || ''}
              onChange={(e) => onChange(setting.key, e.target.value)}
              className="app-input w-full pr-8 pl-4 font-semibold tabular-nums text-[13.5px]"
            />
            <span className="absolute right-3 text-secondary font-semibold text-sm select-none">%</span>
          </div>
        ) : isDistance ? (
          <div className="relative flex items-center">
            <input
              type="number"
              min="1"
              value={setting.value || ''}
              onChange={(e) => onChange(setting.key, e.target.value)}
              className="app-input w-full pr-12 pl-4 font-semibold tabular-nums text-[13.5px]"
            />
            <span className="absolute right-3 text-secondary font-semibold text-xs uppercase select-none">km</span>
          </div>
        ) : isNum ? (
          <input
            type="number"
            value={setting.value || ''}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="app-input w-full px-3.5 font-semibold tabular-nums text-[13.5px]"
          />
        ) : (
          <input
            type="text"
            value={setting.value || ''}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="app-input w-full px-3.5 text-[13.5px]"
          />
        )}
      </div>
    </div>
  )
}

// ─── Main Settings Component ────────────────────────────────────────────────

export { CATEGORY_META, TABS, Toggle, OperationalLocationCard, SettingField }
