import { useState, useEffect, useMemo } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'

const VEHICLE_ICONS = { bike: 'directions_bike', auto: 'local_shipping', cab: 'directions_car', cab_ev: 'electric_car', cab_xl: 'airport_shuttle' }
const VEHICLE_COLORS = { bike: 'bg-green-500', auto: 'bg-amber-500', cab: 'bg-blue-500', cab_ev: 'bg-emerald-500', cab_xl: 'bg-purple-500' }
const PLAN_COLORS = { daily: 'bg-cyan-500', weekly: 'bg-blue-500', monthly: 'bg-purple-500' }
const STATUS_STYLE = { active: 'bg-green-100 text-green-700', expired: 'bg-red-100 text-red-700', cancelled: 'bg-gray-100 text-gray-600', pending: 'bg-amber-100 text-amber-700' }

const PLAN_CATALOG = [
  { vehicleType: 'bike', plans: [{ type: 'daily', price: 35 }, { type: 'weekly', price: 99 }, { type: 'monthly', price: 249 }] },
  { vehicleType: 'auto', plans: [{ type: 'daily', price: 49 }, { type: 'weekly', price: 149 }, { type: 'monthly', price: 329 }] },
  { vehicleType: 'cab_ev', plans: [{ type: 'daily', price: 89 }, { type: 'weekly', price: 249 }, { type: 'monthly', price: 579 }] },
  { vehicleType: 'cab', plans: [{ type: 'daily', price: 129 }, { type: 'weekly', price: 329 }, { type: 'monthly', price: 749 }] },
  { vehicleType: 'cab_xl', plans: [{ type: 'daily', price: 149 }, { type: 'weekly', price: 499 }, { type: 'monthly', price: 999 }] },
]

const PLAN_BENEFITS = ['Unlimited Rides', 'No Commission', 'Priority Support', 'Driver Rewards', 'Peak Hour Access']

