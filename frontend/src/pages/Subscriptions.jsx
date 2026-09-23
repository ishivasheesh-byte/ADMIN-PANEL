import { useState, useEffect, useMemo, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { customerSubscriptionService } from '../lib/customerSubscriptionService'
import { useToast } from '../contexts/ToastContext'

const VEHICLE_CONFIG = {
  bike: { label: 'Bike', icon: 'directions_bike', emoji: '🛵', color: 'from-emerald-500 to-teal-600', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  auto: { label: 'Auto', icon: 'electric_rickshaw', emoji: '🛺', color: 'from-amber-500 to-orange-600', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  cab: { label: 'Cab', icon: 'local_taxi', emoji: '🚕', color: 'from-blue-600 to-indigo-600', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  cab_ev: { label: 'Cab EV', icon: 'electric_car', emoji: '⚡', color: 'from-teal-500 to-emerald-600', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  cab_xl: { label: 'Cab XL', icon: 'airport_shuttle', emoji: '🚐', color: 'from-purple-600 to-indigo-700', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
}

const DEFAULT_PLANS_BY_VEHICLE = [
  { vehicleType: 'bike', label: 'Bike', status: 'active', daily: 35, weekly: 99, monthly: 249, updatedAt: new Date().toISOString() },
  { vehicleType: 'auto', label: 'Auto', status: 'active', daily: 49, weekly: 149, monthly: 329, updatedAt: new Date().toISOString() },
  { vehicleType: 'cab_ev', label: 'Cab EV', status: 'active', daily: 89, weekly: 249, monthly: 579, updatedAt: new Date().toISOString() },
  { vehicleType: 'cab', label: 'Cab', status: 'active', daily: 129, weekly: 329, monthly: 749, updatedAt: new Date().toISOString() },
  { vehicleType: 'cab_xl', label: 'Cab XL', status: 'active', daily: 149, weekly: 499, monthly: 999, updatedAt: new Date().toISOString() },
]

const STATUS_STYLE = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  expired: 'bg-amber-50 text-amber-700 border-amber-200',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  pending: 'bg-blue-50 text-blue-700 border-blue-200',
}

const PLAN_TYPE_BADGE = {
  daily: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  weekly: 'bg-blue-50 text-blue-700 border-blue-200',
  monthly: 'bg-purple-50 text-purple-700 border-purple-200',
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
    if (diffMs < 0) return { text: 'Expired', color: 'text-red-600 bg-red-50 border-red-200' }
    const hours = Math.floor(diffMs / 3600000)
    if (hours < 24) return { text: `${hours}h left`, color: 'text-amber-600 bg-amber-50 border-amber-200' }
    const days = Math.floor(hours / 24)
    return { text: `${days}d left`, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' }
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
    <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1600px] mx-auto space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-[80] px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-bold transition-all border ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200 shadow-red-100'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200 shadow-emerald-100'
          }`}
        >
          <Icon name={toast.type === 'error' ? 'error' : 'check_circle'} className="text-[18px]" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* ── 1. Page Header ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-200/80">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
            <span>Workspace</span>
            <span>&gt;</span>
            <span className="text-primary font-bold">Subscriptions</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Subscriptions</h1>
          <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Manage driver subscription plans, pricing, renewals and subscription status.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {activeSegment === 'driver' && (
            <button
              onClick={openBuyModal}
              className="flex items-center gap-2 bg-[#170338] hover:bg-[#2d0966] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all"
            >
              <Icon name="add_card" className="text-[18px]" />
              <span>+ Create Subscription</span>
            </button>
          )}
        </div>
      </div>

      {/* Segment Selector: Driver Fleet vs Customer Commute */}
      <div className="flex items-center gap-2 p-1.5 bg-surface-container-low rounded-2xl border border-outline-variant/60 w-fit">
        <button
          type="button"
          onClick={() => setActiveSegment('driver')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            activeSegment === 'driver'
              ? 'bg-surface text-on-surface shadow-soft'
              : 'text-secondary hover:text-on-surface'
          }`}
        >
          <Icon name="local_taxi" size={17} className={activeSegment === 'driver' ? 'text-primary' : 'text-secondary'} />
          <span>Driver Fleet Passes</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-semibold">Live API</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSegment('customer')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            activeSegment === 'customer'
              ? 'bg-surface text-on-surface shadow-soft'
              : 'text-secondary hover:text-on-surface'
          }`}
        >
          <Icon name="person" size={17} className={activeSegment === 'customer' ? 'text-primary' : 'text-secondary'} />
          <span>Customer Commute Passes</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 font-semibold">Pilot / Rollout</span>
        </button>
      </div>

      {activeSegment === 'driver' && (
        <>
{/* ── 2. Summary Section: 4 Compact KPI Cards ──────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            key: 'active',
            label: 'Active Subscriptions',
            value: stats?.active || 0,
            sub: 'Commission-free drivers',
            icon: 'check_circle',
            accent: 'emerald',
            badgeBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
            borderLeft: 'border-l-emerald-500',
            info: 'Total drivers currently possessing an active subscription plan. During active status, the platform waives the commission fee and provides priority dispatch.',
          },
          {
            key: 'expired',
            label: 'Expired',
            value: stats?.expired || 0,
            sub: 'Pending renewal access',
            icon: 'schedule',
            accent: 'amber',
            badgeBg: 'bg-amber-50 text-amber-600 border-amber-100',
            borderLeft: 'border-l-amber-500',
            info: 'Subscriptions that reached their validity expiration date. These drivers transition back to the default per-ride commission rate until renewed.',
          },
          {
            key: 'revenue',
            label: 'Total Revenue',
            value: fmt(stats?.totalRevenue),
            sub: 'Gross subscription fees',
            icon: 'payments',
            accent: 'purple',
            badgeBg: 'bg-purple-50 text-purple-700 border-purple-100',
            borderLeft: 'border-l-purple-600',
            info: 'Cumulative gross revenue earned across all purchased driver subscription plans (active and expired).',
          },
          {
            key: 'cancelled',
            label: 'Cancelled',
            value: stats?.cancelled || 0,
            sub: 'Revoked access',
            icon: 'cancel',
            accent: 'rose',
            badgeBg: 'bg-rose-50 text-rose-600 border-rose-100',
            borderLeft: 'border-l-rose-500',
            info: 'Subscriptions terminated manually by an administrator or through customer support dispute resolution. Non-refundable.',
          },
        ].map((card) => (
          <div
            key={card.key}
            onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}
            className={`relative bg-white border border-gray-200/80 rounded-xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer border-l-4 ${card.borderLeft}`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${card.badgeBg}`}>
                <Icon name={card.icon} className="text-[18px]" />
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setInfoCard(infoCard === card.key ? null : card.key)
                }}
                className="w-5 h-5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 text-[11px] font-bold flex items-center justify-center transition-colors"
                title="View metric details"
              >
                i
              </button>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{card.label}</p>
            <p className="text-2xl font-bold text-gray-900 tracking-tight mt-0.5 tabular-nums">{card.value}</p>
            <p className="text-[11px] text-gray-500 font-medium mt-0.5">{card.sub}</p>

            {infoCard === card.key && (
              <div
                className="mt-3 p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-[11px] text-gray-600 leading-relaxed"
                onClick={(e) => e.stopPropagation()}
              >
                {card.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ── 3. Plan Management Section ─────────────────────────────────── */}
      <section className="bg-white border border-gray-200/80 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-600" />
              <h2 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight">Subscription Plans</h2>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
              Manage pricing and billing plans for each vehicle category.
            </p>
          </div>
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
            className="flex items-center gap-1.5 self-start sm:self-auto bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
          >
            <Icon name="add" className="text-[16px]" />
            <span>+ Create Plan</span>
          </button>
        </div>

        {/* Plan Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50/70 p-2.5 rounded-xl border border-gray-200/60">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            {/* Search */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Icon name="search" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-[16px]" />
              <input
                type="text"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder="Search plans by category..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-800 placeholder-gray-400"
              />
            </div>

            {/* Vehicle Type Filter */}
            <select
              value={planVehicleFilter}
              onChange={(e) => setPlanVehicleFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-700 font-semibold"
            >
              <option value="all">All Vehicle Types</option>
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
              className="px-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-700 font-semibold"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          <div className="text-[11px] font-bold text-gray-500">
            Showing <span className="text-purple-700 font-black">{filteredPlans.length}</span> of {plansByVehicle.length} categories
          </div>
        </div>

        {/* Plan Cards Grid */}
        {plansLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-gray-400">
            <div className="w-7 h-7 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-bold">Loading plans catalog...</span>
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="py-10 text-center text-gray-400 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
            <Icon name="search_off" className="text-[28px] mx-auto mb-1 text-gray-300" />
            <p className="text-xs font-bold">No subscription plans matching your filter</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {filteredPlans.map((plan) => {
              const cfg = VEHICLE_CONFIG[plan.vehicleType] || {
                label: plan.label || plan.vehicleType.toUpperCase(),
                icon: 'directions_car',
                emoji: '🚗',
                color: 'from-purple-600 to-indigo-600',
                badge: 'bg-purple-50 text-purple-700 border-purple-200',
              }
              const isActive = plan.status !== 'inactive'

              return (
                <div
                  key={plan.vehicleType}
                  className="bg-white rounded-xl border border-gray-200/90 shadow-sm hover:shadow-md hover:border-purple-200 transition-all flex flex-col justify-between overflow-hidden group"
                >
                  {/* Top Bar / Header */}
                  <div>
                    <div className="p-3.5 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-lg" role="img" aria-label={cfg.label}>
                          {cfg.emoji}
                        </span>
                        <div>
                          <h4 className="text-sm font-black text-gray-900 tracking-tight leading-none uppercase">
                            {plan.label || cfg.label}
                          </h4>
                          <span className="text-[10px] font-medium text-gray-400">Subscription Plan</span>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    {/* Pricing Tiers Table */}
                    <div className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between py-1 border-b border-gray-100">
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Daily</span>
                        <span className="font-mono-data text-sm font-black text-gray-900">{fmt(plan.daily)}</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-gray-100">
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Weekly</span>
                        <span className="font-mono-data text-sm font-black text-gray-900">{fmt(plan.weekly)}</span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Monthly</span>
                        <span className="font-mono-data text-sm font-black text-purple-700">{fmt(plan.monthly)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="p-3.5 pt-2 bg-gray-50/70 border-t border-gray-100 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[10px] text-gray-400 font-medium">
                      <span>Updated:</span>
                      <span className="font-bold text-gray-600">{formatDate(plan.updatedAt)}</span>
                    </div>
                    <button
                      onClick={() => handleOpenEditPlan(plan)}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-white hover:bg-purple-50 text-gray-700 hover:text-purple-800 border border-gray-200 hover:border-purple-300 rounded-lg text-xs font-bold transition-all shadow-2xs"
                    >
                      <Icon name="edit" className="text-[14px]" />
                      <span>Edit Plan</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* ── 4. Plan Benefits Card ─────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-950 to-[#170338] text-white p-5 rounded-2xl shadow-sm">
        <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <Icon name="verified" className="text-amber-400 text-[20px]" />
            <h3 className="text-sm font-black tracking-wide text-white uppercase">Driver Plan Benefits</h3>
          </div>
          <span className="text-[10px] font-bold bg-white/10 text-white/80 px-2 py-0.5 rounded-full">Included in all plans</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {PLAN_BENEFITS.map((b, i) => (
            <div key={i} className="flex items-start gap-2 bg-white/5 rounded-xl p-2.5 border border-white/5">
              <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
                <Icon name={b.icon} className="text-[14px]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{b.label}</p>
                <p className="text-[10px] text-white/60 leading-tight">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── 5. Driver Subscriptions Table ─────────────────────────────── */}
      <section className="bg-white border border-gray-200/80 rounded-2xl shadow-sm overflow-hidden space-y-0">
        {/* Table Header & Controls */}
        <div className="p-4 sm:p-5 border-b border-gray-200/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-gray-900 tracking-tight">Driver Subscriptions</h3>
            <p className="text-xs text-gray-500 font-medium">History and active status of all enrolled drivers.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <div className="relative">
              <Icon name="search" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-[16px]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search driver by name, phone..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 w-44 sm:w-56"
              />
            </div>

            {/* Vehicle Filter */}
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-700 font-semibold"
            >
              <option value="">All Vehicles</option>
              {plansByVehicle.map((v) => (
                <option key={v.vehicleType} value={v.vehicleType}>
                  {v.label}
                </option>
              ))}
            </select>

            {/* Status Tabs */}
            <div className="flex bg-gray-100 p-0.5 rounded-lg">
              {['all', 'active', 'expired', 'cancelled'].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-md text-[11px] font-bold capitalize transition-all ${
                    filter === f ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-500 hover:text-gray-900'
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
            <div className="p-12 text-center text-gray-400 flex flex-col items-center justify-center gap-2">
              <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-bold">Loading subscriptions...</span>
            </div>
          ) : filteredSubs.length === 0 ? (
            <div className="p-12 text-center text-gray-400">
              <Icon name="inbox" className="text-[32px] text-gray-300 mx-auto mb-1" />
              <p className="text-xs font-bold">No driver subscriptions found matching your query</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs font-semibold uppercase text-gray-500 tracking-wider">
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
              <tbody className="divide-y divide-gray-100 text-[13.5px]">
                {filteredSubs.map((s) => {
                  const expiry = formatExpiry(s.expiryDate)
                  const vCfg = VEHICLE_CONFIG[s.vehicleType] || {
                    badge: 'bg-gray-100 text-gray-700 border-gray-200',
                  }

                  return (
                    <tr key={s.id} className="hover:bg-purple-50/30 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 font-black text-[11px] flex items-center justify-center border border-purple-200">
                            {s.driver?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'D'}
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">{s.driver?.name || 'Unknown Driver'}</p>
                            <p className="text-[10px] text-gray-400">{s.driver?.phone || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${vCfg.badge}`}>
                          {s.vehicleType?.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${PLAN_TYPE_BADGE[s.planType] || 'bg-gray-100 text-gray-600'}`}>
                          {s.planType}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-gray-900 tabular-nums">{fmt(s.price)}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${STATUS_STYLE[s.status] || 'bg-gray-100 text-gray-600'}`}>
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
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-[11px]">
                            <Icon name="check_circle" className="text-[15px]" /> Yes
                          </span>
                        ) : (
                          <span className="text-gray-400 font-medium text-[11px]">No</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-gray-500 font-medium">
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
        <div className="px-5 py-3 bg-gray-50/80 border-t border-gray-200/80 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-gray-500">
            Showing {filteredSubs.length} of {pagination.total.toLocaleString()} subscriptions
          </span>
          <div className="flex gap-1">
            {Array.from({ length: Math.min(pagination.totalPages, 5) }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => fetchSubscriptions(p)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                  pagination.page === p
                    ? 'bg-[#170338] text-white shadow-2xs'
                    : 'text-gray-600 hover:bg-gray-200'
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

      {/* ── Customer Passes View (Pilot Abstraction) ── */}
      {activeSegment === 'customer' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 flex items-start gap-3">
            <Icon name="science" size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold">Pilot Feature — Client-Side Abstraction</p>
              <p className="text-secondary leading-relaxed">
                Customer Commute Passes are configured here for pilot modeling and UX validation. These passes are safely stored in browser persistence and do not modify production PostgreSQL tables.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-gray-200/80 rounded-xl p-4 shadow-sm border-l-4 border-l-emerald-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-emerald-50 text-emerald-600 border-emerald-100">
                  <Icon name="group" className="text-[18px]" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Pilot</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Active Pilot Riders</p>
              <p className="text-2xl font-bold text-gray-900 tracking-tight mt-0.5 tabular-nums">{customerStats.activeSubscribers}</p>
              <p className="text-[11px] text-gray-500 font-medium mt-0.5">Commuters enrolled in pilot passes</p>
            </div>

            <div className="bg-white border border-gray-200/80 rounded-xl p-4 shadow-sm border-l-4 border-l-blue-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-blue-50 text-blue-600 border-blue-100">
                  <Icon name="savings" className="text-[18px]" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">Estimated</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Total Rider Savings</p>
              <p className="text-2xl font-bold text-gray-900 tracking-tight mt-0.5 tabular-nums">{fmt(customerStats.totalSavings)}</p>
              <p className="text-[11px] text-gray-500 font-medium mt-0.5">Discounts delivered to commuters</p>
            </div>

            <div className="bg-white border border-gray-200/80 rounded-xl p-4 shadow-sm border-l-4 border-l-purple-600">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-purple-50 text-purple-700 border-purple-100">
                  <Icon name="payments" className="text-[18px]" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">Revenue</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Gross Pilot Fees</p>
              <p className="text-2xl font-bold text-gray-900 tracking-tight mt-0.5 tabular-nums">{fmt(customerStats.totalRevenue)}</p>
              <p className="text-[11px] text-gray-500 font-medium mt-0.5">Direct pass purchase revenue</p>
            </div>

            <div className="bg-white border border-gray-200/80 rounded-xl p-4 shadow-sm border-l-4 border-l-teal-500">
              <div className="flex items-center justify-between mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center border bg-teal-50 text-teal-600 border-teal-100">
                  <Icon name="speed" className="text-[18px]" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700">Engagement</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Avg Utilization</p>
              <p className="text-2xl font-bold text-gray-900 tracking-tight mt-0.5 tabular-nums">{customerStats.avgUtilization}</p>
              <p className="text-[11px] text-gray-500 font-medium mt-0.5">Trips completed with active pass</p>
            </div>
          </div>

          <section className="bg-white border border-gray-200/80 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <h2 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight">Customer Commute Passes</h2>
                </div>
                <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
                  Configurable customer subscription products designed for commuter loyalty and surge protection.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {customerPlans.map((cp) => (
                <div
                  key={cp.id}
                  className="rounded-2xl border border-gray-200/80 bg-white p-5 flex flex-col justify-between hover:shadow-md transition-all space-y-4 relative"
                >
                  {cp.popular && (
                    <span className="absolute -top-2.5 right-4 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-primary text-white shadow-xs uppercase tracking-wider">
                      Most Popular
                    </span>
                  )}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-gray-900 text-sm">{cp.title}</h3>
                        <p className="text-[11px] text-gray-500 font-medium">{cp.target}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        {cp.discountBadge}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-gray-100">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-black text-gray-900 font-mono">₹{cp.price}</span>
                        <span className="text-xs text-gray-500 font-medium capitalize">/ {cp.billingCycle}</span>
                      </div>
                      <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">Est. Savings: {cp.savingsEst}</p>
                    </div>

                    <ul className="space-y-1.5 pt-2 border-t border-gray-100 text-[11.5px] text-gray-600">
                      {cp.benefits.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 leading-snug">
                          <Icon name="check" size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      cp.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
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
                      className="text-xs text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      <Icon name="edit" size={14} />
                      <span>Configure</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-gray-200/80 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900">Enrolled Pilot Subscribers</h3>
                <p className="text-xs text-gray-500">Commuters currently holding an active or historical pilot pass.</p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                Pilot Testing Set ({customerSubscribers.length} records)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-gray-50/70 border-b border-gray-200/60 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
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
                <tbody className="divide-y divide-gray-100 text-xs">
                  {customerSubscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3 font-mono font-bold text-gray-900">{sub.id}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-gray-900">{sub.customerName}</p>
                        <p className="text-[11px] text-gray-500 font-mono">{sub.phone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-gray-900">{sub.planTitle}</p>
                        <p className="text-[11px] text-gray-500 capitalize">₹{sub.price} / {sub.billingCycle}</p>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-gray-600 font-mono">
                        {sub.validFrom} → {sub.validUntil}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          sub.autoRenew ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {sub.autoRenew ? 'ON' : 'OFF'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-gray-900">{sub.ridesSaved}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600">₹{sub.totalSavings}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          sub.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !editPlanModal.saving && setEditPlanModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200">
                  <Icon name="edit" className="text-[20px]" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 tracking-tight">Edit Subscription Plan</h3>
                  <p className="text-[11px] text-gray-500 font-medium">Update pricing and availability for this plan.</p>
                </div>
              </div>
              <button
                onClick={() => setEditPlanModal((prev) => ({ ...prev, open: false }))}
                disabled={editPlanModal.saving}
                className="w-7 h-7 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 flex items-center justify-center transition-colors"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSavePlanEdit} className="p-5 space-y-4">
              {editPlanModal.errors.submit && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {editPlanModal.errors.submit}
                </div>
              )}

              {/* Vehicle Category & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                    Vehicle Category
                  </label>
                  <div className="px-3 py-2 bg-gray-50 rounded-lg border border-gray-200 text-xs font-black text-gray-800 uppercase flex items-center gap-2">
                    <Icon name={VEHICLE_CONFIG[editPlanModal.vehicleType]?.icon || 'directions_car'} className="text-[16px] text-purple-700" />
                    <span>{editPlanModal.label}</span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                    Plan Status
                  </label>
                  <select
                    value={editPlanModal.status}
                    onChange={(e) => setEditPlanModal((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-800 font-bold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Display Label */}
              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                  Plan Display Label
                </label>
                <input
                  type="text"
                  value={editPlanModal.label}
                  onChange={(e) => setEditPlanModal((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="e.g. Cab Standard"
                  className="w-full px-3 py-2 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-800 font-medium"
                />
              </div>

              {/* Pricing Grid */}
              <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 space-y-3">
                <p className="text-[11px] font-black uppercase text-purple-800 tracking-wider">Plan Pricing Tiers</p>

                <div className="grid grid-cols-3 gap-2.5">
                  {/* Daily */}
                  <div>
                    <label className="text-[10px] font-bold text-gray-600 block mb-1">Daily (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={editPlanModal.dailyPrice}
                        onChange={(e) => setEditPlanModal((prev) => ({ ...prev, dailyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-900"
                      />
                    </div>
                    {editPlanModal.errors.dailyPrice && (
                      <p className="text-[9px] text-red-600 font-bold mt-0.5">{editPlanModal.errors.dailyPrice}</p>
                    )}
                  </div>

                  {/* Weekly */}
                  <div>
                    <label className="text-[10px] font-bold text-gray-600 block mb-1">Weekly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={editPlanModal.weeklyPrice}
                        onChange={(e) => setEditPlanModal((prev) => ({ ...prev, weeklyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-900"
                      />
                    </div>
                    {editPlanModal.errors.weeklyPrice && (
                      <p className="text-[9px] text-red-600 font-bold mt-0.5">{editPlanModal.errors.weeklyPrice}</p>
                    )}
                  </div>

                  {/* Monthly */}
                  <div>
                    <label className="text-[10px] font-bold text-gray-600 block mb-1">Monthly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={editPlanModal.monthlyPrice}
                        onChange={(e) => setEditPlanModal((prev) => ({ ...prev, monthlyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-900"
                      />
                    </div>
                    {editPlanModal.errors.monthlyPrice && (
                      <p className="text-[9px] text-red-600 font-bold mt-0.5">{editPlanModal.errors.monthlyPrice}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditPlanModal((prev) => ({ ...prev, open: false }))}
                  disabled={editPlanModal.saving}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editPlanModal.saving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#170338] hover:bg-[#2d0966] text-white shadow-md disabled:opacity-50 transition-all flex items-center gap-1.5"
                >
                  {editPlanModal.saving ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="check" className="text-[16px]" />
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !createPlanModal.saving && setCreatePlanModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-purple-50/50 to-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200">
                  <Icon name="add" className="text-[20px]" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 tracking-tight">Create Subscription Plan</h3>
                  <p className="text-[11px] text-gray-500 font-medium">Add pricing for a new vehicle category.</p>
                </div>
              </div>
              <button
                onClick={() => setCreatePlanModal((prev) => ({ ...prev, open: false }))}
                disabled={createPlanModal.saving}
                className="w-7 h-7 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 flex items-center justify-center transition-colors"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveCreatePlan} className="p-5 space-y-4">
              {createPlanModal.errors.submit && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {createPlanModal.errors.submit}
                </div>
              )}

              {/* Vehicle Type Identifier & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                    Category Key
                  </label>
                  <input
                    type="text"
                    value={createPlanModal.vehicleType}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, vehicleType: e.target.value }))}
                    placeholder="e.g. e_rickshaw"
                    className="w-full px-3 py-2 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-800 font-medium"
                  />
                  {createPlanModal.errors.vehicleType && (
                    <p className="text-[9px] text-red-600 font-bold mt-0.5">{createPlanModal.errors.vehicleType}</p>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                    Plan Status
                  </label>
                  <select
                    value={createPlanModal.status}
                    onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-800 font-bold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Display Label */}
              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                  Display Label
                </label>
                <input
                  type="text"
                  value={createPlanModal.label}
                  onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="e.g. E-Rickshaw"
                  className="w-full px-3 py-2 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-800 font-medium"
                />
                {createPlanModal.errors.label && (
                  <p className="text-[9px] text-red-600 font-bold mt-0.5">{createPlanModal.errors.label}</p>
                )}
              </div>

              {/* Pricing Grid */}
              <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 space-y-3">
                <p className="text-[11px] font-black uppercase text-purple-800 tracking-wider">Plan Pricing Tiers</p>

                <div className="grid grid-cols-3 gap-2.5">
                  {/* Daily */}
                  <div>
                    <label className="text-[10px] font-bold text-gray-600 block mb-1">Daily (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={createPlanModal.dailyPrice}
                        onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, dailyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-900"
                      />
                    </div>
                    {createPlanModal.errors.dailyPrice && (
                      <p className="text-[9px] text-red-600 font-bold mt-0.5">{createPlanModal.errors.dailyPrice}</p>
                    )}
                  </div>

                  {/* Weekly */}
                  <div>
                    <label className="text-[10px] font-bold text-gray-600 block mb-1">Weekly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={createPlanModal.weeklyPrice}
                        onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, weeklyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-900"
                      />
                    </div>
                    {createPlanModal.errors.weeklyPrice && (
                      <p className="text-[9px] text-red-600 font-bold mt-0.5">{createPlanModal.errors.weeklyPrice}</p>
                    )}
                  </div>

                  {/* Monthly */}
                  <div>
                    <label className="text-[10px] font-bold text-gray-600 block mb-1">Monthly (₹)</label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={createPlanModal.monthlyPrice}
                        onChange={(e) => setCreatePlanModal((prev) => ({ ...prev, monthlyPrice: e.target.value }))}
                        className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-200 text-gray-900"
                      />
                    </div>
                    {createPlanModal.errors.monthlyPrice && (
                      <p className="text-[9px] text-red-600 font-bold mt-0.5">{createPlanModal.errors.monthlyPrice}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setCreatePlanModal((prev) => ({ ...prev, open: false }))}
                  disabled={createPlanModal.saving}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createPlanModal.saving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#170338] hover:bg-[#2d0966] text-white shadow-md disabled:opacity-50 transition-all flex items-center gap-1.5"
                >
                  {createPlanModal.saving ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Creating Plan...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="add" className="text-[16px]" />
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !processing && setShowBuyModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-[520px] max-h-[90vh] overflow-y-auto border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            {step === 1 && (
              <>
                <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white">
                  <div className="flex items-center gap-2">
                    <Icon name="add_card" className="text-purple-700 text-[20px]" />
                    <h3 className="text-base font-black text-gray-900 tracking-tight">Assign Driver Subscription</h3>
                  </div>
                  <button
                    onClick={() => setShowBuyModal(false)}
                    className="w-7 h-7 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 flex items-center justify-center transition-colors"
                  >
                    <Icon name="close" className="text-[18px]" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  {/* Driver Selection */}
                  <div>
                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">
                      Select Driver
                    </label>
                    <input
                      type="text"
                      value={driverSearch}
                      onChange={(e) => setDriverSearch(e.target.value)}
                      placeholder="Search driver by name, phone or city..."
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-purple-200 outline-none text-gray-800"
                    />
                    <div className="mt-1.5 max-h-36 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
                      {filteredDrivers.length === 0 ? (
                        <p className="p-3 text-xs text-gray-400 text-center">No drivers found</p>
                      ) : (
                        filteredDrivers.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setSelectedDriver(d)
                              setDriverSearch(d.name)
                            }}
                            className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs hover:bg-gray-50 transition-colors ${
                              selectedDriver?.id === d.id ? 'bg-purple-50/70 text-purple-900 font-bold' : 'text-gray-700'
                            }`}
                          >
                            <div className="w-6 h-6 rounded-full bg-purple-100 text-purple-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                              {d.name?.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold truncate">{d.name}</p>
                              <p className="text-[10px] text-gray-400">{d.phone} • {d.city || '—'}</p>
                            </div>
                            {selectedDriver?.id === d.id && (
                              <Icon name="check_circle" className="text-purple-600 text-[16px]" />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Vehicle Type */}
                  <div>
                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">
                      Vehicle Category
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {plansByVehicle.map((v) => {
                        const isSel = selectedVehicle === v.vehicleType
                        const cfg = VEHICLE_CONFIG[v.vehicleType] || { icon: 'directions_car' }
                        return (
                          <button
                            key={v.vehicleType}
                            type="button"
                            onClick={() => setSelectedVehicle(v.vehicleType)}
                            className={`p-2 rounded-xl border text-center transition-all ${
                              isSel
                                ? 'border-purple-600 bg-purple-50 text-purple-900 font-bold ring-2 ring-purple-100'
                                : 'border-gray-200 hover:border-gray-300 text-gray-700'
                            }`}
                          >
                            <Icon name={cfg.icon} className={`text-[18px] mx-auto mb-0.5 ${isSel ? 'text-purple-700' : 'text-gray-400'}`} />
                            <p className="text-[11px] font-bold uppercase truncate">{v.label}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Plan Type (Daily / Weekly / Monthly) */}
                  {selectedVehicle && (
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">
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
                                  ? 'border-purple-600 bg-purple-50 ring-2 ring-purple-100'
                                  : 'border-gray-200 hover:border-gray-300'
                              }`}
                            >
                              <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">{pt}</span>
                              <span className="text-base font-black text-gray-900 block mt-0.5">{fmt(pVal)}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Payment Method */}
                  <div>
                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">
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
                                ? 'border-purple-600 bg-purple-50 text-purple-900 font-bold ring-1 ring-purple-200'
                                : 'border-gray-200 hover:border-gray-300 text-gray-600'
                            }`}
                          >
                            <Icon name={m.icon} className={`text-[16px] ${isSel ? 'text-purple-700' : 'text-gray-400'}`} />
                            <span className="text-[11px] font-bold">{m.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-100 flex items-center justify-end gap-2.5 bg-gray-50/50">
                  <button
                    type="button"
                    onClick={() => setShowBuyModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleProceedToConfirm}
                    disabled={!selectedDriver || !selectedVehicle || !selectedPlan}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#170338] hover:bg-[#2d0966] text-white disabled:opacity-40 transition-all"
                  >
                    Review Subscription
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-gray-400 hover:text-gray-700 transition-colors"
                    >
                      <Icon name="arrow_back" className="text-[18px]" />
                    </button>
                    <h3 className="text-base font-black text-gray-900 tracking-tight">Confirm Subscription</h3>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Driver</span>
                      <span className="font-bold text-gray-900">{selectedDriver?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Phone</span>
                      <span className="font-bold text-gray-900">{selectedDriver?.phone}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Vehicle Category</span>
                      <span className="font-bold uppercase text-purple-700">{selectedVehicle?.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Billing Duration</span>
                      <span className="font-bold uppercase text-gray-900">{selectedPlan}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Payment Method</span>
                      <span className="font-bold uppercase text-gray-900">{paymentMethod.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="pt-2 border-t border-gray-200 flex justify-between items-center">
                      <span className="text-sm font-black text-gray-900">Total Price</span>
                      <span className="text-lg font-black text-purple-700 font-mono-data">{fmt(selectedPlanPrice)}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-100 flex items-start gap-2 text-[11px] text-blue-800 font-medium">
                    <Icon name="info" className="text-[16px] text-blue-600 shrink-0 mt-0.5" />
                    <span>This will instantly activate the driver subscription and reset platform commission during this period.</span>
                  </div>
                </div>

                <div className="p-4 border-t border-gray-100 flex items-center justify-end gap-2.5 bg-gray-50/50">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={processing}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200 transition-colors"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateSubscription}
                    disabled={processing}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#170338] hover:bg-[#2d0966] text-white disabled:opacity-40 transition-all flex items-center gap-1.5"
                  >
                    {processing ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Activating...</span>
                      </>
                    ) : (
                      <>
                        <Icon name="check_circle" className="text-[16px]" />
                        <span>Confirm & Activate</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <div className="p-10 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                  <Icon name="check_circle" className="text-[32px]" />
                </div>
                <h3 className="text-base font-black text-gray-900">Subscription Activated!</h3>
                <p className="text-xs text-gray-500">
                  {selectedVehicle?.replace(/_/g, ' ').toUpperCase()} {selectedPlan?.toUpperCase()} plan assigned to {selectedDriver?.name}.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Edit Customer Plan Modal */}
      {editCustomerPlanModal.open && editCustomerPlanModal.plan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-gray-900 text-base">Configure Customer Pass</h3>
                <p className="text-xs text-gray-500">{editCustomerPlanModal.plan.title} (Pilot Modeling)</p>
              </div>
              <button
                type="button"
                onClick={() => setEditCustomerPlanModal({ open: false, plan: null, price: '', status: 'active', discountBadge: '', saving: false })}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCustomerPlan} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Pass Price (₹ INR)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editCustomerPlanModal.price}
                  onChange={(e) => setEditCustomerPlanModal((prev) => ({ ...prev, price: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-200"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Discount Tagline</label>
                <input
                  type="text"
                  value={editCustomerPlanModal.discountBadge}
                  onChange={(e) => setEditCustomerPlanModal((prev) => ({ ...prev, discountBadge: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-200"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Pilot Status</label>
                <select
                  value={editCustomerPlanModal.status}
                  onChange={(e) => setEditCustomerPlanModal((prev) => ({ ...prev, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-gray-900 font-semibold focus:outline-none focus:ring-2 focus:ring-purple-200"
                >
                  <option value="active">Active (Available in Rider App Simulation)</option>
                  <option value="paused">Paused (Temporarily Unavailable)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditCustomerPlanModal({ open: false, plan: null, price: '', status: 'active', discountBadge: '', saving: false })}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-purple-600 text-white hover:bg-purple-700 shadow-soft"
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
