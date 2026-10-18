import { useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import api from '../lib/api'
import {
  formatTime, formatDate, formatDateTime,
  getStoredTimeFormat, getStoredDateFormat,
  setStoredTimeFormat, setStoredDateFormat,
  getTimeFormatOptions, getDateFormatOptions,
} from '../lib/formatDate'

// ─── Category Metadata with Professional Hierarchy ─────────────────────────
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
              max="100"
              step="0.5"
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
export default function Settings() {
  const { admin, hasPermission } = useAuth()
  const [activeTab, setActiveTab] = useState('general')
  const [settings, setSettings] = useState({})
  const [originalSettings, setOriginalSettings] = useState({})
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const [profileForm, setProfileForm] = useState({ name: '', phone: '' })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
  const [timeFmt, setTimeFmt] = useState(getStoredTimeFormat())
  const [dateFmt, setDateFmt] = useState(getStoredDateFormat())
  const [previewNow, setPreviewNow] = useState(new Date())

  // Fetch initial data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const [settingsRes, profileRes] = await Promise.all([
        api.get('/settings'),
        api.get('/settings/profile'),
      ])
      if (settingsRes.data.success) {
        setSettings(settingsRes.data.data)
        setOriginalSettings(JSON.parse(JSON.stringify(settingsRes.data.data)))
      }
      if (profileRes.data.success) {
        setProfile(profileRes.data.data)
        setProfileForm({ name: profileRes.data.data.name || '', phone: profileRes.data.data.phone || '' })
      }
    } catch (err) {
      console.error('Failed to load settings:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Live preview clock for display tab
  useEffect(() => {
    if (activeTab !== 'display') return
    const id = setInterval(() => setPreviewNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [activeTab])

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  // Update in-memory setting value
  const handleSettingChange = (key, value) => {
    // Use the latest state so grouped changes (city + latitude + longitude)
    // do not overwrite one another in React's batched updates.
    setSettings((current) => {
      const updated = { ...current }
      let found = false
      for (const cat of Object.keys(updated)) {
        if (updated[cat]?.some((s) => s.key === key)) {
          updated[cat] = updated[cat].map((s) => s.key === key ? { ...s, value: String(value) } : s)
          found = true
          break
        }
      }
      if (!found) {
        if (!updated.general) updated.general = []
        updated.general = [...updated.general, { key, value: String(value), category: 'general', label: key, dataType: 'string' }]
      }
      return updated
    })
  }

  // Check if platform settings have uncommitted changes
  const hasUnsavedChanges = useMemo(() => {
    if (!settings || !originalSettings) return false
    const currentFlat = Object.values(settings).flat()
    const origFlat = Object.values(originalSettings).flat()
    if (currentFlat.length !== origFlat.length) return false
    return currentFlat.some((curr) => {
      const match = origFlat.find((o) => o.key === curr.key)
      return match && match.value !== curr.value
    })
  }, [settings, originalSettings])

  // Revert back to server values
  const handleRevertSettings = () => {
    setSettings(JSON.parse(JSON.stringify(originalSettings)))
    showToast('Changes discarded', 'info')
  }

  // Save platform settings via backend API contract
  const handleSaveSettings = async () => {
    setSaving(true)
    try {
      const allSettings = Object.values(settings).flat().map((s) => ({ key: s.key, value: s.value }))
      await api.put('/settings', { settings: allSettings })
      setOriginalSettings(JSON.parse(JSON.stringify(settings)))
      showToast('Platform settings saved successfully')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save settings', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Save admin profile
  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      const { data } = await api.put('/settings/profile', profileForm)
      if (data.success) {
        setProfile((prev) => ({ ...prev, ...profileForm }))
        showToast('Profile updated successfully')
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update profile', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Save display preferences
  const handleSaveDisplay = () => {
    setStoredTimeFormat(timeFmt)
    setStoredDateFormat(dateFmt)
    window.dispatchEvent(new StorageEvent('storage', { key: 'torkk_time_format' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'torkk_date_format' }))
    window.dispatchEvent(new Event('torkk-display-pref-change'))
    showToast('Display preferences saved')
  }

  // Change admin password
  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (pwForm.newPassword !== pwForm.confirmNewPassword) {
      showToast('New passwords do not match', 'error')
      return
    }
    if (pwForm.newPassword.length < 8) {
      showToast('Password must be at least 8 characters', 'error')
      return
    }
    setSaving(true)
    try {
      await api.put('/settings/password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      })
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
      showToast('Password changed successfully')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to change password', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-6 max-w-[1600px] mx-auto space-y-6">
        <PageHeader
          eyebrow="System Configuration"
          title="Settings"
          subtitle="Configure platform parameters, display formats, and account credentials"
          icon="tune"
        />
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </main>
    )
  }

  // Keep backend categories visible in predictable, domain-focused sections.
  const orderedCategories = ['general', 'rides', 'wallet', 'system']
  const availableCategories = Object.keys(settings)
  const sortedCategories = [
    ...orderedCategories.filter((c) => availableCategories.includes(c)),
    ...availableCategories.filter((c) => !orderedCategories.includes(c)),
  ]

  return (
    <main
      className="app-page max-w-[1800px] mx-auto space-y-5 px-4 sm:px-6 lg:px-8 py-5 lg:py-6 pb-8"
    >
      {/* Notification Toast */}
      {toast && (
        <div className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-[13.5px] font-semibold transition-all flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-error text-white' : 'bg-emerald-600 text-white'
        }`}>
          <Icon name={toast.type === 'error' ? 'error' : 'check_circle'} size={18} />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        eyebrow="System Configuration"
        title="Settings"
        subtitle="Manage platform pricing policies, automated driver verification rules, vehicle subscription catalogs, and administrative security."
        icon="tune"
        badge={hasPermission('settings.update') ? (
          <span className="app-badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
            Operations Console
          </span>
        ) : null}
      />

      {/* Tab Navigation */}
      <div className="app-card p-1.5 overflow-x-auto">
        <div role="tablist" aria-label="Settings sections" className="flex min-w-max items-center gap-1">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              id={`settings-tab-${tab.key}`}
              aria-controls={`settings-panel-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-body-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-primary/10 text-primary shadow-xs font-semibold'
                  : 'text-secondary hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <Icon name={tab.icon} className={`text-[18px] ${isActive ? 'text-primary' : 'text-secondary'}`} />
              {tab.label}
            </button>
          )
        })}
        </div>
      </div>

      {/* Platform configuration is split into focused sections; all values still use the same API/save flow. */}
      {['general', 'operations', 'rides', 'wallet', 'system', 'subscriptions'].includes(activeTab) && (
        <div id={`settings-panel-${activeTab}`} role="tabpanel" aria-labelledby={`settings-tab-${activeTab}`} className="space-y-5">
          {(() => {
            const categoryForTab = activeTab === 'operations' ? 'general' : activeTab
            const categoryList = activeTab === 'general'
              ? sortedCategories.filter((category) => !['general', 'rides', 'wallet', 'system', 'subscriptions'].includes(category))
              : sortedCategories.filter((category) => category === categoryForTab)
            if (activeTab === 'general' && settings.general?.length) categoryList.unshift('general')
            if (activeTab === 'subscriptions' && !categoryList.includes('subscriptions')) categoryList.push('subscriptions')
            return categoryList.map((category) => {
            const items = settings[category] || []
            const meta = CATEGORY_META[category] || {
              label: category.charAt(0).toUpperCase() + category.slice(1).replace(/_/g, ' '),
              icon: 'settings',
              desc: 'Configuration parameters for this domain',
              badge: 'Settings',
            }

            // Dedicated UI for Subscriptions Management
            const isSubscriptions = category === 'subscriptions'
            const subSetting = isSubscriptions ? items.find((s) => s.key === 'subscription_plans') || items[0] : null
            const sectionCount = category === 'general'
              ? (activeTab === 'operations'
                ? items.filter((s) => ['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key)).length
                : items.filter((s) => !['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key)).length)
              : items.length

            return (
              <div
                key={category}
                className="app-card overflow-hidden border border-outline-variant/70 rounded-2xl bg-surface transition-all"
              >
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-outline-variant/60 bg-surface-container-low/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20">
                      <Icon name={meta.icon} className="text-[22px]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-on-surface text-body-md">{meta.label}</h3>
                        {meta.badge && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 uppercase tracking-wider">
                            {meta.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-secondary mt-0.5">{meta.desc}</p>
                    </div>
                  </div>

                  <span className="text-xs text-secondary font-medium">
                    {sectionCount} {sectionCount === 1 ? 'setting' : 'settings'}
                  </span>
                </div>

                {/* Section Body: Dedicated Subscriptions UI OR Structured 2-Column Grid */}
                <div className="p-5 sm:p-6">
                  {isSubscriptions ? (
                    <div className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-on-surface">Dedicated Subscriptions Hub</h4>
                        <p className="text-xs text-secondary max-w-xl">
                          Driver passes and customer subscription plans are managed on the dedicated Subscriptions page with real-time tariff updates and fleet analytics.
                        </p>
                      </div>
                      <Link
                        to="/subscriptions"
                        className="app-button app-button-primary px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 shrink-0 shadow-soft"
                      >
                        <Icon name="card_membership" size={16} />
                        <span>Open Subscriptions Hub</span>
                      </Link>
                    </div>
                  ) : category === 'general' && activeTab === 'operations' ? (
                    <OperationalLocationCard items={items} onChange={handleSettingChange} />
                  ) : category === 'general' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                      {items.filter((s) => !['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key)).map((s) => (
                        <SettingField key={s.key} setting={s} onChange={handleSettingChange} />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                      {items.map((s) => (
                        <SettingField key={s.key} setting={s} onChange={handleSettingChange} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })
          })()}

          {/* Sticky save bar for backend-managed platform settings */}
          {hasPermission('settings.update') && (
            <div className="sticky bottom-4 z-40 w-full max-w-[1500px] mx-auto pt-4">
              <div className="p-3.5 sm:p-4 rounded-2xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-xl border border-outline-variant/80 shadow-2xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className={`w-2.5 h-2.5 rounded-full ${
                    hasUnsavedChanges ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                  }`} />
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      {hasUnsavedChanges ? 'Unsaved changes' : 'All platform settings saved'}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {hasUnsavedChanges
                        ? 'Save to apply your configuration changes.'
                        : 'Your configuration is synchronized with the server.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 ml-auto">
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleRevertSettings}
                      disabled={saving}
                      className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                    >
                      Discard Changes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={saving}
                    className="app-btn-primary flex items-center gap-2 px-6 py-2 text-xs font-semibold shadow-soft"
                  >
                    {saving ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Icon name="save" className="text-[17px]" />
                    )}
                    <span>Save changes</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════ TAB 2: Display & Time ══════════════════ */}
      {activeTab === 'display' && (
        <div id="settings-panel-display" role="tabpanel" aria-labelledby="settings-tab-display" className="max-w-3xl space-y-6">
          <div className="app-card overflow-hidden border border-outline-variant/70 rounded-2xl bg-surface">
            <div className="flex items-center gap-3 p-5 border-b border-outline-variant/60 bg-surface-container-low/30">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20">
                <Icon name="schedule" className="text-[22px]" />
              </div>
              <div>
                <h3 className="font-semibold text-on-surface text-body-md">Time & Date Localization</h3>
                <p className="text-xs text-secondary">Control time representation format across all analytics tables and ride telemetry</p>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Time Format */}
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-2 font-semibold">
                  Time Representation
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {getTimeFormatOptions().map((opt) => {
                    const isSelected = timeFmt === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTimeFmt(opt.value)}
                        className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/5 text-on-surface shadow-xs ring-1 ring-primary/20'
                            : 'border-outline-variant hover:border-outline text-secondary bg-surface'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected ? 'border-primary' : 'border-outline-variant'
                        }`}>
                          {isSelected && <div className="w-2 h-2 rounded-full bg-primary" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold">{opt.label}</p>
                          <p className="font-mono text-xs text-secondary mt-0.5 tabular-nums">
                            {formatTime(previewNow, opt.value)}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Date Format */}
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-2 font-semibold">
                  Calendar Date Format
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {getDateFormatOptions().map((opt) => {
                    const isSelected = dateFmt === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDateFmt(opt.value)}
                        className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/5 text-on-surface shadow-xs ring-1 ring-primary/20'
                            : 'border-outline-variant hover:border-outline text-secondary bg-surface'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected ? 'border-primary' : 'border-outline-variant'
                        }`}>
                          {isSelected && <div className="w-2 h-2 rounded-full bg-primary" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold">{opt.label}</p>
                          <p className="font-mono text-xs text-secondary mt-0.5 tabular-nums">
                            {formatDate(previewNow, opt.value)}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="p-4 bg-surface-container-low/60 rounded-xl border border-outline-variant/60 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Icon name="visibility" className="text-[20px]" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-secondary uppercase tracking-wider">Live System Clock Preview</p>
                  <p className="font-mono text-xl font-bold text-on-surface mt-0.5 tabular-nums">
                    {formatTime(previewNow, timeFmt)}
                  </p>
                  <p className="text-xs text-secondary font-mono mt-0.5 tabular-nums">
                    {formatDate(previewNow, dateFmt)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSaveDisplay}
              className="app-btn-primary flex items-center gap-2 px-6 py-2.5 text-xs font-semibold shadow-soft"
            >
              <Icon name="save" className="text-[18px]" />
              <span>Save Display Preferences</span>
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 3: My Profile ══════════════════ */}
      {activeTab === 'profile' && profile && (
        <div id="settings-panel-profile" role="tabpanel" aria-labelledby="settings-tab-profile" className="max-w-2xl space-y-6">
          <div className="app-card p-6 border border-outline-variant/70 rounded-2xl bg-surface">
            {/* Avatar Header */}
            <div className="flex items-center gap-4 mb-6 pb-6 border-b border-outline-variant/60">
              <div className="w-16 h-16 rounded-2xl brand-gradient flex items-center justify-center text-white font-bold text-xl shadow-soft">
                {profile.name?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'AD'}
              </div>
              <div>
                <h3 className="font-bold text-on-surface text-lg">{profile.name}</h3>
                <p className="text-xs text-secondary">{profile.email}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="app-badge bg-primary/10 text-primary uppercase text-[10px] font-semibold tracking-wider">
                    {(typeof profile.role === 'object' ? (profile.role?.name || profile.role?.description) : profile.role)?.replace(/_/g, ' ') || 'Administrator'}
                  </span>
                  <span className="text-[11px] text-secondary">
                    • {profile.permissions?.length || 0} permissions granted
                  </span>
                </div>
              </div>
            </div>

            {/* Profile Form in 2 Columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Administrator Full Name
                </label>
                <input
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Email Address
                </label>
                <input
                  value={profile.email}
                  disabled
                  className="app-input w-full px-3.5 bg-surface-container-low text-secondary cursor-not-allowed text-[13.5px]"
                />
                <p className="text-[10px] text-secondary mt-1">Managed via system authentication credentials.</p>
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Contact Phone
                </label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="app-input w-full px-3.5 text-[13.5px]"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Last Login Session
                </label>
                <input
                  value={profile.lastLoginAt ? formatDateTime(new Date(profile.lastLoginAt), timeFmt, dateFmt) : 'Current Session'}
                  disabled
                  className="app-input w-full px-3.5 bg-surface-container-low text-secondary cursor-not-allowed font-mono text-[12px] tabular-nums"
                />
              </div>
            </div>
          </div>

          {hasPermission('settings.update') && (
            <div className="flex justify-end">
              <button
                onClick={handleSaveProfile}
                disabled={saving}
                className="app-btn-primary flex items-center gap-2 px-6 py-2.5 text-xs font-semibold shadow-soft"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="save" className="text-[18px]" />
                )}
                <span>Save Profile Information</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════ TAB 4: Change Password ══════════════════ */}
      {activeTab === 'password' && (
        <div id="settings-panel-password" role="tabpanel" aria-labelledby="settings-tab-password" className="max-w-xl space-y-6">
          <div className="app-card p-6 border border-outline-variant/70 rounded-2xl bg-surface">
            <div className="flex items-center gap-3 mb-6 pb-6 border-b border-outline-variant/60">
              <div className="w-10 h-10 rounded-xl bg-error/10 text-error flex items-center justify-center shrink-0 border border-error/20">
                <Icon name="lock" className="text-[22px]" />
              </div>
              <div>
                <h3 className="font-bold text-on-surface text-body-md">Change Password</h3>
                <p className="text-xs text-secondary">
                  Update your admin security password. You will need to sign in again across active sessions.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                  placeholder="Enter your current password"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                  placeholder="Minimum 8 characters"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.confirmNewPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, confirmNewPassword: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                  placeholder="Re-enter your new password"
                />
              </div>

              {pwForm.newPassword && pwForm.confirmNewPassword && (
                <div className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                  pwForm.newPassword === pwForm.confirmNewPassword
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-error/10 text-error'
                }`}>
                  <Icon name={pwForm.newPassword === pwForm.confirmNewPassword ? 'check_circle' : 'error'} size={15} />
                  <span>
                    {pwForm.newPassword === pwForm.confirmNewPassword
                      ? 'Passwords match'
                      : 'Passwords do not match'}
                  </span>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving || !pwForm.currentPassword || !pwForm.newPassword}
                  className="px-6 py-2.5 bg-error text-white rounded-xl font-semibold text-xs hover:opacity-90 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center gap-2 shadow-xs"
                >
                  {saving ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon name="lock_reset" className="text-[18px]" />
                  )}
                  <span>Update Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
