import { useState, useEffect, useMemo, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { customerSubscriptionService } from '../lib/customerSubscriptionService'
import { useToast } from '../contexts/ToastContext'

const VEHICLE_CONFIG = {
  bike: { label: 'Bike', icon: 'directions_bike', emoji: '🛵', color: 'from-emerald-500 to-teal-600', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40' },
  auto: { label: 'Auto', icon: 'electric_rickshaw', emoji: '🛺', color: 'from-amber-500 to-orange-600', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200 dark:border-amber-800/40' },
  cab: { label: 'Cab', icon: 'local_taxi', emoji: '🚕', color: 'from-blue-600 to-indigo-600', badge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200 dark:border-blue-800/40' },
  cab_ev: { label: 'Cab EV', icon: 'electric_car', emoji: '⚡', color: 'from-teal-500 to-emerald-600', badge: 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-400 border-teal-200 dark:border-teal-800/40' },
  cab_xl: { label: 'Cab XL', icon: 'airport_shuttle', emoji: '🚐', color: 'from-purple-600 to-indigo-700', badge: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400 border-purple-200 dark:border-purple-800/40' },
}

const DEFAULT_PLANS_BY_VEHICLE = [
  { vehicleType: 'bike', label: 'Bike', status: 'active', daily: 35, weekly: 99, monthly: 249, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'auto', label: 'Auto', status: 'active', daily: 49, weekly: 149, monthly: 379, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'cab_ev', label: 'Cab EV', status: 'active', daily: 89, weekly: 249, monthly: 579, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'cab', label: 'Cab', status: 'active', daily: 129, weekly: 329, monthly: 749, updatedAt: '2026-09-11T10:00:00.000Z' },
  { vehicleType: 'cab_xl', label: 'Cab XL', status: 'active', daily: 149, weekly: 499, monthly: 999, updatedAt: '2026-09-11T10:00:00.000Z' },
]

const VEHICLE_THEMES = {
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

// ── Custom Scalable Vehicle SVGs matching the uploaded design ──
function BikeSvg() {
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

function AutoSvg() {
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

function CabEvSvg() {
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

function CabSvg() {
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

function CabXlSvg() {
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

function VehicleGraphic({ vehicleType }) {
  const v = (vehicleType || '').toLowerCase()
  if (v === 'bike') return <BikeSvg />
  if (v === 'auto') return <AutoSvg />
  if (v === 'cab_ev') return <CabEvSvg />
  if (v === 'cab') return <CabSvg />
  if (v === 'cab_xl') return <CabXlSvg />
  return <Icon name="directions_car" size={28} className="text-primary" />
}

const STATUS_STYLE = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40',
  expired: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200 dark:border-amber-800/40',
  cancelled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700',
  pending: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200 dark:border-blue-800/40',
}

const PLAN_TYPE_BADGE = {
  daily: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800/40',
  weekly: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200 dark:border-blue-800/40',
  monthly: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400 border-purple-200 dark:border-purple-800/40',
}

const PLAN_BENEFITS = [
  { icon: 'all_inclusive', label: 'Unlimited Rides', desc: 'Zero limits on completed trips' },
  { icon: 'percent', label: '0% Platform Fee', desc: 'Keep 100% of earned customer fares' },
  { icon: 'support_agent', label: 'Priority Support', desc: 'Direct dedicated 24/7 helpline' },
  { icon: 'stars', label: 'Driver Rewards', desc: 'Bonus incentives on high activity' },
  { icon: 'electric_bolt', label: 'Peak Hour Access', desc: 'Instant matching during peak surge' },
]

export default function Subscriptions() {
  const [subscriptions, setSubscriptions] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [plansLoading, setPlansLoading] = useState(true)
  const [rawPlanCatalog, setRawPlanCatalog] = useState([])

  // View Mode: 'cards' (Design 2: Hero Banner + Plan Cards) vs 'table' (Design 4: Full Width Table Style)
  const [viewMode, setViewMode] = useState('cards')

  // Filters for All Subscriptions table
  const [filter, setFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })

  // Filters for Plan Management section
  const [planSearch, setPlanSearch] = useState('')
  const [planVehicleFilter, setPlanVehicleFilter] = useState('all')
  const [planStatusFilter, setPlanStatusFilter] = useState('all')

  // Notification Toast & Info Tooltip
  const [toast, setToast] = useState(null)
  const [infoCard, setInfoCard] = useState(null)

  // Edit Plan Modal State
  const [editPlanModal, setEditPlanModal] = useState({
    open: false,
    vehicleType: '',
    label: '',
    status: 'active',
    dailyPrice: '',
    weeklyPrice: '',
    monthlyPrice: '',
    errors: {},
    saving: false,
  })

  // Create Plan Modal State
  const [createPlanModal, setCreatePlanModal] = useState({
    open: false,
    vehicleType: '',
    label: '',
    status: 'active',
    dailyPrice: '',
    weeklyPrice: '',
    monthlyPrice: '',
    errors: {},
    saving: false,
  })

  // Create Subscription (Driver Assignment) Modal
  const [showBuyModal, setShowBuyModal] = useState(false)
  const [drivers, setDrivers] = useState([])
  const [driverSearch, setDriverSearch] = useState('')
  const [selectedDriver, setSelectedDriver] = useState(null)
  const [selectedVehicle, setSelectedVehicle] = useState('')
  const [selectedPlan, setSelectedPlan] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('wallet')
  const [processing, setProcessing] = useState(false)
  const [step, setStep] = useState(1)
  const { addToast } = useToast()
  const [activeSegment, setActiveSegment] = useState('driver') // 'driver' | 'customer'
  const [customerPlans, setCustomerPlans] = useState(() => customerSubscriptionService.getPlans())
  const [customerSubscribers, setCustomerSubscribers] = useState(() => customerSubscriptionService.getSubscribers())
  const [customerStats, setCustomerStats] = useState(() => customerSubscriptionService.getStats())
  const [editCustomerPlanModal, setEditCustomerPlanModal] = useState({
    open: false,
    plan: null,
    price: '',
    status: 'active',
    discountBadge: '',
    saving: false,
  })

  const handleSaveCustomerPlan = (e) => {
    e.preventDefault()
    if (!editCustomerPlanModal.plan) return
    const updated = customerSubscriptionService.updatePlan(editCustomerPlanModal.plan.id, {
      price: Number(editCustomerPlanModal.price) || editCustomerPlanModal.plan.price,
      status: editCustomerPlanModal.status,
      discountBadge: editCustomerPlanModal.discountBadge.trim() || editCustomerPlanModal.plan.discountBadge,
    })
    setCustomerPlans(customerSubscriptionService.getPlans())
    setCustomerStats(customerSubscriptionService.getStats())
    setEditCustomerPlanModal({ open: false, plan: null, price: '', status: 'active', discountBadge: '', saving: false })
    addToast({
      type: 'subscription_purchased',
      title: 'Customer Pass Updated',
      message: `Configuration saved for "${updated.title}" (Pilot Abstraction).`,
    })
  }

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }, [])

  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`

  const formatDate = (dateStr) => {
    if (!dateStr) return '11 Sep 2026'
    try {
      const d = new Date(dateStr)
      if (isNaN(d.getTime())) return '11 Sep 2026'
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    } catch {
      return '11 Sep 2026'
    }
  }

  const formatExpiry = (date) => {
    const d = new Date(date)
    const now = new Date()
    const diffMs = d - now
    if (diffMs < 0) return { text: 'Expired', color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/40' }
    const hours = Math.floor(diffMs / 3600000)
    if (hours < 24) return { text: `${hours}h left`, color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/40' }
    const days = Math.floor(hours / 24)
    return { text: `${days}d left`, color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/40' }
  }

  // ── Fetch Dynamic Plans Catalog ──────────────────────────────
  const fetchPlans = async () => {
    setPlansLoading(true)
    try {
      const { data } = await api.get('/subscriptions/plans')
      if (data.success && Array.isArray(data.data)) {
        setRawPlanCatalog(data.data)
      }
    } catch (err) {
      console.warn('Failed to fetch dynamic plans catalog, using defaults:', err)
    } finally {
      setPlansLoading(false)
    }
  }

  // ── Fetch Subscriptions Table ─────────────────────────────────
  const fetchSubscriptions = async (page = 1) => {
    setLoading(true)
    try {
      const params = { page, limit: 15 }
      if (filter !== 'all') params.status = filter
      if (vehicleFilter) params.vehicleType = vehicleFilter
      const { data } = await api.get('/subscriptions', { params })
      if (data.success) {
        setSubscriptions(data.data || [])
        setPagination(data.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
      }
    } catch (err) {
      console.error('Failed to fetch subscriptions:', err)
    } finally {
      setLoading(false)
    }
  }

  // ── Fetch KPI Stats ───────────────────────────────────────────
  const fetchStats = async () => {
    try {
      const { data } = await api.get('/subscriptions/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }

  // ── Fetch Drivers for Assignment ──────────────────────────────
  const fetchDrivers = async () => {
    try {
      const { data } = await api.get('/drivers', { params: { limit: 100 } })
      if (data.success) setDrivers(data.data || [])
    } catch {}
  }

  useEffect(() => {
    fetchStats()
    fetchPlans()
  }, [])

  useEffect(() => {
    fetchSubscriptions(1)
  }, [filter, vehicleFilter])

  // ── Transform Flat Catalog into Grouped Vehicle Plans ────────
  const plansByVehicle = useMemo(() => {
    if (!rawPlanCatalog || rawPlanCatalog.length === 0) {
      return DEFAULT_PLANS_BY_VEHICLE
    }

    const map = new Map()
    for (const item of rawPlanCatalog) {
      const vKey = item.vehicleType
      if (!map.has(vKey)) {
        const config = VEHICLE_CONFIG[vKey]
        map.set(vKey, {
          vehicleType: vKey,
          label: config?.label || item.label?.split(' - ')?.[0] || vKey.replace(/_/g, ' ').toUpperCase(),
          status: item.status || 'active',
          updatedAt: item.updatedAt || null,
          daily: 0,
          weekly: 0,
          monthly: 0,
        })
      }
      const group = map.get(vKey)
      if (item.planType === 'daily') group.daily = item.price
      if (item.planType === 'weekly') group.weekly = item.price
      if (item.planType === 'monthly') group.monthly = item.price
      if (item.status === 'inactive') group.status = 'inactive'
      if (item.updatedAt && (!group.updatedAt || new Date(item.updatedAt) > new Date(group.updatedAt))) {
        group.updatedAt = item.updatedAt
      }
    }

    // Ensure default vehicles always appear even if catalog is sparse
    for (const def of DEFAULT_PLANS_BY_VEHICLE) {
      if (!map.has(def.vehicleType)) {
        map.set(def.vehicleType, def)
      }
    }

    return Array.from(map.values())
  }, [rawPlanCatalog])

  // Filtered Plan Cards for UI
  const filteredPlans = useMemo(() => {
    return plansByVehicle.filter((p) => {
      if (planVehicleFilter !== 'all' && p.vehicleType !== planVehicleFilter) return false
      if (planStatusFilter !== 'all' && p.status !== planStatusFilter) return false
      if (planSearch.trim()) {
        const q = planSearch.toLowerCase().trim()
        const label = (p.label || '').toLowerCase()
        const vType = (p.vehicleType || '').toLowerCase()
        if (!label.includes(q) && !vType.includes(q)) return false
      }
      return true
    })
  }, [plansByVehicle, planVehicleFilter, planStatusFilter, planSearch])

  // Filtered Subscriptions (Frontend search by driver name/phone/city)
  const filteredSubs = useMemo(() => {
    if (!searchQuery) return subscriptions
    const q = searchQuery.toLowerCase()
    return subscriptions.filter(
      (s) =>
        s.driver?.name?.toLowerCase().includes(q) ||
        s.driver?.phone?.includes(q) ||
        s.driver?.city?.toLowerCase().includes(q)
    )
  }, [subscriptions, searchQuery])

  // Filtered Drivers for Modal Selection
  const filteredDrivers = useMemo(() => {
    if (!driverSearch) return drivers
    const q = driverSearch.toLowerCase()
    return drivers.filter(
      (d) =>
        d.name?.toLowerCase().includes(q) ||
        d.phone?.includes(q) ||
        d.city?.toLowerCase().includes(q)
    )
  }, [drivers, driverSearch])

  // Selected plan pricing for the driver assignment wizard
  const selectedPlanPrice = useMemo(() => {
    if (!selectedVehicle || !selectedPlan) return 0
    const vehicle = plansByVehicle.find((v) => v.vehicleType === selectedVehicle)
    if (!vehicle) return 0
    return vehicle[selectedPlan] || 0
  }, [selectedVehicle, selectedPlan, plansByVehicle])

  // ── Open Edit Plan Modal ──────────────────────────────────────
  const handleOpenEditPlan = (plan) => {
    setEditPlanModal({
      open: true,
      vehicleType: plan.vehicleType,
      label: plan.label || plan.vehicleType.replace(/_/g, ' ').toUpperCase(),
      status: plan.status || 'active',
      dailyPrice: String(plan.daily ?? ''),
      weeklyPrice: String(plan.weekly ?? ''),
      monthlyPrice: String(plan.monthly ?? ''),
      errors: {},
      saving: false,
    })
  }

  // ── Save Plan Changes (PUT) ──────────────────────────────────
  const handleSavePlanEdit = async (e) => {
    e.preventDefault()
    const errors = {}
    const daily = parseFloat(editPlanModal.dailyPrice)
    const weekly = parseFloat(editPlanModal.weeklyPrice)
    const monthly = parseFloat(editPlanModal.monthlyPrice)

    if (isNaN(daily) || daily < 0) errors.dailyPrice = 'Enter a valid price ≥ 0'
    if (isNaN(weekly) || weekly < 0) errors.weeklyPrice = 'Enter a valid price ≥ 0'
    if (isNaN(monthly) || monthly < 0) errors.monthlyPrice = 'Enter a valid price ≥ 0'

    if (Object.keys(errors).length > 0) {
      setEditPlanModal((prev) => ({ ...prev, errors }))
      return
    }

    setEditPlanModal((prev) => ({ ...prev, saving: true, errors: {} }))

    try {
      const { data } = await api.put(`/subscriptions/plans/${editPlanModal.vehicleType}`, {
        dailyPrice: daily,
        weeklyPrice: weekly,
        monthlyPrice: monthly,
        status: editPlanModal.status,
        label: editPlanModal.label.trim(),
      })

      if (data.success) {
        showToast(`Subscription plan for ${editPlanModal.label} updated successfully!`)
        setEditPlanModal({ open: false, vehicleType: '', label: '', status: 'active', dailyPrice: '', weeklyPrice: '', monthlyPrice: '', errors: {}, saving: false })
        await fetchPlans()
      } else {
        throw new Error(data.message || 'Failed to update plan')
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to update plan'
      setEditPlanModal((prev) => ({
        ...prev,
        saving: false,
        errors: { submit: msg },
      }))
      showToast(msg, 'error')
    }
  }

  // ── Create New Plan (POST) ───────────────────────────────────
  const handleSaveCreatePlan = async (e) => {
    e.preventDefault()
    const errors = {}
    const vType = createPlanModal.vehicleType.trim().toLowerCase().replace(/\s+/g, '_')
    const label = createPlanModal.label.trim()
    const daily = parseFloat(createPlanModal.dailyPrice)
    const weekly = parseFloat(createPlanModal.weeklyPrice)
    const monthly = parseFloat(createPlanModal.monthlyPrice)

    if (!vType) errors.vehicleType = 'Vehicle category identifier is required'
    if (!label) errors.label = 'Display label is required'
    if (isNaN(daily) || daily < 0) errors.dailyPrice = 'Enter a valid price ≥ 0'
    if (isNaN(weekly) || weekly < 0) errors.weeklyPrice = 'Enter a valid price ≥ 0'
    if (isNaN(monthly) || monthly < 0) errors.monthlyPrice = 'Enter a valid price ≥ 0'

    if (Object.keys(errors).length > 0) {
      setCreatePlanModal((prev) => ({ ...prev, errors }))
      return
    }

    setCreatePlanModal((prev) => ({ ...prev, saving: true, errors: {} }))

    try {
      const { data } = await api.post('/subscriptions/plans', {
        vehicleType: vType,
        label,
        dailyPrice: daily,
        weeklyPrice: weekly,
        monthlyPrice: monthly,
        status: createPlanModal.status,
      })

      if (data.success) {
        showToast(`Subscription plan for ${label} created successfully!`)
        setCreatePlanModal({ open: false, vehicleType: '', label: '', status: 'active', dailyPrice: '', weeklyPrice: '', monthlyPrice: '', errors: {}, saving: false })
        await fetchPlans()
      } else {
        throw new Error(data.message || 'Failed to create plan')
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to create plan'
      setCreatePlanModal((prev) => ({
        ...prev,
        saving: false,
        errors: { submit: msg },
      }))
      showToast(msg, 'error')
    }
  }

  // ── Driver Assignment Wizard Handlers ────────────────────────
  const openBuyModal = () => {
    setStep(1)
    setSelectedDriver(null)
    setSelectedVehicle(plansByVehicle[0]?.vehicleType || 'cab')
    setSelectedPlan('daily')
    setPaymentMethod('wallet')
    setDriverSearch('')
    setShowBuyModal(true)
    fetchDrivers()
  }

  const handleProceedToConfirm = () => {
    if (!selectedDriver || !selectedVehicle || !selectedPlan) {
      showToast('Please select driver, vehicle category and plan type', 'error')
      return
    }
    setStep(2)
  }

  const handleCreateSubscription = async () => {
    if (!selectedDriver || !selectedVehicle || !selectedPlan) return
    setProcessing(true)

    try {
      const { data } = await api.post('/subscriptions', {
        driverId: selectedDriver.id,
        vehicleType: selectedVehicle,
        planType: selectedPlan,
        paymentMethod,
      })

      if (data.success) {
        setStep(3)
        showToast('Subscription assigned successfully!')
        fetchSubscriptions(1)
        fetchStats()
        setTimeout(() => {
          setShowBuyModal(false)
          setStep(1)
        }, 2200)
      } else {
        throw new Error(data.message)
      }
    } catch (err) {
      showToast(err.response?.data?.message || err.message || 'Failed to create subscription', 'error')
      setStep(2)
    } finally {
      setProcessing(false)
    }
  }

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-[80] px-5 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-bold transition-all border ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-500 shadow-rose-950/20'
              : 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-950/20'
          }`}
        >
          <Icon name={toast.type === 'error' ? 'error' : 'check_circle'} size={18} />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* ── Breadcrumb ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <Icon name="folder_open" size={16} className="text-slate-400 dark:text-slate-500" />
        <span className="hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer">Finance</span>
        <span className="text-slate-400 dark:text-slate-600">&gt;</span>
        <span className="text-slate-900 dark:text-white font-bold">Subscriptions</span>
      </div>

      {/* ── Design 2: Hero Banner (Canonical Torkk Dark Brand Gradient) ──── */}
      <div
        className="relative overflow-hidden rounded-2xl sm:rounded-3xl p-6 sm:p-8 lg:p-9 shadow-xl border border-slate-800 text-white"
        style={{
          background: 'linear-gradient(135deg, #0b112c 0%, #201754 50%, #1d4ed8 100%)',
        }}
      >
        {/* Ambient brand glow accents */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 right-10 w-80 h-80 bg-purple-500/25 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left details */}
          <div className="max-w-2xl space-y-3">
            {/* Subscription Icon Badge */}
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-sm">
              <Icon name="card_membership" size={22} className="text-white" />
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight">
              Subscription Plans
            </h1>
            <p className="text-xs sm:text-sm text-purple-100/90 font-medium leading-relaxed max-w-xl">
              Keep your drivers active with the right plan. Manage pricing, renewals and track subscription status all in one place.
            </p>

            {/* Feature Highlights Row */}
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-2 text-xs font-semibold text-white/95">
              <div className="flex items-center gap-1.5">
                <Icon name="schedule" size={16} className="text-blue-300" />
                <span>Flexible Plans</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Icon name="tune" size={16} className="text-blue-300" />
                <span>Easy Management</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Icon name="bolt" size={16} className="text-blue-300" />
                <span>Real-time Status</span>
              </div>
            </div>
          </div>

          {/* Right Action + 3D Pass Graphic */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-6 shrink-0">
            {activeSegment === 'driver' && (
              <button
                type="button"
                onClick={openBuyModal}
                className="flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-900 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg transition-all hover:scale-[1.02] active:scale-[0.99] cursor-pointer"
              >
                <Icon name="add" size={18} className="text-slate-900 font-bold" />
                <span>Create Subscription</span>
              </button>
            )}

            {/* 3D Glass Pass Graphic */}
            <div className="relative shrink-0 hidden sm:block">
              {/* Floating translucent pass card */}
              <div className="relative w-56 sm:w-64 h-32 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md rounded-2xl p-4 shadow-2xl border border-white/70 dark:border-slate-700/60 flex flex-col justify-between select-none">
                {/* Floating Checkmark Badge */}
                <div className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-[#1d4ed8] text-white flex items-center justify-center shadow-lg ring-4 ring-[#0b112c]/60">
                  <Icon name="check" size={18} className="text-white font-black" />
                </div>

                {/* Card Top */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="brand-gradient w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-soft">
                      <Icon name="directions_car" size={18} />
                    </div>
                    <div>
                      <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-500 dark:text-slate-400 block">TORKK PASS</span>
                      <span className="text-xs font-black text-slate-900 dark:text-white block leading-none">DRIVER FLEET</span>
                    </div>
                  </div>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">ACTIVE</span>
                </div>

                {/* Card Chip & Placeholder Bars */}
                <div className="flex items-center justify-between pt-1">
                  <div className="w-7 h-5 rounded bg-gradient-to-tr from-amber-300 via-amber-200 to-yellow-400 border border-amber-300/60 shadow-2xs" />
                  <div className="flex gap-1">
                    <div className="w-10 h-1.5 rounded-full bg-blue-300/70 dark:bg-blue-600/70" />
                    <div className="w-14 h-1.5 rounded-full bg-purple-200/70 dark:bg-purple-600/70" />
                  </div>
                </div>

                {/* Card Bottom */}
                <div className="flex items-center justify-between text-[9px] font-semibold text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                  <span>● ZERO COMMISSION</span>
                  <span className="font-mono text-primary dark:text-purple-400 font-bold">VERIFIED</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── KPI Stat Cards (4 Cards with circular icons + site app-card design) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            key: 'active',
            label: 'Active Subscriptions',
            value: stats?.active || 0,
            sub: 'Commission-free drivers',
            icon: 'check_circle',
            iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40',
            info: 'Total drivers currently possessing an active subscription plan. Platform commission fee is 0% during active validity.',
          },
          {
            key: 'expired',
            label: 'Expired',
            value: stats?.expired || 0,
            sub: 'Pending renewal access',
            icon: 'schedule',
            iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/40',
            info: 'Subscriptions that reached their validity expiration date. These drivers transition back to standard commission rates.',
          },
          {
            key: 'revenue',
            label: 'Total Revenue',
            value: fmt(stats?.totalRevenue),
            sub: 'Gross subscription fees',
            icon: 'payments',
            iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/40',
            info: 'Cumulative gross revenue earned across all purchased driver subscription plans (active and expired).',
          },
          {
            key: 'cancelled',
            label: 'Cancelled',
            value: stats?.cancelled || 0,
            sub: 'Cancelled access',
            icon: 'cancel',
            iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/40',
            info: 'Subscriptions terminated manually by an administrator or customer support dispute resolution.',
          },
        ].map((card) => (
          <div
            key={card.key}
            onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}
            className="app-card app-card-interactive p-4 sm:p-5 relative flex flex-col justify-between cursor-pointer"
          >
            <div className="flex items-start justify-between">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${card.iconBg}`}>
                <Icon name={card.icon} size={20} />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setInfoCard(infoCard === card.key ? null : card.key)
                }}
                className="w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-[11px] font-bold flex items-center justify-center transition-colors"
                title="View metric details"
              >
                i
              </button>
            </div>
            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{card.label}</p>
              <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{card.value}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">{card.sub}</p>
            </div>

            {infoCard === card.key && (
              <div
                className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                onClick={(e) => e.stopPropagation()}
              >
                {card.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ── Segment Selector: Driver Fleet vs Customer Commute ─────────── */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setActiveSegment('driver')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            activeSegment === 'driver'
              ? 'brand-gradient text-white shadow-soft brand-glow'
              : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
          }`}
        >
          <Icon name="local_taxi" size={17} className={activeSegment === 'driver' ? 'text-white' : 'text-slate-400'} />
          <span>Driver Fleet Passes</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
            activeSegment === 'driver' ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30' : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
          }`}>
            Live API
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSegment('customer')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            activeSegment === 'customer'
              ? 'brand-gradient text-white shadow-soft brand-glow'
              : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
          }`}
        >
          <Icon name="person" size={17} className={activeSegment === 'customer' ? 'text-white' : 'text-slate-400'} />
          <span>Customer Commute Passes</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 font-bold border border-amber-200/60 dark:border-amber-800/40">
            Pilot / Rollout
          </span>
        </button>
      </div>

      {/* ── Driver Fleet Segment View ──────────────────────────────────── */}
      {activeSegment === 'driver' && (
        <>
          {/* Section: Available Driver Plans Header + Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">Available Driver Plans</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Choose from different vehicle categories and manage your subscriptions.</p>
            </div>

            {/* Filter controls & View Switcher */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search */}
              <div className="relative">
                <Icon name="search" size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={planSearch}
                  onChange={(e) => setPlanSearch(e.target.value)}
                  placeholder="Search plans..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 placeholder-slate-400 w-44 sm:w-48 shadow-2xs"
                />
              </div>

              {/* Vehicle Type Filter */}
              <select
                value={planVehicleFilter}
                onChange={(e) => setPlanVehicleFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-700 dark:text-slate-300 font-semibold shadow-2xs"
              >
                <option value="all">All Vehicles</option>
                {plansByVehicle.map((v) => (
                  <option key={v.vehicleType} value={v.vehicleType}>
                    {v.label}
                  </option>
                ))}
              </select>

              {/* Status Filter */}
              <select
                value={planStatusFilter}
                onChange={(e) => setPlanStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-700 dark:text-slate-300 font-semibold shadow-2xs"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>

              {/* View Switcher: Cards View (Design 2) vs Table View (Design 4) */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs">
                <button
                  type="button"
                  title="Card View (Design 2)"
                  onClick={() => setViewMode('cards')}
                  className={`p-1.5 rounded-lg transition-all ${
                    viewMode === 'cards' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon name="grid_view" size={16} />
                </button>
                <button
                  type="button"
                  title="Table View (Design 4)"
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg transition-all ${
                    viewMode === 'table' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon name="table_rows" size={16} />
                </button>
              </div>

              {/* Create Plan Button */}
              <button
                onClick={() =>
                  setCreatePlanModal({
                    open: true,
                    vehicleType: '',
                    label: '',
                    status: 'active',
                    dailyPrice: '',
                    weeklyPrice: '',
                    monthlyPrice: '',
                    errors: {},
                    saving: false,
                  })
                }
                className="flex items-center gap-1.5 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/40 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
              >
                <Icon name="add" size={15} />
                <span>Create Plan</span>
              </button>
            </div>
          </div>

          {/* ── Plans Display: Cards (Design 2) or Table (Design 4) ─────── */}
          {plansLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-bold">Loading plans catalog...</span>
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="py-10 text-center text-slate-400 app-card border-dashed">
              <Icon name="search_off" size={28} className="mx-auto mb-1 text-slate-300 dark:text-slate-600" />
              <p className="text-xs font-bold">No subscription plans matching your filter</p>
            </div>
          ) : viewMode === 'cards' ? (
            /* Design 2: Plan Cards Grid with Site-Wide Gradient on Action Button */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
              {filteredPlans.map((plan) => {
                const vKey = plan.vehicleType
                const theme = VEHICLE_THEMES[vKey] || { bg: 'bg-slate-100 dark:bg-slate-800', border: 'border-slate-200 dark:border-slate-700' }
                const isActive = plan.status !== 'inactive'

                return (
                  <div
                    key={plan.vehicleType}
                    className="app-card p-4 sm:p-5 flex flex-col justify-between hover:shadow-card-hover transition-all"
                  >
                    {/* Top: Icon + Name + Status */}
                    <div>
                      <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${theme.bg} ${theme.border} border shrink-0`}>
                            <VehicleGraphic vehicleType={plan.vehicleType} />
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                            {plan.label}
                          </h4>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      {/* Pricing Tiers Table */}
                      <div className="py-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">DAILY</span>
                          <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm tabular-nums">{fmt(plan.daily)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">WEEKLY</span>
                          <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm tabular-nums">{fmt(plan.weekly)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">MONTHLY</span>
                          <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm tabular-nums">{fmt(plan.monthly)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Footer Button: Edit Plan (Uses Canonical Torkk Brand Gradient) */}
                    <div className="pt-2">
                      <button
                        onClick={() => handleOpenEditPlan(plan)}
                        className="brand-gradient hover:opacity-95 text-white w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all shadow-soft brand-glow cursor-pointer"
                      >
                        <Icon name="edit" size={15} />
                        <span>Edit Plan</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            /* Design 4: Full Width Table Style */
            <div className="app-card overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Driver Subscription Plans</h3>
                  <p className="text-xs text-slate-400 font-medium">View and manage all vehicle subscription tiers.</p>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">Showing {filteredPlans.length} categories</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-5 py-3">Plan Name</th>
                      <th className="px-5 py-3">Vehicle Type</th>
                      <th className="px-5 py-3">Daily Price</th>
                      <th className="px-5 py-3">Weekly Price</th>
                      <th className="px-5 py-3">Monthly Price</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Last Updated</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredPlans.map((plan) => {
                      const vKey = plan.vehicleType
                      const theme = VEHICLE_THEMES[vKey] || { bg: 'bg-slate-100 dark:bg-slate-800', border: 'border-slate-200 dark:border-slate-700' }
                      const isActive = plan.status !== 'inactive'

                      return (
                        <tr key={plan.vehicleType} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${theme.bg} ${theme.border} border shrink-0`}>
                                <VehicleGraphic vehicleType={plan.vehicleType} />
                              </div>
                              <span className="font-bold text-slate-900 dark:text-white">{plan.label}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400 font-medium capitalize">
                            {plan.label}
                          </td>
                          <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white tabular-nums">
                            {fmt(plan.daily)}
                          </td>
                          <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white tabular-nums">
                            {fmt(plan.weekly)}
                          </td>
                          <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white tabular-nums">
                            {fmt(plan.monthly)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40'
                                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400 font-medium">
                            {formatDate(plan.updatedAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              onClick={() => handleOpenEditPlan(plan)}
                              className="brand-gradient hover:opacity-95 text-white px-3 py-1.5 rounded-lg font-bold text-xs transition-all shadow-2xs"
                            >
                              Edit Plan
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Driver Plan Benefits Banner (Torkk Dark Gradient) ──────────── */}
          <div
            className="p-5 sm:p-6 rounded-2xl shadow-soft border border-slate-800 text-white"
            style={{
              background: 'linear-gradient(135deg, #0b112c 0%, #201754 50%, #1d4ed8 100%)',
            }}
          >
            <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
              <div className="flex items-center gap-2">
                <Icon name="verified" size={20} className="text-amber-400" />
                <h3 className="text-xs sm:text-sm font-black tracking-wide text-white uppercase">Driver Plan Benefits</h3>
              </div>
              <span className="text-[10px] font-bold bg-white/10 text-white/90 px-2 py-0.5 rounded-full">Included in all plans</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {PLAN_BENEFITS.map((b, i) => (
                <div key={i} className="flex items-start gap-2 bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
                    <Icon name={b.icon} size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{b.label}</p>
                    <p className="text-[10px] text-slate-300 leading-tight">{b.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Enrolled Driver Subscriptions Table ─────────────────────────── */}
          <section className="app-card overflow-hidden space-y-0">
            {/* Table Header & Controls */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Driver Subscriptions</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">History and active status of all enrolled drivers.</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Search */}
                <div className="relative">
                  <Icon name="search" size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search driver by name, phone..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 placeholder-slate-400 w-44 sm:w-56 shadow-2xs"
                  />
                </div>

                {/* Vehicle Filter */}
                <select
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-700 dark:text-slate-300 font-semibold shadow-2xs"
                >
                  <option value="">All Vehicles</option>
                  {plansByVehicle.map((v) => (
                    <option key={v.vehicleType} value={v.vehicleType}>
                      {v.label}
                    </option>
                  ))}
                </select>

                {/* Status Tabs */}
                <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs">
                  {['all', 'active', 'expired', 'cancelled'].map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold capitalize transition-all ${
                        filter === f ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Table Body */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-bold">Loading subscriptions...</span>
                </div>
              ) : filteredSubs.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Icon name="inbox" size={32} className="text-slate-300 dark:text-slate-600 mx-auto mb-1" />
                  <p className="text-xs font-bold">No driver subscriptions found matching your query</p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                      <th className="px-5 py-3">Driver</th>
                      <th className="px-5 py-3">Vehicle</th>
                      <th className="px-5 py-3">Plan</th>
                      <th className="px-5 py-3">Price</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Expiry</th>
                      <th className="px-5 py-3">Auto-Renew</th>
                      <th className="px-5 py-3">Start Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[13.5px]">
                    {filteredSubs.map((s) => {
                      const expiry = formatExpiry(s.expiryDate)
                      const vCfg = VEHICLE_CONFIG[s.vehicleType] || {
                        badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
                      }

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="brand-gradient w-8 h-8 rounded-full text-white font-black text-[11px] flex items-center justify-center shadow-2xs">
                                {s.driver?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'D'}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 dark:text-white">{s.driver?.name || 'Unknown Driver'}</p>
                                <p className="text-[10px] text-slate-400">{s.driver?.phone || '—'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${vCfg.badge}`}>
                              {s.vehicleType?.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${PLAN_TYPE_BADGE[s.planType] || 'bg-slate-100 text-slate-600'}`}>
                              {s.planType}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white tabular-nums">{fmt(s.price)}</td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${STATUS_STYLE[s.status] || 'bg-slate-100 text-slate-600'}`}>
                              {s.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${expiry.color}`}>
                              {expiry.text}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            {s.autoRenew ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                                <Icon name="check_circle" size={15} /> Yes
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium text-[11px]">No</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400 font-medium">
                            {new Date(s.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Table Footer & Pagination */}
            <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Showing {filteredSubs.length} of {pagination.total.toLocaleString()} subscriptions
              </span>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(pagination.totalPages, 5) }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    onClick={() => fetchSubscriptions(p)}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                      pagination.page === p
                        ? 'brand-gradient text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {/* ── Customer Passes View (Pilot Abstraction) ───────────────────── */}
      {activeSegment === 'customer' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-300 flex items-start gap-3">
            <Icon name="science" size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold">Pilot Feature — Client-Side Abstraction</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Customer Commute Passes are configured here for pilot modeling and UX validation. These passes are safely stored in browser persistence and do not modify production PostgreSQL tables.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="app-card p-4 sm:p-5 border-l-4 border-l-emerald-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800/40">
                  <Icon name="group" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">Pilot</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Active Pilot Riders</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{customerStats.activeSubscribers}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Commuters enrolled in pilot passes</p>
            </div>

            <div className="app-card p-4 sm:p-5 border-l-4 border-l-blue-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400 border-blue-100 dark:border-blue-800/40">
                  <Icon name="savings" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">Estimated</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Rider Savings</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{fmt(customerStats.totalSavings)}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Discounts delivered to commuters</p>
            </div>

            <div className="app-card p-4 sm:p-5 border-l-4 border-l-purple-600">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-100 dark:border-purple-800/40">
                  <Icon name="payments" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300">Revenue</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Gross Pilot Fees</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{fmt(customerStats.totalRevenue)}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Direct pass purchase revenue</p>
            </div>

            <div className="app-card p-4 sm:p-5 border-l-4 border-l-teal-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400 border-teal-100 dark:border-teal-800/40">
                  <Icon name="speed" size={18} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">Engagement</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Avg Utilization</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5 tabular-nums">{customerStats.avgUtilization}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Trips completed with active pass</p>
            </div>
          </div>

          <section className="app-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">Customer Commute Passes</h2>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                  Configurable customer subscription products designed for commuter loyalty and surge protection.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {customerPlans.map((cp) => (
                <div
                  key={cp.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 p-5 flex flex-col justify-between hover:shadow-card-hover transition-all space-y-4 relative"
                >
                  {cp.popular && (
                    <span className="brand-gradient absolute -top-2.5 right-4 text-[10px] font-bold px-2.5 py-0.5 rounded-full text-white shadow-soft uppercase tracking-wider">
                      Most Popular
                    </span>
                  )}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 dark:text-white text-sm">{cp.title}</h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{cp.target}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40">
                        {cp.discountBadge}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white font-mono">₹{cp.price}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium capitalize">/ {cp.billingCycle}</span>
                      </div>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">Est. Savings: {cp.savingsEst}</p>
                    </div>

                    <ul className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11.5px] text-slate-600 dark:text-slate-300">
                      {cp.benefits.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 leading-snug">
                          <Icon name="check" size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      cp.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}>
                      {cp.status === 'active' ? 'Active Pilot' : 'Paused'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditCustomerPlanModal({
                        open: true,
                        plan: cp,
                        price: cp.price,
                        status: cp.status,
                        discountBadge: cp.discountBadge,
                        saving: false,
                      })}
                      className="brand-gradient-text text-xs font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="edit" size={14} />
                      <span>Configure</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="app-card p-5 sm:p-6 space-y-4 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Enrolled Pilot Subscribers</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Commuters currently holding an active or historical pilot pass.</p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-850">
                Pilot Testing Set ({customerSubscribers.length} records)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-200/60 dark:border-slate-700 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-4 py-3">Pass ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Pass Plan</th>
                    <th className="px-4 py-3">Validity</th>
                    <th className="px-4 py-3">Auto-Renew</th>
                    <th className="px-4 py-3 text-right">Rides Saved</th>
                    <th className="px-4 py-3 text-right">Total Savings</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {customerSubscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">{sub.id}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">{sub.customerName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{sub.phone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{sub.planTitle}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">₹{sub.price} / {sub.billingCycle}</p>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        {sub.validFrom} → {sub.validUntil}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          sub.autoRenew ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {sub.autoRenew ? 'ON' : 'OFF'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">{sub.ridesSaved}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">₹{sub.totalSavings}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          sub.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200'
                        }`}>
                          {sub.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          EDIT PLAN MODAL
      ═══════════════════════════════════════════════════════════════ */}
      {editPlanModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => !editPlanModal.saving && setEditPlanModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="brand-gradient w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-soft">
                  <Icon name="edit" size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Edit Subscription Plan</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Update pricing and availability for this plan.</p>
                </div>
              </div>
              <button
                onClick={() => setEditPlanModal((prev) => ({ ...prev, open: false }))}
                disabled={editPlanModal.saving}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSavePlanEdit} className="p-5 space-y-4">
              {editPlanModal.errors.submit && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {editPlanModal.errors.submit}
                </div>
              )}

              {/* Vehicle Category & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                    Vehicle Category
                  </label>
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 uppercase flex items-center gap-2">
                    <VehicleGraphic vehicleType={editPlanModal.vehicleType} />
                    <span>{editPlanModal.label}</span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                    Plan Status
                  </label>
                  <select
                    value={editPlanModal.status}
                    onChange={(e) => setEditPlanModal((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-bold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Display Label */}
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                  Plan Display Label
                </label>
                <input
                  type="text"
                  value={editPlanModal.label}
                  onChange={(e) => setEditPlanModal((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="e.g. Cab Standard"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-medium"
                />
              </div>

              {/* Pricing Grid */}
              <div className="p-3 bg-slate-50/70 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <p className="text-[11px] font-bold uppercase text-primary dark:text-purple-300 tracking-wider">Plan Pricing Tiers</p>

                <div className="grid grid-cols-3 gap-2.5">
                  {/* Daily */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Daily (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={editPlanModal.dailyPrice}
                        onChange={(e) => setEditPlanModal((prev) => ({ ...prev, dailyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                      />
                    </div>
                    {editPlanModal.errors.dailyPrice && (
                      <p className="text-[9px] text-rose-600 font-bold mt-0.5">{editPlanModal.errors.dailyPrice}</p>
                    )}
                  </div>

                  {/* Weekly */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Weekly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={editPlanModal.weeklyPrice}
                        onChange={(e) => setEditPlanModal((prev) => ({ ...prev, weeklyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                      />
                    </div>
                    {editPlanModal.errors.weeklyPrice && (
                      <p className="text-[9px] text-rose-600 font-bold mt-0.5">{editPlanModal.errors.weeklyPrice}</p>
                    )}
                  </div>

                  {/* Monthly */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Monthly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={editPlanModal.monthlyPrice}
                        onChange={(e) => setEditPlanModal((prev) => ({ ...prev, monthlyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                      />
                    </div>
                    {editPlanModal.errors.monthlyPrice && (
                      <p className="text-[9px] text-rose-600 font-bold mt-0.5">{editPlanModal.errors.monthlyPrice}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditPlanModal((prev) => ({ ...prev, open: false }))}
                  disabled={editPlanModal.saving}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editPlanModal.saving}
                  className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-soft disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {editPlanModal.saving ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={16} />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          CREATE PLAN MODAL
      ═══════════════════════════════════════════════════════════════ */}
      {createPlanModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => !createPlanModal.saving && setCreatePlanModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="brand-gradient w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-soft">
                  <Icon name="add" size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Create Subscription Plan</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Add pricing for a new vehicle category.</p>
                </div>
              </div>
              <button
                onClick={() => setCreatePlanModal((prev) => ({ ...prev, open: false }))}
                disabled={createPlanModal.saving}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveCreatePlan} className="p-5 space-y-4">
              {createPlanModal.errors.submit && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {createPlanModal.errors.submit}
                </div>
              )}

              {/* Vehicle Type Identifier & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                    Category Key
                  </label>
                  <input
                    type="text"
                    value={createPlanModal.vehicleType}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, vehicleType: e.target.value }))}
                    placeholder="e.g. e_rickshaw"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-medium"
                  />
                  {createPlanModal.errors.vehicleType && (
                    <p className="text-[9px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.vehicleType}</p>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                    Plan Status
                  </label>
                  <select
                    value={createPlanModal.status}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-bold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Display Label */}
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                  Display Label
                </label>
                <input
                  type="text"
                  value={createPlanModal.label}
                  onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="e.g. E-Rickshaw"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-slate-200 font-medium"
                />
                {createPlanModal.errors.label && (
                  <p className="text-[9px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.label}</p>
                )}
              </div>

              {/* Pricing Grid */}
              <div className="p-3 bg-slate-50/70 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <p className="text-[11px] font-bold uppercase text-primary dark:text-purple-300 tracking-wider">Plan Pricing Tiers</p>

                <div className="grid grid-cols-3 gap-2.5">
                  {/* Daily */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Daily (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={createPlanModal.dailyPrice}
                        onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, dailyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                      />
                    </div>
                    {createPlanModal.errors.dailyPrice && (
                      <p className="text-[9px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.dailyPrice}</p>
                    )}
                  </div>

                  {/* Weekly */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Weekly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={createPlanModal.weeklyPrice}
                        onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, weeklyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                      />
                    </div>
                    {createPlanModal.errors.weeklyPrice && (
                      <p className="text-[9px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.weeklyPrice}</p>
                    )}
                  </div>

                  {/* Monthly */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">Monthly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={createPlanModal.monthlyPrice}
                        onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, monthlyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-900 dark:text-white"
                      />
                    </div>
                    {createPlanModal.errors.monthlyPrice && (
                      <p className="text-[9px] text-rose-600 font-bold mt-0.5">{createPlanModal.errors.monthlyPrice}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreatePlanModal((prev) => ({ ...prev, open: false }))}
                  disabled={createPlanModal.saving}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createPlanModal.saving}
                  className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-soft disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {createPlanModal.saving ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Creating Plan...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="add" size={16} />
                      <span>Create Plan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          CREATE SUBSCRIPTION MODAL (Driver Assignment Wizard)
      ═══════════════════════════════════════════════════════════════ */}
      {showBuyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => !processing && setShowBuyModal(false)}
        >
          <div
            className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[520px] max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {step === 1 && (
              <>
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
                  <div className="flex items-center gap-2">
                    <div className="brand-gradient w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-soft">
                      <Icon name="add_card" size={18} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Assign Driver Subscription</h3>
                  </div>
                  <button
                    onClick={() => setShowBuyModal(false)}
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  {/* Driver Selection */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                      Select Driver
                    </label>
                    <input
                      type="text"
                      value={driverSearch}
                      onChange={(e) => setDriverSearch(e.target.value)}
                      placeholder="Search driver by name, phone or city..."
                      className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs bg-white dark:bg-slate-800 focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-slate-200 placeholder-slate-400"
                    />
                    <div className="mt-1.5 max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredDrivers.length === 0 ? (
                        <p className="p-3 text-xs text-slate-400 text-center">No drivers found</p>
                      ) : (
                        filteredDrivers.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setSelectedDriver(d)
                              setDriverSearch(d.name)
                            }}
                            className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                              selectedDriver?.id === d.id ? 'bg-purple-50/70 dark:bg-purple-950/40 text-primary dark:text-purple-300 font-bold' : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="brand-gradient w-6 h-6 rounded-full text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                              {d.name?.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold truncate">{d.name}</p>
                              <p className="text-[10px] text-slate-400">{d.phone} • {d.city || '—'}</p>
                            </div>
                            {selectedDriver?.id === d.id && (
                              <Icon name="check_circle" size={16} className="text-primary dark:text-purple-400" />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Vehicle Type */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                      Vehicle Category
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {plansByVehicle.map((v) => {
                        const isSel = selectedVehicle === v.vehicleType
                        return (
                          <button
                            key={v.vehicleType}
                            type="button"
                            onClick={() => setSelectedVehicle(v.vehicleType)}
                            className={`p-2 rounded-xl border text-center transition-all ${
                              isSel
                                ? 'border-primary bg-purple-50/60 dark:bg-purple-950/50 text-slate-900 dark:text-white font-bold ring-2 ring-primary/20'
                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="flex justify-center mb-0.5">
                              <VehicleGraphic vehicleType={v.vehicleType} />
                            </div>
                            <p className="text-[11px] font-bold uppercase truncate">{v.label}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Plan Type (Daily / Weekly / Monthly) */}
                  {selectedVehicle && (
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                        Billing Frequency
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {['daily', 'weekly', 'monthly'].map((pt) => {
                          const isSel = selectedPlan === pt
                          const vObj = plansByVehicle.find((v) => v.vehicleType === selectedVehicle)
                          const pVal = vObj ? vObj[pt] : 0
                          return (
                            <button
                              key={pt}
                              type="button"
                              onClick={() => setSelectedPlan(pt)}
                              className={`p-2.5 rounded-xl border text-center transition-all ${
                                isSel
                                  ? 'border-primary bg-purple-50/60 dark:bg-purple-950/50 ring-2 ring-primary/20'
                                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                              }`}
                            >
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">{pt}</span>
                              <span className="text-base font-bold text-slate-900 dark:text-white block mt-0.5 tabular-nums">{fmt(pVal)}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Payment Method */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { value: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
                        { value: 'cash', label: 'Cash', icon: 'payments' },
                        { value: 'upi', label: 'UPI', icon: 'phone_iphone' },
                        { value: 'bank_transfer', label: 'Bank', icon: 'account_balance' },
                      ].map((m) => {
                        const isSel = paymentMethod === m.value
                        return (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setPaymentMethod(m.value)}
                            className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 transition-all ${
                              isSel
                                ? 'border-primary bg-purple-50/60 dark:bg-purple-950/50 text-slate-900 dark:text-white font-bold ring-1 ring-primary/20'
                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            <Icon name={m.icon} size={16} className={isSel ? 'text-primary dark:text-purple-400' : 'text-slate-400'} />
                            <span className="text-[11px] font-bold">{m.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/50 dark:bg-slate-800/40">
                  <button
                    type="button"
                    onClick={() => setShowBuyModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleProceedToConfirm}
                    disabled={!selectedDriver || !selectedVehicle || !selectedPlan}
                    className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-40 transition-all shadow-soft cursor-pointer"
                  >
                    Review Subscription
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 dark:from-slate-850 to-white dark:to-slate-900">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                    >
                      <Icon name="arrow_back" size={18} />
                    </button>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">Confirm Subscription</h3>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Driver</span>
                      <span className="font-bold text-slate-900 dark:text-white">{selectedDriver?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Phone</span>
                      <span className="font-bold text-slate-900 dark:text-white">{selectedDriver?.phone}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Vehicle Category</span>
                      <span className="font-bold uppercase text-primary dark:text-purple-400">{selectedVehicle?.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Billing Duration</span>
                      <span className="font-bold uppercase text-slate-900 dark:text-white">{selectedPlan}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Payment Method</span>
                      <span className="font-bold uppercase text-slate-900 dark:text-white">{paymentMethod.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">Total Price</span>
                      <span className="text-lg font-bold text-primary dark:text-purple-400 font-mono-data">{fmt(selectedPlanPrice)}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/40 flex items-start gap-2 text-[11px] text-blue-800 dark:text-blue-300 font-medium">
                    <Icon name="info" size={16} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <span>This will instantly activate the driver subscription and reset platform commission to 0% during this period.</span>
                  </div>
                </div>

                <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/50 dark:bg-slate-800/40">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={processing}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateSubscription}
                    disabled={processing}
                    className="brand-gradient hover:opacity-95 text-white px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-40 transition-all flex items-center gap-1.5 shadow-soft cursor-pointer"
                  >
                    {processing ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Activating...</span>
                      </>
                    ) : (
                      <>
                        <Icon name="check_circle" size={16} />
                        <span>Confirm & Activate</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <div className="p-10 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-200 dark:border-emerald-800">
                  <Icon name="check_circle" size={32} />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Subscription Activated!</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedVehicle?.replace(/_/g, ' ').toUpperCase()} {selectedPlan?.toUpperCase()} plan assigned to {selectedDriver?.name}.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          EDIT CUSTOMER PLAN MODAL
      ═══════════════════════════════════════════════════════════════ */}
      {editCustomerPlanModal.open && editCustomerPlanModal.plan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="app-card bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Configure Customer Pass</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{editCustomerPlanModal.plan.title} (Pilot Modeling)</p>
              </div>
              <button
                type="button"
                onClick={() => setEditCustomerPlanModal({ open: false, plan: null, price: '', status: 'active', discountBadge: '', saving: false })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCustomerPlan} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pass Price (₹ INR)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editCustomerPlanModal.price}
                  onChange={(e) => setEditCustomerPlanModal((prev) => ({ ...prev, price: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Discount Tagline</label>
                <input
                  type="text"
                  value={editCustomerPlanModal.discountBadge}
                  onChange={(e) => setEditCustomerPlanModal((prev) => ({ ...prev, discountBadge: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pilot Status</label>
                <select
                  value={editCustomerPlanModal.status}
                  onChange={(e) => setEditCustomerPlanModal((prev) => ({ ...prev, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="active">Active (Available in Rider App Simulation)</option>
                  <option value="paused">Paused (Temporarily Unavailable)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditCustomerPlanModal({ open: false, plan: null, price: '', status: 'active', discountBadge: '', saving: false })}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="brand-gradient hover:opacity-95 text-white px-4 py-2 text-xs font-bold rounded-xl shadow-soft cursor-pointer"
                >
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
