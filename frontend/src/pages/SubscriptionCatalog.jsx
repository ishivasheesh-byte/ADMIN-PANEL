import Icon from '../components/Icon'

export const VEHICLE_CONFIG = {
  bike: { label: 'Bike', icon: 'directions_bike', emoji: '🛵', color: 'from-emerald-500 to-teal-600', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40' },
  auto: { label: 'Auto', icon: 'electric_rickshaw', emoji: '🛺', color: 'from-amber-500 to-orange-600', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200 dark:border-amber-800/40' },
  cab: { label: 'Cab', icon: 'local_taxi', emoji: '🚕', color: 'from-blue-600 to-indigo-600', badge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200 dark:border-blue-800/40' },
  cab_ev: { label: 'Cab EV', icon: 'electric_car', emoji: '⚡', color: 'from-teal-500 to-emerald-600', badge: 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-400 border-teal-200 dark:border-teal-800/40' },
  cab_xl: { label: 'Cab XL', icon: 'airport_shuttle', emoji: '🚐', color: 'from-purple-600 to-indigo-700', badge: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400 border-purple-200 dark:border-purple-800/40' },
}

export const DEFAULT_PLANS_BY_VEHICLE = [
  { vehicleType: 'bike', label: 'Bike', status: 'active', daily: 35, weekly: 99, monthly: 249, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'auto', label: 'Auto', status: 'active', daily: 49, weekly: 149, monthly: 379, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'cab_ev', label: 'Cab EV', status: 'active', daily: 89, weekly: 249, monthly: 579, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'cab', label: 'Cab', status: 'active', daily: 129, weekly: 329, monthly: 749, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'cab_xl', label: 'Cab XL', status: 'active', daily: 149, weekly: 499, monthly: 999, updatedAt: '2026-09-11T10:00:00.000Z' },
]

export const VEHICLE_THEMES = {
  bike: {
    bg: 'bg-purple-50 dark:bg-purple-950/40',
    border: 'border-purple-200/80 dark:border-purple-800/40',
  },
  auto: {
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    border: 'border-amber-200/80 dark:border-amber-800/40',
  },
  cab_ev: {
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    border: 'border-rose-200/80 dark:border-rose-800/40',
  },
  cab: {
    bg: 'bg-blue-50 dark:bg-blue-950/40',
    border: 'border-blue-200/80 dark:border-blue-800/40',
  },
  cab_xl: {
    bg: 'bg-slate-100 dark:bg-slate-800/60',
    border: 'border-slate-300/80 dark:border-slate-700/60',
  },
}

export function BikeSvg() {
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-xs" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="13" cy="35" r="5.5" fill="#1e293b" />
      <circle cx="13" cy="35" r="3.2" fill="#e2e8f0" />
      <circle cx="35" cy="35" r="5.5" fill="#1e293b" />
      <circle cx="35" cy="35" r="3.2" fill="#e2e8f0" />
      <path d="M13 35h9l4-8h8l3 8" stroke="#f43f5e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 23h9a2 2 0 0 1 2 2v2H20v-2a2 2 0 0 1 2-2z" fill="#0f172a" />
      <path d="M35 35l-4-19" stroke="#f43f5e" strokeWidth="3" strokeLinecap="round" />
      <path d="M28 16h6" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="33" cy="17" r="1.8" fill="#fef08a" />
      <path d="M19 28c3 0 6 3 6 7h-9c0-4 1.5-7 3-7z" fill="#f43f5e" />
    </svg>
  )
}

export function AutoSvg() {
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-xs" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="13" cy="36" r="4.5" fill="#1e293b" />
      <circle cx="13" cy="36" r="2.5" fill="#cbd5e1" />
      <circle cx="35" cy="36" r="4.5" fill="#1e293b" />
      <circle cx="35" cy="36" r="2.5" fill="#cbd5e1" />
      <path d="M9 30v4a2 2 0 0 0 2 2h26a2 2 0 0 0 2-2v-5l-4-7H14l-5 8z" fill="#15803d" />
      <path d="M11 22l3-8a3 3 0 0 1 2.8-2h14.4a3 3 0 0 1 2.8 2l3 8H11z" fill="#eab308" />
      <path d="M14 22l2.5-7h15l2.5 7H14z" fill="#38bdf8" fillOpacity="0.85" />
      <circle cx="9" cy="31" r="1.8" fill="#fef08a" />
    </svg>
  )
}

export function CabEvSvg() {
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-xs" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="13" cy="35" r="5" fill="#1e293b" />
      <circle cx="13" cy="35" r="3" fill="#cbd5e1" />
      <circle cx="35" cy="35" r="5" fill="#1e293b" />
      <circle cx="35" cy="35" r="3" fill="#cbd5e1" />
      <path d="M6 31c0-2 1-3.5 3-4l6-2 5-9a3 3 0 0 1 2.6-1.5h11a3 3 0 0 1 2.7 1.7l4.5 8.8h3.2c2 0 3 1.5 3 3.5v4c0 1.2-.8 2.2-2 2.5H8a2.5 2.5 0 0 1-2-3v-1z" fill="#ef4444" />
      <path d="M21 16.5h6v7h-7l1-7zM29 16.5h4.2l3.3 7H29v-7z" fill="#e0f2fe" />
      <circle cx="24" cy="31" r="3.5" fill="#10b981" />
      <path d="M24.5 29l-1.5 2h1.5l-.5 2 2-2.5h-1.5z" fill="#ffffff" />
      <path d="M41 29h2v2h-2z" fill="#fef08a" />
    </svg>
  )
}

export function CabSvg() {
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-xs" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="13" cy="35" r="5" fill="#1e293b" />
      <circle cx="13" cy="35" r="3" fill="#cbd5e1" />
      <circle cx="35" cy="35" r="5" fill="#1e293b" />
      <circle cx="35" cy="35" r="3" fill="#cbd5e1" />
      <path d="M6 31c0-2 1-3.5 3-4l6-2 5-9a3 3 0 0 1 2.6-1.5h10.8a3 3 0 0 1 2.7 1.7l4.7 8.8h3.2c2 0 3 1.5 3 3.5v4c0 1.2-.8 2.2-2 2.5H8a2.5 2.5 0 0 1-2-3v-1z" fill="#2563eb" />
      <path d="M21 16.5h6v7h-7l1-7zM29 16.5h4.2l3.3 7H29v-7z" fill="#dbeafe" />
      <rect x="23" y="12" width="6" height="2.5" rx="1" fill="#facc15" />
      <path d="M41 29h2v2h-2z" fill="#fef08a" />
    </svg>
  )
}

export function CabXlSvg() {
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8 drop-shadow-xs" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="13" cy="35" r="5.5" fill="#1e293b" />
      <circle cx="13" cy="35" r="3.2" fill="#cbd5e1" />
      <circle cx="35" cy="35" r="5.5" fill="#1e293b" />
      <circle cx="35" cy="35" r="3.2" fill="#cbd5e1" />
      <path d="M5 31c0-2 1-3.5 3-4l5-2 3-10a3 3 0 0 1 2.8-2h17.4a3 3 0 0 1 2.8 2.2l3 9.8h2c2 0 3 1.5 3 3.5v4.5c0 1.2-.8 2-2 2H8a2.5 2.5 0 0 1-2-2.5v-1.5z" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
      <path d="M17 15h6v8h-7.5l1.5-8zM25 15h6v8h-6v-8zM33 15h3.5l2.5 8H33v-8z" fill="#64748b" fillOpacity="0.75" />
      <path d="M16 13h20" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
      <path d="M41 29h2v2h-2z" fill="#fef08a" />
    </svg>
  )
}

