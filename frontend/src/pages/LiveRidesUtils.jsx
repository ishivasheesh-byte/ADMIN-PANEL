export const HEALTH_CONFIG = {
  Healthy: {
    label: 'Healthy',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-500',
    icon: 'check_circle',
  },
  Monitoring: {
    label: 'Monitoring',
    badge: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30',
    dot: 'bg-blue-500',
    icon: 'info',
  },
  'Attention Required': {
    label: 'Attention Required',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 font-semibold',
    dot: 'bg-amber-500',
    icon: 'report_problem',
  },
  Critical: {
    label: 'Critical',
    badge: 'bg-red-500/20 text-red-600 dark:text-red-300 border-red-500/40 font-bold animate-pulse',
    dot: 'bg-red-500',
    icon: 'warning',
  },
}

export function getGpsFreshness(ts) {
  if (!ts) return { label: 'No GPS', class: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-300' }
  const s = (Date.now() - new Date(ts).getTime()) / 1000
  if (s < 15) return { label: 'Fresh (<15s)', class: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' }
  if (s < 30) return { label: 'Aging (15-30s)', class: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30' }
  if (s < 60) return { label: 'Stale (>30s)', class: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' }
  return { label: 'Critical (>60s)', class: 'bg-red-500/20 text-red-600 dark:text-red-300 border-red-500/40 font-bold' }
}

export const STATUS_COLORS = {
  in_progress: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  driver_assigned: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  accepted: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  driver_arriving: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20',
  arrived_pickup: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20',
  waiting_for_otp: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  searching: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20',
  requested: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20',
  completed: 'bg-gray-500/10 text-gray-700 dark:text-gray-400 border-gray-500/20',
  cancelled: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
}

export const SORT_OPTIONS = [
  { value: 'sos_first', label: 'SOS Alerts First' },
  { value: 'newest', label: 'Newest Request' },
  { value: 'oldest', label: 'Oldest Request' },
  { value: 'longest', label: 'Longest Duration' },
  { value: 'highest_fare', label: 'Highest Fare' },
  { value: 'speed', label: 'Highest Speed' },
]

export function timeAgo(ts) {
  if (!ts) return '—'
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}

export function formatDuration(seconds) {
  if (!seconds) return '—'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return m > 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function genderBadge(gender, small = false) {
  if (!gender) return null
  const g = gender.toLowerCase()
  const sz = small ? 'text-[8px] px-1 py-0' : 'text-[9px] px-1.5 py-0.5'
  return g === 'female'
    ? <span className={`${sz} font-bold rounded bg-pink-100 text-pink-700 dark:bg-pink-950/40 dark:text-pink-400 border border-pink-200 dark:border-pink-900`}>♀ F</span>
    : g === 'male'
    ? <span className={`${sz} font-bold rounded bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-900`}>♂ M</span>
    : <span className={`${sz} font-bold rounded bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border border-gray-200 dark:border-gray-700`}>{g}</span>
}

export function checkGenderViolation(driver, customer) {
  if (!driver || !customer) return false
  const dg = (driver.gender || '').toLowerCase()
  const cg = (customer.gender || '').toLowerCase()
  return dg === 'female' && cg !== 'female'
}

export function getStopDuration(ride) {
  if (!ride.location?.timestamp || (ride.status !== 'in_progress')) return null
  const elapsed = (Date.now() - new Date(ride.location.timestamp).getTime()) / 1000
  if (ride.location.speed > 2) return null
  return elapsed
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
