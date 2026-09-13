import { useState, useEffect, useMemo, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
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
  subscriptions: {
    label: 'Subscription Plans',
    icon: 'card_membership',
    desc: 'Manage driver daily, weekly, and monthly subscription tariffs grouped by vehicle category',
    badge: 'Revenue Model',
  },
  system: {
    label: 'System & Maintenance',
    icon: 'tune',
    desc: 'Operational kill switches, maintenance messages, and onboarding approval policies',
    badge: 'Governance',
  },
}

// ─── Vehicle Fleet Metadata for Subscriptions ─────────────────────────────────
const VEHICLE_CONFIG = {
  bike: {
    label: 'Bike',
    fullName: 'Two-Wheeler / Bike Taxi',
    icon: 'two_wheeler',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-500',
  },
  auto: {
    label: 'Auto',
    fullName: 'Three-Wheeler Auto Rickshaw',
    icon: 'electric_rickshaw',
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    dot: 'bg-amber-500',
  },
  cab: {
    label: 'Cab',
    fullName: 'Cab Economy (Sedan & Hatchback)',
    icon: 'local_taxi',
    badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    dot: 'bg-blue-500',
  },
  cab_ev: {
    label: 'Cab EV',
    fullName: 'Electric Vehicle (Green Fleet)',
    icon: 'electric_car',
    badge: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
    dot: 'bg-teal-500',
  },
  cab_xl: {
    label: 'XL',
    fullName: 'Cab XL (6-Seater SUV)',
    icon: 'airport_shuttle',
    badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    dot: 'bg-purple-500',
  },
}

const DEFAULT_PLANS = [
  { vehicleType: 'bike', planType: 'daily', price: 35, label: 'Bike - Daily', status: 'active' },
  { vehicleType: 'bike', planType: 'weekly', price: 99, label: 'Bike - Weekly', status: 'active' },
  { vehicleType: 'bike', planType: 'monthly', price: 249, label: 'Bike - Monthly', status: 'active' },
  { vehicleType: 'auto', planType: 'daily', price: 49, label: 'Auto - Daily', status: 'active' },
  { vehicleType: 'auto', planType: 'weekly', price: 149, label: 'Auto - Weekly', status: 'active' },
  { vehicleType: 'auto', planType: 'monthly', price: 329, label: 'Auto - Monthly', status: 'active' },
  { vehicleType: 'cab_ev', planType: 'daily', price: 89, label: 'Cab EV - Daily', status: 'active' },
  { vehicleType: 'cab_ev', planType: 'weekly', price: 249, label: 'Cab EV - Weekly', status: 'active' },
  { vehicleType: 'cab_ev', planType: 'monthly', price: 579, label: 'Cab EV - Monthly', status: 'active' },
  { vehicleType: 'cab', planType: 'daily', price: 129, label: 'Cab - Daily', status: 'active' },
  { vehicleType: 'cab', planType: 'weekly', price: 329, label: 'Cab - Weekly', status: 'active' },
  { vehicleType: 'cab', planType: 'monthly', price: 749, label: 'Cab - Monthly', status: 'active' },
  { vehicleType: 'cab_xl', planType: 'daily', price: 149, label: 'XL - Daily', status: 'active' },
  { vehicleType: 'cab_xl', planType: 'weekly', price: 499, label: 'XL - Weekly', status: 'active' },
  { vehicleType: 'cab_xl', planType: 'monthly', price: 999, label: 'XL - Monthly', status: 'active' },
]