export default function Subscriptions() {
  const [subscriptions, setSubscriptions] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [toast, setToast] = useState(null)
  const [infoCard, setInfoCard] = useState(null)

  // Create Subscription modal
  const [showBuyModal, setShowBuyModal] = useState(false)
  const [drivers, setDrivers] = useState([])
  const [driverSearch, setDriverSearch] = useState('')
  const [selectedDriver, setSelectedDriver] = useState(null)
  const [selectedVehicle, setSelectedVehicle] = useState('')
  const [selectedPlan, setSelectedPlan] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('wallet')
  const [processing, setProcessing] = useState(false)
  const [step, setStep] = useState(1)

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchSubscriptions = async (page = 1) => {
    setLoading(true)
    try {
      const params = { page, limit: 15 }
      if (filter !== 'all') params.status = filter
      if (vehicleFilter) params.vehicleType = vehicleFilter
      const { data } = await api.get('/subscriptions', { params })
      if (data.success) {
        setSubscriptions(data.data)
        setPagination(data.pagination)
      }
    } catch (err) { console.error('Failed to fetch subscriptions:', err) }
    finally { setLoading(false) }
  }

  const fetchStats = async () => {
    try {
      const { data } = await api.get('/subscriptions/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }

  const fetchDrivers = async () => {
    try {
      const { data } = await api.get('/drivers', { params: { limit: 100 } })
      if (data.success) setDrivers(data.data)
    } catch {}
  }

  useEffect(() => { fetchStats() }, [])
  useEffect(() => { fetchSubscriptions(1) }, [filter, vehicleFilter])

  const filteredSubs = useMemo(() => {
    if (!searchQuery) return subscriptions
    const q = searchQuery.toLowerCase()
    return subscriptions.filter(s => s.driver?.name?.toLowerCase().includes(q) || s.driver?.phone?.includes(q) || s.driver?.city?.toLowerCase().includes(q))
  }, [subscriptions, searchQuery])

  const filteredDrivers = useMemo(() => {
    if (!driverSearch) return drivers
    const q = driverSearch.toLowerCase()
    return drivers.filter(d => d.name?.toLowerCase().includes(q) || d.phone?.includes(q) || d.city?.toLowerCase().includes(q))
  }, [drivers, driverSearch])

  const selectedPlanDetails = useMemo(() => {
    if (!selectedVehicle || !selectedPlan) return null
    const vehicle = PLAN_CATALOG.find(v => v.vehicleType === selectedVehicle)
    return vehicle?.plans.find(p => p.type === selectedPlan)
  }, [selectedVehicle, selectedPlan])

  const fmt = (n) => `₹${(n || 0).toLocaleString('en-IN')}`

  const formatExpiry = (date) => {
    const d = new Date(date)
    const now = new Date()
    const diffMs = d - now
    if (diffMs < 0) return { text: 'Expired', color: 'text-red-600' }
    const hours = Math.floor(diffMs / 3600000)
    if (hours < 24) return { text: `${hours}h left`, color: 'text-amber-600' }
    const days = Math.floor(hours / 24)
    return { text: `${days}d left`, color: 'text-green-600' }
  }

  const openBuyModal = () => {
    setStep(1)
    setSelectedDriver(null)
    setSelectedVehicle('')
    setSelectedPlan('')
    setPaymentMethod('wallet')
    setDriverSearch('')
    setShowBuyModal(true)
    fetchDrivers()
  }

  const handleProceedToConfirm = () => {
    if (!selectedDriver || !selectedVehicle || !selectedPlan) {
      showToast('Please select driver, vehicle type and plan', 'error')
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
        showToast('Subscription created successfully!')
        fetchSubscriptions(1)
        fetchStats()
        setTimeout(() => { setShowBuyModal(false); setStep(1) }, 2500)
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
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      {toast && (
        <div className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-[60] px-5 py-3 rounded-xl shadow-lg text-[13px] font-bold ${toast.type === 'error' ? 'bg-error text-on-error' : 'bg-green-600 text-white'}`}>
          {toast.msg}
        </div>
      )}

      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-display text-primary">Subscriptions</h2>
          <p className="text-secondary font-body-lg">Manage driver subscription plans and renewals.</p>
        </div>
        <button onClick={openBuyModal} className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl font-semibold hover:shadow-sm transition-all">
          <Icon name="add" className="text-[20px]" /> Create Subscription
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          { key: 'active', label: 'Active Plans', value: stats?.active || 0, icon: 'check_circle', border: true, info: 'Number of currently active subscriptions across all drivers. A subscription is active when the current date is between the start date and expiry date. Drivers with active plans ride commission-free and get priority support.' },
          { key: 'expired', label: 'Expired', value: stats?.expired || 0, icon: 'schedule', info: 'Subscriptions that have expired and need renewal. Drivers with expired plans are charged the standard platform commission per ride. They can renew by purchasing a new plan from the driver app.' },
          { key: 'revenue', label: 'Total Revenue', value: fmt(stats?.totalRevenue), icon: 'payments', info: 'Total revenue generated from all subscriptions (active + expired). This is the sum of all plan prices paid by drivers. Revenue is recognized when the subscription is created, regardless of the payment method used.' },
          { key: 'cancelled', label: 'Cancelled', value: stats?.cancelled || 0, icon: 'cancel', warning: true, info: 'Subscriptions cancelled by drivers or admin. Cancelled subscriptions are non-refundable. The driver loses access to subscription benefits immediately upon cancellation. Auto-renewal is also disabled.' },
        ].map((card, i) => (
          <div key={i} className={`glass-card p-6 rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow ${card.border ? 'border-l-4 border-l-primary' : ''} ${card.warning ? 'border-l-4 border-l-error' : ''}`} onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}>
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-primary/10 rounded-lg text-primary">
                <Icon name={card.icon} />
              </div>
              <button onClick={e => { e.stopPropagation(); setInfoCard(infoCard === card.key ? null : card.key) }}
                className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-surface-container-high transition-colors">
                <span className="text-[12px] font-bold">i</span>
              </button>
            </div>
            <h4 className="text-secondary font-label-md mb-1 uppercase tracking-wider">{card.label}</h4>
            <p className="font-display text-headline-lg text-on-background">{card.value}</p>
            {infoCard === card.key && (
              <div className="mt-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-secondary leading-relaxed whitespace-pre-line" onClick={e => e.stopPropagation()}>
                {card.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Plan Cards */}
      <div className="glass-card p-6 rounded-xl shadow-sm mb-8">
        <h3 className="font-headline-md font-bold text-on-background mb-2">Available Plans</h3>
        <p className="text-body-sm text-secondary mb-4">Subscription plans for each vehicle category.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {PLAN_CATALOG.map(v => (
            <div key={v.vehicleType} className="border border-outline-variant rounded-xl overflow-hidden hover:shadow-sm transition-shadow">
              <div className={`${VEHICLE_COLORS[v.vehicleType]} text-white px-3 py-2 flex items-center gap-2`}>
                <Icon name={VEHICLE_ICONS[v.vehicleType]} className="text-[18px]" />
                <span className="text-[14px] font-bold text-white uppercase">{v.vehicleType.replace('_', ' ')}</span>
              </div>
              <div className="p-3 space-y-2">
                {v.plans.map(p => (
                  <div key={p.type} className="flex items-center justify-between py-1.5 border-b border-outline-variant last:border-0">
                    <span className="text-label-md text-secondary uppercase">{p.type}</span>
                    <span className="font-mono-data font-bold text-on-background">{fmt(p.price)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Plan Benefits */}
      <div className="glass-card p-6 rounded-xl shadow-sm mb-8">
        <h3 className="font-headline-md font-bold text-on-background mb-4">Plan Benefits</h3>
        <div className="flex flex-wrap gap-6">
          {PLAN_BENEFITS.map((b, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="p-1 bg-primary/10 rounded-full text-primary">
                <Icon name="check_circle" className="text-[14px]" />
              </div>
              <span className="text-body-sm font-semibold text-on-background">{b}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="glass-card rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex flex-wrap items-center gap-4">
          <h3 className="font-headline-md font-bold text-on-background">All Subscriptions</h3>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <input
              type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search driver..."
              className="border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none w-full sm:w-44"
            />
            <select value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)}
              className="border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white outline-none">
              <option value="">All Vehicles</option>
              <option value="bike">Bike</option><option value="auto">Auto</option>
              <option value="cab">Cab</option><option value="cab_ev">Cab EV</option><option value="cab_xl">Cab XL</option>
            </select>
            <div className="flex gap-1 bg-surface-container-low rounded-lg p-1">
              {['all', 'active', 'expired', 'cancelled'].map(f => (
                <button key={f} onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors ${filter === f ? 'bg-primary text-on-primary' : 'text-secondary hover:bg-white'}`}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-secondary">Loading...</div>
          ) : filteredSubs.length === 0 ? (
            <div className="p-12 text-center text-secondary">No subscriptions found</div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                  {['Driver', 'Vehicle', 'Plan', 'Price', 'Status', 'Expiry', 'Auto-Renew', 'Start Date'].map(h => (
                    <th key={h} className="px-6 py-3 text-label-md font-label-md text-secondary uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredSubs.map(s => {
                  const expiry = formatExpiry(s.expiryDate)
                  return (
                    <tr key={s.id} className="hover:bg-primary/5 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                            {s.driver?.name?.split(' ').map(n => n[0]).join('').slice(0, 2) || 'D'}
                          </div>
                          <div>
                            <p className="font-mono-data font-bold text-primary">{s.driver?.name || 'Unknown'}</p>
                            <p className="text-body-sm text-secondary">{s.driver?.city || ''}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          <span className={`${VEHICLE_COLORS[s.vehicleType] || 'bg-gray-400'} px-3 py-1 rounded-full text-[12px] font-bold text-white self-start`}>
                            {s.vehicleType?.replace('_', ' ').toUpperCase()}
                          </span>
                          {s.driver?.vehicle?.make && s.driver?.vehicle?.model && (
                            <span className="text-body-sm text-secondary">
                              {s.driver.vehicle.make} {s.driver.vehicle.model}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`${PLAN_COLORS[s.planType] || 'bg-gray-400'} px-3 py-1 rounded-full text-[12px] font-bold text-white`}>
                          {s.planType?.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono-data font-bold text-on-background">{fmt(s.price)}</td>
                      <td className="px-6 py-4">
                        <span className={`${STATUS_STYLE[s.status] || 'bg-gray-100 text-gray-600'} px-3 py-1 rounded-full text-[12px] font-bold`}>
                          {s.status?.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`text-body-sm font-semibold ${expiry.color}`}>{expiry.text}</span>
                      </td>
                      <td className="px-6 py-4">
                        {s.autoRenew ? (
                          <Icon name="check_circle" className="text-green-600 text-[18px]" />
                        ) : (
                          <Icon name="cancel" className="text-outline-variant text-[18px]" />
                        )}
                      </td>
                      <td className="px-6 py-4 text-body-sm text-secondary">
                        {new Date(s.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <span className="text-label-md font-label-md text-secondary">
            Showing {filteredSubs.length} of {pagination.total.toLocaleString()} subscriptions
          </span>
          <div className="flex gap-1">
            {Array.from({ length: Math.min(pagination.totalPages, 5) }, (_, i) => i + 1).map(p => (
              <button key={p} onClick={() => fetchSubscriptions(p)}
                className={`w-8 h-8 flex items-center justify-center rounded-lg font-label-md ${pagination.page === p ? 'bg-primary text-on-primary font-bold' : 'hover:bg-surface-container-high text-secondary'}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          CREATE SUBSCRIPTION MODAL
      ═══════════════════════════════════════════════════════════ */}
      {showBuyModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50" onClick={() => !processing && setShowBuyModal(false)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[520px] max-h-[90dvh] overflow-y-auto m-0 sm:mx-4" onClick={e => e.stopPropagation()}>
            {step === 1 && (
              <>
                <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                  <h3 className="font-headline-md font-bold text-on-background">Create Subscription</h3>
                  <button onClick={() => setShowBuyModal(false)} className="text-secondary hover:text-on-surface transition-colors">
                    <Icon name="close" className="text-[20px]" />
                  </button>
                </div>
                <div className="p-5 space-y-5">
                  <div>
                    <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Select Driver</label>
                    <input
                      type="text" value={driverSearch} onChange={(e) => setDriverSearch(e.target.value)}
                      placeholder="Search by name, phone or city..."
                      className="w-full border border-outline-variant rounded-lg px-3 py-2 text-body-sm bg-white focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    <div className="mt-2 max-h-40 overflow-y-auto border border-outline-variant rounded-lg divide-y divide-outline-variant">
                      {filteredDrivers.length === 0 ? (
                        <p className="p-3 text-body-sm text-secondary text-center">No drivers found</p>
                      ) : (
                        filteredDrivers.map(d => (
                          <button key={d.id} onClick={() => { setSelectedDriver(d); setDriverSearch(d.name) }}
                            className={`w-full text-left px-3 py-2.5 flex items-center gap-3 text-body-sm hover:bg-surface-container-low transition-colors ${selectedDriver?.id === d.id ? 'bg-primary/5' : ''}`}>
                            <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">
                              {d.name?.split(' ').map(n => n[0]).join('').slice(0, 2)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-on-background truncate">{d.name}</p>
                              <p className="text-body-sm text-secondary">{d.phone} &middot; {d.city}</p>
                            </div>
                            {selectedDriver?.id === d.id && <Icon name="check_circle" className="text-primary text-[18px]" />}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Vehicle Type</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {PLAN_CATALOG.map(v => (
                        <button key={v.vehicleType} onClick={() => { setSelectedVehicle(v.vehicleType); setSelectedPlan('') }}
                          className={`p-2.5 rounded-xl border-2 text-center transition-all ${selectedVehicle === v.vehicleType ? 'border-primary bg-primary/5' : 'border-outline-variant hover:border-outline'}`}>
                          <Icon name={VEHICLE_ICONS[v.vehicleType]} className={`text-[18px] mx-auto mb-1 ${selectedVehicle === v.vehicleType ? 'text-primary' : 'text-secondary'}`} />
                          <p className="text-label-md font-bold uppercase">{v.vehicleType.replace('_', ' ')}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                  {selectedVehicle && (
                    <div>
                      <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Select Plan</label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {PLAN_CATALOG.find(v => v.vehicleType === selectedVehicle)?.plans.map(p => (
                          <button key={p.type} onClick={() => setSelectedPlan(p.type)}
                            className={`p-3 rounded-xl border-2 text-center transition-all ${selectedPlan === p.type ? 'border-primary bg-primary/5' : 'border-outline-variant hover:border-outline'}`}>
                            <span className={`${PLAN_COLORS[p.type]} text-white px-2 py-0.5 rounded-full text-[10px] font-bold uppercase`}>{p.type}</span>
                            <p className="text-headline-md font-bold text-on-background mt-2">{fmt(p.price)}</p>
                            <p className="text-body-sm text-secondary">/ {p.type === 'daily' ? 'day' : p.type === 'weekly' ? 'week' : 'month'}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Payment Method</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { value: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
                        { value: 'cash', label: 'Cash', icon: 'payments' },
                        { value: 'upi', label: 'UPI', icon: 'phone_iphone' },
                        { value: 'bank_transfer', label: 'Bank', icon: 'account_balance' },
                      ].map(m => (
                        <button key={m.value} onClick={() => setPaymentMethod(m.value)}
                          className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border-2 text-center transition-all ${paymentMethod === m.value ? 'border-primary bg-primary/5' : 'border-outline-variant hover:border-outline'}`}>
                          <Icon name={m.icon} className={`text-[18px] ${paymentMethod === m.value ? 'text-primary' : 'text-secondary'}`} />
                          <p className="text-label-md font-bold">{m.label}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
                  <button onClick={() => setShowBuyModal(false)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Cancel</button>
                  <button onClick={handleProceedToConfirm} disabled={!selectedDriver || !selectedVehicle || !selectedPlan}
                    className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                    Review
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                  <h3 className="font-headline-md font-bold text-on-background">Confirm Subscription</h3>
                  <button onClick={() => !processing && setStep(1)} className="text-secondary hover:text-on-surface transition-colors">
                    <Icon name="arrow_back" className="text-[20px]" />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div className="bg-surface-container-low rounded-xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Driver</span>
                      <span className="text-body-sm font-bold text-on-background">{selectedDriver?.name}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Phone</span>
                      <span className="text-body-sm font-bold text-on-background">{selectedDriver?.phone}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Vehicle Type</span>
                      <span className={`${VEHICLE_COLORS[selectedVehicle]} px-2 py-0.5 rounded-full text-[10px] font-bold text-white`}>
                        {selectedVehicle?.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Plan</span>
                      <span className={`${PLAN_COLORS[selectedPlan]} px-2 py-0.5 rounded-full text-[10px] font-bold text-white`}>
                        {selectedPlan?.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-body-sm text-secondary">Payment Method</span>
                      <span className="text-body-sm font-bold text-on-background capitalize">{paymentMethod.replace('_', ' ')}</span>
                    </div>
                    <div className="border-t border-outline-variant pt-3 flex justify-between items-center">
                      <span className="text-body-sm font-bold text-on-background">Total Amount</span>
                      <span className="font-display text-headline-md text-primary">{fmt(selectedPlanDetails?.price)}</span>
                    </div>
                  </div>
                  <div className="bg-surface-container-low rounded-xl p-3 flex items-start gap-2">
                    <Icon name="info" className="text-primary text-[16px] mt-0.5" />
                    <p className="text-body-sm text-secondary">This will create an active subscription for the driver immediately. No online payment is required — the admin is recording the subscription.</p>
                  </div>
                </div>
                <div className="p-5 border-t border-outline-variant flex justify-end gap-3">
                  <button onClick={() => setStep(1)} className="px-4 py-2 rounded-xl text-body-sm font-semibold text-secondary hover:bg-surface-container-low transition-colors">Back</button>
                  <button onClick={handleCreateSubscription} disabled={processing}
                    className="px-6 py-2 rounded-xl text-body-sm font-semibold bg-primary text-on-primary hover:shadow-sm disabled:opacity-40 transition-all flex items-center gap-2">
                    {processing ? (
                      <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Creating...</>
                    ) : (
                      <><Icon name="check_circle" className="text-[14px]" /> Create Subscription</>
                    )}
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <div className="p-12 text-center">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Icon name="check_circle" className="text-primary text-[32px]" />
                </div>
                <p className="font-headline-md font-bold text-on-background">Subscription Created!</p>
                <p className="text-body-sm text-secondary mt-1">{selectedVehicle?.replace('_', ' ').toUpperCase()} {selectedPlan?.toUpperCase()} plan assigned to {selectedDriver?.name}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
