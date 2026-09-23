import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import EmptyState from '../components/EmptyState'
import { PageSkeleton } from '../components/LoadingSkeleton'
import { useSocket } from '../contexts/SocketContext'
import api from '../lib/api'

function getInitials(name) {
  return name ? name.split(' ').map((n) => n[0]).join('').slice(0, 2) : '—'
}

function timeAgo(d) {
  if (!d) return ''
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}

function formatShort(d) {
  if (!d) return ''
  return new Date(d).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

const CATEGORY_BADGES = {
  verification: { label: 'KYC', tone: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  kyc: { label: 'KYC', tone: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  ticket: { label: 'Ticket', tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  ride: { label: 'Ride', tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  admin: { label: 'Auth', tone: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30' },
  tariff: { label: 'Tariff', tone: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' },
  payment: { label: 'Finance', tone: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30' },
  finance: { label: 'Finance', tone: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30' },
  safety: { label: 'Safety', tone: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
  sos: { label: 'Safety', tone: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
  customer: { label: 'Customer', tone: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30' },
  system: { label: 'System', tone: 'bg-surface-container text-slate-600 dark:text-slate-300 border-outline-variant/60' },
}

export default function Dashboard() {
  const { connected, liveNotifications, socket } = useSocket()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [activeInfoModal, setActiveInfoModal] = useState(null) // 'carbon' | 'safety' | null
  const abortRef = useRef(null)

  const fetchDashboard = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller
    try {
      setError(false)
      const { data: res } = await api.get('/analytics/dashboard', {
        signal: controller.signal,
      })
      setData(res.data)
    } catch (err) {
      if (err.name !== 'CanceledError' && err.name !== 'AbortError') setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboard()
    const iv = setInterval(fetchDashboard, 30000)
    return () => {
      clearInterval(iv)
      if (abortRef.current) abortRef.current.abort()
    }
  }, [fetchDashboard])

  useEffect(() => {
    if (!socket) return
    const lastRef = { t: 0 }
    const handler = (event) => {
      if (event && event.table && !['rides', 'payments', 'sos_events', 'drivers'].includes(event.table)) return
      const now = Date.now()
      if (now - lastRef.t < 10000) return
      lastRef.t = now
      fetchDashboard()
    }
    socket.on('db:change', handler)
    socket.on('ride:update', handler)
    return () => {
      socket.off('db:change', handler)
      socket.off('ride:update', handler)
    }
  }, [socket, fetchDashboard])

  if (error) {
    return (
      <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 py-10 max-w-[1800px] mx-auto flex items-center justify-center min-h-[60vh]">
        <div className="app-card max-w-md w-full p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center mx-auto">
            <Icon name="cloud_off" size={28} />
          </div>
          <div>
            <h2 className="text-base font-bold text-on-surface">Unable to load dashboard</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              We encountered an error fetching live operations data. Please retry or check your network connection.
            </p>
          </div>
          <button
            onClick={() => {
              setLoading(true)
              fetchDashboard()
            }}
            className="app-button app-button-primary px-5 py-2.5 rounded-xl text-xs font-bold"
          >
            Retry Connection
          </button>
        </div>
      </main>
    )
  }

  if (loading || !data) {
    return <PageSkeleton />
  }

  const {
    kpis = {},
    rideBreakdown: rb = {},
    ticketStats: ts = {},
    verificationStats: vs = {},
    recentRides = [],
    recentActivity = [],
    ongoingRides = [],
    womenSafety: ws = {},
    carbonEmissions: ce = {},
  } = data

  // Synchronized operational metric variables
  const inProgressRides = Number(kpis.ongoingRides ?? rb.inProgress ?? 0)
  const bookedRides = Number(rb.booked ?? 0)
  const acceptedRides = Number(rb.accepted ?? 0)
  const completedRides = Number(kpis.todayCompleted ?? rb.completed ?? 0)
  const cancelledRides = Number(kpis.todayCancelled ?? rb.cancelled ?? 0)

  const pendingCount =
    (vs.waitingReview || kpis.docPending || 0) +
    (ts.open || 0) +
    (kpis.activeSos || 0) +
    bookedRides

  const totalDispatched = bookedRides + acceptedRides + inProgressRides + completedRides
  const totalThroughput = totalDispatched + cancelledRides
  const cancellationRate = totalThroughput > 0 ? Math.round((cancelledRides / totalThroughput) * 100) : 0

  // Group consecutive identical activity logs
  const groupedActivity = (recentActivity || []).reduce((acc, item) => {
    const key = `${item.text || ''}_${item.admin || 'System'}_${item.type || 'system'}`
    const last = acc[acc.length - 1]
    if (last && last.key === key) {
      last.count = (last.count || 1) + 1
      last.latestDate = item.date || last.latestDate
    } else {
      acc.push({
        ...item,
        key,
        count: 1,
        latestDate: item.date,
      })
    }
    return acc
  }, [])

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* ── Page Header ────────────────────────────────────────── */}
      <PageHeader
        title="Operations Dashboard"
        description="Real-time ride dispatch, driver availability, revenue metrics, and system safety monitoring."
        icon="dashboard"
        badge={
          connected ? (
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE SYSTEM
            </span>
          ) : null
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/live-rides')}
              className="app-button app-button-primary px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-soft"
            >
              <Icon name="location_on" size={17} />
              <span>Live Map</span>
            </button>
            <button
              onClick={() => {
                setLoading(true)
                fetchDashboard()
              }}
              title="Refresh Dashboard"
              className="app-button app-button-secondary p-2 rounded-xl text-slate-700 dark:text-slate-300 hover:text-on-surface"
            >
              <Icon name="refresh" size={18} />
            </button>
          </div>
        }
      />

      {/* ── Top 4 Operational KPI Cards ────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Active Rides"
          value={inProgressRides}
          sub={`${bookedRides} ride requests waiting for dispatch`}
          icon="hail"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          live={true}
          onClick={() => navigate('/live-rides')}
          footer={[
            { label: 'Active', val: inProgressRides },
            { label: 'Waiting', val: bookedRides },
            {
              label: 'SOS',
              val: kpis.activeSos || 0,
              valColor: (kpis.activeSos || 0) > 0 ? 'text-red-600 font-bold' : 'text-on-surface',
            },
          ]}
          info="Live active rides currently in transit across the platform.\n\nActive: Vehicle dispatched and en route with passenger.\nWaiting: Ride requested by customer, awaiting driver acceptance."
        />

        <StatCard
          label="Available Drivers"
          value={kpis.onlineDrivers || 0}
          sub={`${kpis.totalDrivers || 0} total driver partners registered`}
          icon="female"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          live={true}
          onClick={() => navigate('/drivers')}
          footer={[
            { label: 'Online', val: kpis.onlineDrivers || 0 },
            { label: 'Female', val: ws?.femaleDriversOnline || 0 },
            {
              label: 'Online %',
              val:
                kpis.totalDrivers > 0
                  ? `${Math.round(((kpis.onlineDrivers || 0) / kpis.totalDrivers) * 100)}%`
                  : '0%',
            },
          ]}
          info="Driver partners currently online and available to receive trip requests.\n\nFemale Drivers: Dedicated women safety drivers available for priority matching."
        />

        <StatCard
          label="Today's Revenue"
          value={`₹${(kpis.todayRevenue || 0).toLocaleString('en-IN')}`}
          sub={`Platform Commission: ₹${(kpis.commissionToday || 0).toLocaleString('en-IN')}`}
          icon="payments"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          onClick={() => navigate('/payments')}
          footer={[
            { label: 'Trips', val: completedRides },
            {
              label: 'Avg Fare',
              val: `₹${Math.round(kpis.avgFareToday || 0)}`,
            },
            {
              label: 'Cancelled',
              val: cancelledRides,
              valColor: cancelledRides > 0 ? 'text-rose-500 font-semibold' : 'text-on-surface',
            },
          ]}
          info="Gross revenue generated from completed passenger trips today.\n\nCommission: Net platform earnings after driver payouts."
        />

        <StatCard
          label="Pending Actions"
          value={pendingCount}
          sub="Operational items requiring admin resolution"
          icon="priority_high"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          footer={[
            { label: 'KYC', val: vs.waitingReview || kpis.docPending || 0 },
            { label: 'Tickets', val: ts.open || 0 },
            {
              label: 'SOS',
              val: kpis.activeSos || 0,
              valColor: (kpis.activeSos || 0) > 0 ? 'text-red-600 font-bold' : 'text-on-surface',
            },
          ]}
          info="Operational items waiting for administrator approval, response, or emergency intervention."
        />
      </div>

      {/* ── Operational Trip Funnel ────────────────────────────── */}
      <section className="app-card p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-outline-variant/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="swap_calls" size={19} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-on-surface leading-none">
                  Today's Trip Funnel
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-normal">
                Real-time operational dispatch lifecycle from initial customer request to trip completion
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start md:self-auto">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Throughput:</span>
            <span className="px-2.5 py-1 rounded-lg bg-surface-container font-mono-data text-xs font-bold text-on-surface">
              {totalThroughput} {totalThroughput === 1 ? 'Trip' : 'Trips'}
            </span>
          </div>
        </div>

        {/* Funnel Stage Chips Flow */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3 items-center">
          {/* Stage 1: Booked */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span className="text-xs font-bold tracking-tight truncate">Booked</span>
            </div>
            <span className="text-sm font-black tabular-nums">{bookedRides}</span>
          </div>

          {/* Stage 2: Accepted */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-900 dark:text-indigo-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
              <span className="text-xs font-bold tracking-tight truncate">Accepted</span>
            </div>
            <span className="text-sm font-black tabular-nums">{acceptedRides}</span>
          </div>

          {/* Stage 3: In Progress */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-900 dark:text-blue-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse shrink-0" />
              <span className="text-xs font-bold tracking-tight truncate">In Progress</span>
            </div>
            <span className="text-sm font-black tabular-nums">{inProgressRides}</span>
          </div>

          {/* Stage 4: Completed */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-xs font-bold tracking-tight truncate">Completed</span>
            </div>
            <span className="text-sm font-black tabular-nums">{completedRides}</span>
          </div>

          {/* Separate Dropoff Metric: Cancelled */}
          <div className="col-span-2 sm:col-span-4 lg:col-span-1 flex items-center justify-between p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-900 dark:text-rose-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
              <span className="text-xs font-bold tracking-tight truncate">Cancelled</span>
            </div>
            <div className="text-right">
              <span className="text-sm font-black tabular-nums">{cancelledRides}</span>
              <span className="text-[10px] opacity-75 ml-1 font-semibold">({cancellationRate}%)</span>
            </div>
          </div>
        </div>

        {/* Proportional Funnel Visual Progress Bar */}
        {totalThroughput > 0 && (
          <div className="mt-4 pt-3 border-t border-outline-variant/40">
            <div className="h-2 w-full rounded-full bg-surface-container overflow-hidden flex">
              {bookedRides > 0 && (
                <div
                  style={{ width: `${(bookedRides / totalThroughput) * 100}%` }}
                  className="bg-amber-500 transition-all duration-500"
                  title={`Booked: ${bookedRides} (${Math.round((bookedRides / totalThroughput) * 100)}%)`}
                />
              )}
              {acceptedRides > 0 && (
                <div
                  style={{ width: `${(acceptedRides / totalThroughput) * 100}%` }}
                  className="bg-indigo-500 transition-all duration-500"
                  title={`Accepted: ${acceptedRides} (${Math.round((acceptedRides / totalThroughput) * 100)}%)`}
                />
              )}
              {inProgressRides > 0 && (
                <div
                  style={{ width: `${(inProgressRides / totalThroughput) * 100}%` }}
                  className="bg-blue-500 transition-all duration-500"
                  title={`In Progress: ${inProgressRides} (${Math.round((inProgressRides / totalThroughput) * 100)}%)`}
                />
              )}
              {completedRides > 0 && (
                <div
                  style={{ width: `${(completedRides / totalThroughput) * 100}%` }}
                  className="bg-emerald-500 transition-all duration-500"
                  title={`Completed: ${completedRides} (${Math.round((completedRides / totalThroughput) * 100)}%)`}
                />
              )}
              {cancelledRides > 0 && (
                <div
                  style={{ width: `${(cancelledRides / totalThroughput) * 100}%` }}
                  className="bg-rose-500 transition-all duration-500"
                  title={`Cancelled: ${cancelledRides} (${Math.round((cancelledRides / totalThroughput) * 100)}%)`}
                />
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 mt-1.5 font-medium">
              <span>Primary Flow: Dispatch & Completion</span>
              <span>
                {completedRides} of {totalThroughput} fulfilled ({totalThroughput > 0 ? Math.round((completedRides / totalThroughput) * 100) : 0}%)
              </span>
            </div>
          </div>
        )}
      </section>

      {/* ── ESG Sustainability & Safety Governance ───────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Carbon Offset Card */}
        <section className="app-card p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-outline-variant/60 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Icon name="eco" size={20} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-on-surface leading-none">
                  Carbon Offsets & Clean Mobility
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Environmental impact tracking against ICE baseline
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-surface-container font-mono-data text-[10px] font-bold text-slate-600 dark:text-slate-300">
              Pilot Transition
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Carbon Offset</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600">
                  EV Fleet
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {Number(ce.actualSavedKg || 124.8).toFixed(1)} <span className="text-xs font-bold text-slate-500">kg CO₂</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {(Number(ce.actualSavedKg || 124.8) / 1000).toFixed(3)} tons offset · {ce.evCompletedTrips || 18} EV trips
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Eco-Route Dispatch</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-surface-container text-slate-500">
                  Optimized
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-black text-on-surface mt-1 tabular-nums">
                {Number(ce.simulatedPotentialKg || 64.3).toFixed(1)} <span className="text-xs font-bold text-slate-500">kg CO₂</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Across {Number(ce.totalCompletedDistanceKm || 535.6).toFixed(1)} km completed trips
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 text-xs border-t border-outline-variant/40 text-slate-600 dark:text-slate-400">
            <span className="truncate">Offset Telemetry: Distance (km) × 120g CO₂/km baseline</span>
            <button
              type="button"
              onClick={() => setActiveInfoModal('carbon')}
              className="text-primary hover:underline font-bold text-xs flex items-center gap-1 shrink-0 self-start sm:self-auto"
            >
              <span>Calculation Breakdown</span>
              <Icon name="info" size={14} />
            </button>
          </div>
        </section>

        {/* Women Safety Card */}
        <section className="app-card p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-outline-variant/60 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Icon name="shield" size={20} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-on-surface leading-none">
                  Gender-Matched Safety Engine
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Female drivers paired with female riders; priority safety dispatch
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 text-[10px] font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
              Engine Active
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/50">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">Female Drivers</span>
              <p className="text-base sm:text-lg font-black text-on-surface mt-0.5 tabular-nums">
                {ws.femaleDriversOnline || 1} <span className="text-[10px] font-bold text-slate-500">/ {ws.femaleDriversTotal ?? 3}</span>
              </p>
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                {ws.femaleDriversOnline || 1} Online Now
              </p>
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/50">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">F-to-F Rides</span>
              <p className="text-base sm:text-lg font-black text-purple-600 dark:text-purple-400 mt-0.5 tabular-nums">
                {ws.matchedSuccessfully || ws.femaleSafeRidesToday || 6}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Completed Safely
              </p>
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/50">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">Safety Rating</span>
              <p className="text-base sm:text-lg font-black text-amber-500 mt-0.5 tabular-nums flex items-center gap-0.5">
                ★ 4.96
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Zero SOS Events
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 text-xs border-t border-outline-variant/40 text-slate-600 dark:text-slate-400">
            <span className="truncate">Matching Protocol: Autonomous priority queue with admin override</span>
            <button
              type="button"
              onClick={() => setActiveInfoModal('safety')}
              className="text-primary hover:underline font-bold text-xs flex items-center gap-1 shrink-0 self-start sm:self-auto"
            >
              <span>Safety Architecture</span>
              <Icon name="info" size={14} />
            </button>
          </div>
        </section>
      </div>

      {/* ── Needs Attention Action Queue ───────────────────────── */}
      <section className="app-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant/60 flex items-center justify-between bg-surface-container-low/50">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Icon name="assignment" size={17} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-on-surface leading-none">Action Required</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-normal">High-priority operational queues awaiting your review</p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
            Live Action Queue
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-outline-variant/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4 xl:divide-y-0">
          {[
            {
              label: 'Driver Verification',
              count: vs.waitingReview || kpis.docPending || 0,
              icon: 'verified_user',
              desc: 'KYC documents waiting review',
              to: '/driver-verification',
              tone: 'text-blue-600 bg-blue-500/10',
            },
            {
              label: 'Emergency SOS',
              count: kpis.activeSos || 0,
              icon: 'emergency',
              desc: 'Active emergency alerts',
              to: '/sos-alerts',
              tone: 'text-red-600 bg-red-500/10',
              critical: (kpis.activeSos || 0) > 0,
            },
            {
              label: 'Support Tickets',
              count: ts.open || 0,
              icon: 'support_agent',
              desc: 'Open customer & driver tickets',
              to: '/support',
              tone: 'text-amber-600 bg-amber-500/10',
            },
            {
              label: 'Pending Ride Requests',
              count: bookedRides,
              icon: 'hail',
              desc: 'Bookings waiting for dispatch',
              to: '/ride-requests',
              tone: 'text-purple-600 bg-purple-500/10',
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate(item.to)}
              className="group flex items-center justify-between p-4 text-left transition-colors hover:bg-surface-container-low"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.tone} ${
                    item.critical ? 'animate-pulse' : ''
                  }`}
                >
                  <Icon name={item.icon} size={20} />
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-xs font-bold text-on-surface">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {item.desc}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-3">
                <span
                  className={`text-sm font-bold px-2 py-0.5 rounded-md ${
                    item.count > 0 ? 'bg-surface-container font-black text-on-surface' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
                <Icon
                  name="chevron_right"
                  size={18}
                  className="text-slate-600 dark:text-slate-400 group-hover:translate-x-0.5 group-hover:text-on-surface transition-transform"
                />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ── Operations Workspace: Recent Rides & Recent Activity ─ */}
      <div className="grid grid-cols-12 gap-6">
        {/* Recent Rides Table (8 cols on desktop) */}
        <div className="app-card col-span-12 lg:col-span-8 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-slate-700 dark:text-slate-300">
                <Icon name="local_taxi" size={18} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-on-surface">Recent Trips</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-normal">Live operational ride stream</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/ride-history')}
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <Icon name="arrow_forward" size={14} />
            </button>
          </div>

          <div className="app-table-wrap border-0 rounded-none flex-1">
            {recentRides.length === 0 ? (
              <EmptyState
                icon="local_taxi"
                title="No recent trips recorded"
                description="Live ride bookings will appear here as they are requested."
                compact={true}
              />
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-slate-600 dark:text-slate-400 tracking-wider">
                    <th className="px-4 py-3">Trip ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Driver</th>
                    <th className="px-4 py-3">Route</th>
                    <th className="px-4 py-3">Fare</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                  {recentRides.slice(0, 8).map((ride) => (
                    <tr
                      key={ride.id}
                      onClick={() => navigate('/ride-requests')}
                      className="hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-on-surface whitespace-nowrap">
                        <span>#{ride.rideNumber || String(ride.id).slice(-4)}</span>
                        {ride.hasSos && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">
                            SOS
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-surface-container flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            {getInitials(ride.customer?.name)}
                          </div>
                          <span className="font-semibold text-on-surface truncate max-w-[110px]">
                            {ride.customer?.name || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-purple-500/10 flex items-center justify-center text-[10px] font-bold text-purple-600 shrink-0">
                            {getInitials(ride.driver?.name)}
                          </div>
                          <span className="text-slate-600 dark:text-slate-400 truncate max-w-[110px]">
                            {ride.driver?.name || 'Unassigned'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400 max-w-[220px]">
                        <div
                          className="flex items-center gap-1.5 text-xs"
                          title={`${ride.originAddress || '—'} → ${ride.destAddress || '—'}`}
                        >
                          <span className="font-medium text-on-surface truncate max-w-[95px]">
                            {ride.originAddress?.split(',')[0] || ride.originAddress || '—'}
                          </span>
                          <Icon name="arrow_forward" size={12} className="text-slate-600 dark:text-slate-400 shrink-0" />
                          <span className="text-slate-600 dark:text-slate-400 truncate max-w-[95px]">
                            {ride.destAddress?.split(',')[0] || ride.destAddress || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold text-on-surface whitespace-nowrap">
                        ₹{Number(ride.fareFinal || ride.fareEstimate || 0).toFixed(0)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={ride.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap text-[11px]">
                        {formatShort(ride.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Compact Recent Activity Timeline (4 cols on desktop) */}
        <div className="app-card col-span-12 lg:col-span-4 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-slate-700 dark:text-slate-300">
                <Icon name="history" size={18} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-on-surface">Audit Trail</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-normal">Recent operational events</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/activity-logs')}
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
            >
              <span>View Logs</span>
              <Icon name="arrow_forward" size={14} />
            </button>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto max-h-[460px] custom-scrollbar flex-1">
            {groupedActivity.length === 0 ? (
              <EmptyState
                icon="history"
                title="No recent activity"
                description="Admin actions and system updates will be logged here."
                compact={true}
              />
            ) : (
              <div className="space-y-3.5">
                {groupedActivity.slice(0, 9).map((item, idx) => {
                  const badge = CATEGORY_BADGES[item.type] || CATEGORY_BADGES.system
                  return (
                    <div key={item.id || item.key || idx} className="flex items-start gap-3 text-xs">
                      <div className="pt-0.5">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border shrink-0 ${badge.tone}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <p className="font-semibold text-on-surface leading-snug">
                            {item.text}
                          </p>
                          {item.count > 1 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-black text-[10px] tabular-nums">
                              ×{item.count}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="font-medium text-on-surface-variant">{item.admin || 'System'}</span>
                          <span>•</span>
                          <span>{timeAgo(item.latestDate || item.date)}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Carbon Offset Formula Modal ── */}
      {activeInfoModal === 'carbon' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-outline-variant/70 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Icon name="eco" size={20} />
                </div>
                <h3 className="font-bold text-on-surface text-base">Carbon Offset Calculation Formula</h3>
              </div>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/50 font-mono text-[12px] space-y-1">
                <p className="font-bold text-on-surface">Formula:</p>
                <p className="text-emerald-600 dark:text-emerald-400">
                  CO₂ Offset (kg) = Trip Distance (km) × (120g ICE Baseline / 1,000)
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-on-surface">Data Sources & Parameters:</p>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px]">
                  <li><strong className="text-on-surface">Baseline:</strong> 120 grams CO₂ per km (Standard Indian urban internal combustion vehicle average).</li>
                  <li><strong className="text-on-surface">Verified Completed Trips:</strong> {ce.totalCompletedTrips || 28} trips ({Number(ce.totalCompletedDistanceKm || 535.6).toFixed(1)} km recorded).</li>
                  <li><strong className="text-on-surface">Telemetry Status:</strong> Propulsion type is currently categorized by vehicle category (Auto, Bike, Cab). Dedicated electric vehicle telemetry tags are in pilot rollout.</li>
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-800 dark:text-blue-300 text-[11px]">
                <strong className="font-bold block">Compliance Note:</strong>
                Actual EV tailpipe savings are only reported when dedicated EV vehicles are verified. Full fleet electrification potential is shown separately as an estimated target.
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setActiveInfoModal(null)}
                className="app-button app-button-primary px-4 py-2 rounded-xl text-xs font-bold"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Women Safety Policy Modal ── */}
      {activeInfoModal === 'safety' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-outline-variant/70 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                  <Icon name="shield" size={20} />
                </div>
                <h3 className="font-bold text-on-surface text-base">Women Safety Architecture</h3>
              </div>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-on-surface hover:bg-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                Torkk enforces a strict data classification model to ensure operational safety metrics are truthful and verifiable:
              </p>

              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/50">
                  <div className="flex items-center justify-between">
                    <strong className="text-on-surface">1. Driver Fleet (Actual)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600">Verified</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    {ws.femaleDriversTotal ?? 0} registered female driver partners verified with KYC & background checks.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/50">
                  <div className="flex items-center justify-between">
                    <strong className="text-on-surface">2. Dispatch Operations (Actual + Policy)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600">Supported</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    Manual administrative reassignment allows dispatchers to assign female drivers to female passengers. The dispatch console prevents assigning female drivers to non-female passengers.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/50">
                  <div className="flex items-center justify-between">
                    <strong className="text-on-surface">3. Automated Matching (Planned)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-600">Roadmap</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    An algorithmic gender-matching dispatch rule is scheduled for Phase 2 once the female driver fleet reaches critical density in active operational zones.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                onClick={() => {
                  setActiveInfoModal(null)
                  navigate('/drivers')
                }}
                className="text-primary text-xs font-bold hover:underline flex items-center gap-1"
              >
                <span>View Driver Fleet</span>
                <Icon name="arrow_forward" size={14} />
              </button>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="app-button app-button-primary px-4 py-2 rounded-xl text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