const TABS = [
  { key: 'platform', label: 'Platform Settings', icon: 'tune' },
  { key: 'display', label: 'Display & Time', icon: 'schedule' },
  { key: 'profile', label: 'My Profile', icon: 'person' },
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

// ─── Subscriptions Manager Component (Replaces Raw JSON Textarea) ───────────
function SubscriptionPlansManager({ setting, onChange }) {
  // Parse setting.value safely
  const parsedPlans = useMemo(() => {
    try {
      if (typeof setting.value === 'string' && setting.value.trim()) {
        const data = JSON.parse(setting.value)
        if (Array.isArray(data) && data.length > 0) return data
      }
    } catch (e) {
      console.warn('Failed to parse subscription_plans JSON, falling back to defaults', e)
    }
    return DEFAULT_PLANS
  }, [setting.value])

  const [plans, setPlans] = useState(parsedPlans)
  const [activeVehicle, setActiveVehicle] = useState('all')
  const [customModalOpen, setCustomModalOpen] = useState(false)
  const [newPlanForm, setNewPlanForm] = useState({
    vehicleType: 'cab',
    planType: 'daily',
    price: 99,
    label: '',
    status: 'active',
  })

  // Sync state if setting changes externally
  useEffect(() => {
    setPlans(parsedPlans)
  }, [parsedPlans])

  // Propagate changes to parent setting as valid JSON string
  const updateAndPropagate = (updatedList) => {
    setPlans(updatedList)
    onChange(setting.key, JSON.stringify(updatedList))
  }

  // Update a specific plan
  const handlePlanChange = (index, field, value) => {
    const updated = [...plans]
    updated[index] = { ...updated[index], [field]: value }
    updateAndPropagate(updated)
  }

  // Quick toggle all plans for a vehicle type
  const handleToggleVehicle = (vType, newStatus) => {
    const updated = plans.map((p) => p.vehicleType === vType ? { ...p, status: newStatus } : p)
    updateAndPropagate(updated)
  }

  // Reset to default fleet plans
  const handleResetDefaults = () => {
    if (window.confirm('Reset all vehicle subscription plans to system defaults?')) {
      updateAndPropagate(DEFAULT_PLANS)
    }
  }

  // Add custom plan
  const handleAddCustomPlan = (e) => {
    e.preventDefault()
    const label = newPlanForm.label.trim() || `${VEHICLE_CONFIG[newPlanForm.vehicleType]?.label || newPlanForm.vehicleType} - ${newPlanForm.planType.toUpperCase()}`
    const item = {
      vehicleType: newPlanForm.vehicleType,
      planType: newPlanForm.planType,
      price: Number(newPlanForm.price) || 0,
      label,
      status: newPlanForm.status,
    }
    const updated = [...plans, item]
    updateAndPropagate(updated)
    setCustomModalOpen(false)
    setNewPlanForm({ vehicleType: 'cab', planType: 'daily', price: 99, label: '', status: 'active' })
  }

  // Delete plan
  const handleDeletePlan = (index) => {
    const updated = plans.filter((_, i) => i !== index)
    updateAndPropagate(updated)
  }

  // Group plans by vehicleType
  const grouped = useMemo(() => {
    const map = new Map()
    for (const p of plans) {
      const v = p.vehicleType || 'cab'
      if (!map.has(v)) map.set(v, [])
      map.get(v).push(p)
    }
    return map
  }, [plans])

  const vehicleKeys = Array.from(grouped.keys())

  return (
    <div className="space-y-6">
      {/* Top Filter and Actions Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
        {/* Vehicle Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-surface-container-low/60 rounded-xl border border-outline-variant/60">
          <button
            type="button"
            onClick={() => setActiveVehicle('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeVehicle === 'all'
                ? 'bg-surface text-on-surface shadow-xs font-bold'
                : 'text-secondary hover:text-on-surface hover:bg-surface-container/50'
            }`}
          >
            All Fleets ({plans.length})
          </button>
          {vehicleKeys.map((vKey) => {
            const cfg = VEHICLE_CONFIG[vKey] || { label: vKey.toUpperCase() }
            const isSel = activeVehicle === vKey
            return (
              <button
                key={vKey}
                type="button"
                onClick={() => setActiveVehicle(vKey)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  isSel
                    ? 'bg-surface text-on-surface shadow-xs font-bold'
                    : 'text-secondary hover:text-on-surface hover:bg-surface-container/50'
                }`}
              >
                <span>{cfg.label}</span>
                <span className="text-[10px] text-secondary/70">({grouped.get(vKey)?.length || 0})</span>
              </button>
            )
          })}
        </div>

        {/* Quick Tools */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="app-button app-button-secondary px-3 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            title="Reset to recommended factory plan rates"
          >
            <Icon name="restart_alt" size={16} />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="app-button app-button-primary px-3 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-soft"
          >
            <Icon name="add" size={16} />
            <span>Add Plan Tier</span>
          </button>
        </div>
      </div>

      {/* Structured Vehicle Groups Grid */}
      <div className="grid grid-cols-1 gap-6">
        {vehicleKeys
          .filter((vKey) => activeVehicle === 'all' || activeVehicle === vKey)
          .map((vKey) => {
            const vPlans = grouped.get(vKey) || []
            const cfg = VEHICLE_CONFIG[vKey] || {
              label: vKey.toUpperCase(),
              fullName: `${vKey} fleet`,
              icon: 'directions_car',
              badge: 'bg-surface-container text-secondary border-outline-variant',
              dot: 'bg-primary',
            }
            const activeCount = vPlans.filter((p) => p.status === 'active').length
            const allActive = activeCount === vPlans.length

            return (
              <div
                key={vKey}
                className="app-card overflow-hidden border border-outline-variant/70 rounded-2xl bg-surface hover:border-outline-variant transition-all shadow-xs"
              >
                {/* Vehicle Header Bar */}
                <div className="px-5 py-3.5 border-b border-outline-variant/60 bg-surface-container-low/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0 border border-outline-variant/50">
                      <Icon name={cfg.icon} size={22} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-[15px] font-semibold text-on-surface">{cfg.fullName || cfg.label}</h4>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border uppercase tracking-wider ${cfg.badge}`}>
                          {cfg.label}
                        </span>
                      </div>
                      <p className="text-xs text-secondary mt-0.5">
                        {activeCount} of {vPlans.length} plans currently active for drivers
                      </p>
                    </div>
                  </div>

                  {/* Batch Vehicle Status Controls */}
                  <div className="flex items-center gap-2 sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleToggleVehicle(vKey, allActive ? 'inactive' : 'active')}
                      className={`text-xs px-2.5 py-1 rounded-lg font-semibold transition-colors border ${
                        allActive
                          ? 'border-outline-variant text-secondary hover:bg-surface-container'
                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {allActive ? 'Disable All' : 'Activate All'}
                    </button>
                  </div>
                </div>

                {/* Plans Table / Rows */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-surface-container-low/20 border-b border-outline-variant/50 text-xs font-semibold uppercase tracking-wider text-secondary">
                        <th className="px-5 py-3">Billing Cycle</th>
                        <th className="px-5 py-3">Display Label</th>
                        <th className="px-5 py-3 w-48">Price (₹)</th>
                        <th className="px-5 py-3 w-40 text-center">Status</th>
                        <th className="px-5 py-3 text-right w-20">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/40 text-[13.5px]">
                      {vPlans.map((plan) => {
                        const originalIndex = plans.findIndex((p) => p === plan)
                        const isDaily = plan.planType === 'daily'
                        const isWeekly = plan.planType === 'weekly'
                        const isMonthly = plan.planType === 'monthly'
                        const isActive = plan.status === 'active'

                        const cycleBadge = isDaily
                          ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                          : isWeekly
                          ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20'
                          : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'

                        const cycleDays = isDaily ? '24 Hours' : isWeekly ? '7 Days' : '30 Days'

                        return (
                          <tr
                            key={`${plan.vehicleType}-${plan.planType}-${originalIndex}`}
                            className={`transition-colors ${
                              isActive ? 'hover:bg-surface-container-low/40' : 'bg-surface-container-low/20 opacity-70'
                            }`}
                          >
                            {/* Billing Cycle */}
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <span className={`text-[11px] font-semibold uppercase px-2.5 py-1 rounded-lg border tracking-wider ${cycleBadge}`}>
                                  {plan.planType}
                                </span>
                                <span className="text-xs text-secondary font-medium">({cycleDays})</span>
                              </div>
                            </td>

                            {/* Label */}
                            <td className="px-5 py-3.5">
                              <input
                                type="text"
                                value={plan.label || ''}
                                onChange={(e) => handlePlanChange(originalIndex, 'label', e.target.value)}
                                placeholder={`${cfg.label} - ${plan.planType}`}
                                className="app-input w-full max-w-xs text-[13px]"
                              />
                            </td>

                            {/* Price */}
                            <td className="px-5 py-3.5">
                              <div className="relative flex items-center w-36">
                                <span className="absolute left-3 text-secondary font-semibold text-sm select-none">₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={plan.price ?? 0}
                                  onChange={(e) => handlePlanChange(originalIndex, 'price', Number(e.target.value))}
                                  className="app-input w-full pl-7 pr-3 text-right font-semibold tabular-nums text-[13.5px]"
                                />
                              </div>
                            </td>

                            {/* Status Switch */}
                            <td className="px-5 py-3.5 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handlePlanChange(originalIndex, 'status', isActive ? 'inactive' : 'active')}
                                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 ${
                                    isActive ? 'bg-primary' : 'bg-surface-container-highest dark:bg-gray-700'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                                      isActive ? 'translate-x-4' : 'translate-x-0.5'
                                    }`}
                                  />
                                </button>
                                <span className={`text-[11px] font-semibold uppercase tracking-wider min-w-[48px] text-left ${
                                  isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-secondary'
                                }`}>
                                  {isActive ? 'Active' : 'Off'}
                                </span>
                              </div>
                            </td>

                            {/* Actions */}
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeletePlan(originalIndex)}
                                className="p-1.5 rounded-lg text-secondary hover:text-error hover:bg-error/10 transition-colors"
                                title="Remove this plan tier"
                              >
                                <Icon name="delete" size={17} />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
      </div>

      {/* Add Custom Plan Tier Modal */}
      {customModalOpen && (
        <div className="app-modal-backdrop" onClick={() => setCustomModalOpen(false)}>
          <div className="app-modal max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2">
                <Icon name="add_circle" className="text-primary" size={20} />
                <h3 className="text-base font-semibold text-on-surface">Add Subscription Plan</h3>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleAddCustomPlan} className="space-y-4 text-xs">
              <div>
                <label className="block text-secondary font-semibold mb-1.5">Vehicle Category</label>
                <select
                  value={newPlanForm.vehicleType}
                  onChange={(e) => setNewPlanForm((f) => ({ ...f, vehicleType: e.target.value }))}
                  className="app-input w-full"
                >
                  <option value="bike">Bike (Two-Wheeler)</option>
                  <option value="auto">Auto (Three-Wheeler)</option>
                  <option value="cab">Cab (Economy)</option>
                  <option value="cab_ev">Cab EV (Electric Fleet)</option>
                  <option value="cab_xl">Cab XL (6-Seater SUV)</option>
                </select>
              </div>

              <div>
                <label className="block text-secondary font-semibold mb-1.5">Billing Cycle / Duration</label>
                <select
                  value={newPlanForm.planType}
                  onChange={(e) => setNewPlanForm((f) => ({ ...f, planType: e.target.value }))}
                  className="app-input w-full"
                >
                  <option value="daily">Daily Plan (24 Hours)</option>
                  <option value="weekly">Weekly Plan (7 Days)</option>
                  <option value="monthly">Monthly Plan (30 Days)</option>
                </select>
              </div>

              <div>
                <label className="block text-secondary font-semibold mb-1.5">Tariff Price (₹)</label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-secondary font-semibold text-sm">₹</span>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newPlanForm.price}
                    onChange={(e) => setNewPlanForm((f) => ({ ...f, price: e.target.value }))}
                    className="app-input w-full pl-7 text-[13.5px] tabular-nums font-semibold"
                    placeholder="e.g. 199"
                  />
                </div>
              </div>

              <div>
                <label className="block text-secondary font-semibold mb-1.5">Display Label (Optional)</label>
                <input
                  type="text"
                  value={newPlanForm.label}
                  onChange={(e) => setNewPlanForm((f) => ({ ...f, label: e.target.value }))}
                  className="app-input w-full"
                  placeholder="e.g. Cab - Weekend Special"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="app-button app-button-primary px-4 py-2 text-xs font-semibold rounded-xl shadow-soft"
                >
                  Add Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
      alert('Geolocation is not supported by this browser.')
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
            return (
              <button
                key={p.city}
                type="button"
                onClick={() => handleApplyPreset(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                  isSelected
                    ? 'bg-primary text-on-primary border-primary shadow-xs'
                    : 'bg-surface hover:bg-surface-container-low text-secondary hover:text-on-surface border-outline-variant/70'
                }`}
              >
                📍 {p.label}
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
            placeholder="e.g. Bengaluru, Karnataka"
            className="app-input w-full text-[13.5px]"
          />
          <p className="text-[11px] text-secondary mt-1">
            Enter a supported city to update the map center automatically, or enter coordinates below for a custom location.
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
            className="app-input w-full text-[13.5px]"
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
              className="app-input w-full font-mono text-[13px] font-semibold tabular-nums"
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
              className="app-input w-full font-mono text-[13px] font-semibold tabular-nums"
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
            className="app-input w-full text-[13.5px] font-medium"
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
            className="app-input w-full font-semibold tabular-nums text-[13.5px]"
          />
        ) : (
          <input
            type="text"
            value={setting.value || ''}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="app-input w-full text-[13.5px]"
          />
        )}
      </div>
    </div>
  )
}

// ─── Main Settings Component ────────────────────────────────────────────────
export default function Settings() {
  const { admin, hasPermission } = useAuth()
  const [activeTab, setActiveTab] = useState('platform')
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
      <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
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

  // Standard category order: General -> Rides -> Wallet -> Subscriptions -> System
  const orderedCategories = ['general', 'rides', 'wallet', 'subscriptions', 'system']
  const availableCategories = Object.keys(settings)
  const sortedCategories = [
    ...orderedCategories.filter((c) => availableCategories.includes(c)),
    ...availableCategories.filter((c) => !orderedCategories.includes(c)),
  ]

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6 pb-28">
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
      <div className="flex items-center gap-1 p-1 bg-surface-container-low/60 rounded-xl border border-outline-variant/60 w-fit max-w-full overflow-x-auto">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-body-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-surface text-on-surface shadow-xs font-semibold'
                  : 'text-secondary hover:text-on-surface hover:bg-surface-container/50'
              }`}
            >
              <Icon name={tab.icon} className={`text-[18px] ${isActive ? 'text-primary' : 'text-secondary'}`} />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* ══════════════════ TAB 1: Platform Settings ══════════════════ */}
      {activeTab === 'platform' && (
        <div className="space-y-6">
          {sortedCategories.map((category) => {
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
                    {items.length} {items.length === 1 ? 'rule' : 'rules'} configured
                  </span>
                </div>

                {/* Section Body: Dedicated Subscriptions UI OR Structured 2-Column Grid */}
                <div className="p-5 sm:p-6">
                  {isSubscriptions && subSetting ? (
                    <SubscriptionPlansManager
                      setting={subSetting}
                      onChange={handleSettingChange}
                    />
                  ) : category === 'general' ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                        {items
                          .filter((s) => !['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key))
                          .map((s) => (
                            <SettingField key={s.key} setting={s} onChange={handleSettingChange} />
                          ))}
                      </div>
                      <OperationalLocationCard items={items} onChange={handleSettingChange} />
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
          })}

          {/* Sticky Bottom Action Bar for Platform Settings */}
          {hasPermission('settings.update') && (
            <div className="fixed bottom-4 left-4 right-4 md:left-72 md:right-8 z-40 max-w-[1500px] mx-auto">
              <div className="p-3.5 sm:p-4 rounded-2xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-xl border border-outline-variant/80 shadow-2xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className={`w-2.5 h-2.5 rounded-full ${
                    hasUnsavedChanges ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                  }`} />
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      {hasUnsavedChanges ? 'Unsaved modifications pending' : 'Platform configuration up to date'}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {hasUnsavedChanges
                        ? 'Click save to apply revised pricing and platform rules across the fleet'
                        : 'All regional rules and plan tiers are synchronized with the database'}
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
                    <span>Save Platform Settings</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════ TAB 2: Display & Time ══════════════════ */}
      {activeTab === 'display' && (
        <div className="max-w-3xl space-y-6">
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
        <div className="max-w-2xl space-y-6">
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
                    {profile.role?.replace(/_/g, ' ') || 'Administrator'}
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
                  className="app-input w-full text-[13.5px]"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Email Address
                </label>
                <input
                  value={profile.email}
                  disabled
                  className="app-input w-full bg-surface-container-low text-secondary cursor-not-allowed text-[13.5px]"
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
                  className="app-input w-full text-[13.5px]"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Last Login Session
                </label>
                <input
                  value={profile.lastLoginAt ? formatDateTime(new Date(profile.lastLoginAt), timeFmt, dateFmt) : 'Current Session'}
                  disabled
                  className="app-input w-full bg-surface-container-low text-secondary cursor-not-allowed font-mono text-[12px] tabular-nums"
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
        <div className="max-w-xl space-y-6">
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
                  className="app-input w-full text-[13.5px]"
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
                  className="app-input w-full text-[13.5px]"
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
                  className="app-input w-full text-[13.5px]"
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
