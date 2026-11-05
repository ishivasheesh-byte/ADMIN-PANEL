import { useState, useEffect, useMemo, useCallback } from 'react'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import api from '../lib/api'
import { customerSubscriptionService } from '../lib/customerSubscriptionService'
import { useToast } from '../contexts/ToastContext'
import { formatDate as formatPreferenceDate } from '../lib/formatDate'
import { DEFAULT_PLANS_BY_VEHICLE, PLAN_BENEFITS, PLAN_TYPE_BADGE, STATUS_STYLE, VEHICLE_CONFIG, VEHICLE_THEMES, VehicleGraphic } from './SubscriptionCatalog'
import { CreatePlanModal, DriverSubscriptionModal, EditPlanModal } from './SubscriptionModals'
import CustomerPassesView from './CustomerPassesView'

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
    if (!dateStr) return '—'
    const d = new Date(dateStr)
    return Number.isNaN(d.getTime()) ? '—' : formatPreferenceDate(d)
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
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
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

      <PageHeader
        title="Subscriptions"
        description="Manage driver plans, pricing, renewals and subscription status."
        icon="card_membership"
        actions={activeSegment === 'driver' ? (
          <button type="button" onClick={openBuyModal} className="app-btn-primary inline-flex items-center gap-2">
            <Icon name="add" size={18} />
            <span>Create Subscription</span>
          </button>
        ) : null}
      />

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
                            {formatDate(s.startDate)}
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

      <CustomerPassesView
        activeSegment={activeSegment}
        customerStats={customerStats}
        customerPlans={customerPlans}
        customerSubscribers={customerSubscribers}
        setEditCustomerPlanModal={setEditCustomerPlanModal}
        formatCurrency={fmt}
      />

      {/* ═══════════════════════════════════════════════════════════════
          EDIT PLAN MODAL
      ═══════════════════════════════════════════════════════════════ */}
      <EditPlanModal editPlanModal={editPlanModal} setEditPlanModal={setEditPlanModal} handleSavePlanEdit={handleSavePlanEdit} />

      {/* ═══════════════════════════════════════════════════════════════
          CREATE PLAN MODAL
      ═══════════════════════════════════════════════════════════════ */}
      <CreatePlanModal createPlanModal={createPlanModal} setCreatePlanModal={setCreatePlanModal} handleSaveCreatePlan={handleSaveCreatePlan} />

      {/* ═══════════════════════════════════════════════════════════════
          CREATE SUBSCRIPTION MODAL (Driver Assignment Wizard)
      ═══════════════════════════════════════════════════════════════ */}
      <DriverSubscriptionModal state={{ showBuyModal, processing, step, driverSearch, selectedDriver, selectedVehicle, selectedPlan, paymentMethod }} actions={{ setShowBuyModal, setStep, setDriverSearch, setSelectedDriver, setSelectedVehicle, setSelectedPlan, setPaymentMethod, handleProceedToConfirm, handleCreateSubscription }} data={{ filteredDrivers, plansByVehicle, selectedPlanPrice }} formatCurrency={fmt} />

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