export function VehicleGraphic({ vehicleType }) {
  const v = (vehicleType || '').toLowerCase()
  if (v === 'bike') return <BikeSvg />
  if (v === 'auto') return <AutoSvg />
  if (v === 'cab_ev') return <CabEvSvg />
  if (v === 'cab') return <CabSvg />
  if (v === 'cab_xl') return <CabXlSvg />
  return <Icon name="directions_car" size={28} className="text-primary" />
}

export const STATUS_STYLE = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40',
  expired: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200 dark:border-amber-800/40',
  cancelled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700',
  pending: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200 dark:border-blue-800/40',
}

export const PLAN_TYPE_BADGE = {
  daily: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800/40',
  weekly: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200 dark:border-blue-800/40',
  monthly: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400 border-purple-200 dark:border-purple-800/40',
}

export const PLAN_BENEFITS = [
  { icon: 'all_inclusive', label: 'Unlimited Rides', desc: 'Zero limits on completed trips' },
  { icon: 'percent', label: '0% Platform Fee', desc: 'Keep 100% of earned customer fares' },
  { icon: 'support_agent', label: 'Priority Support', desc: 'Direct dedicated 24/7 helpline' },
  { icon: 'stars', label: 'Driver Rewards', desc: 'Bonus incentives on high activity' },
  { icon: 'electric_bolt', label: 'Peak Hour Access', desc: 'Instant matching during peak surge' },
]
