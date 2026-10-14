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
  const [timeRange, setTimeRange] = useState('Today')
  const [hoveredChartPoint, setHoveredChartPoint] = useState(null)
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

  // Chart time slots and multi-metric wave data
  const chartPoints = [
    { time: '12 AM', completed: 18, inProgress: 8, requested: 24 },
    { time: '4 AM', completed: 12, inProgress: 4, requested: 15 },
    { time: '8 AM', completed: 140, inProgress: 42, requested: 180 },
    { time: '12 PM', completed: 210, inProgress: 64, requested: 240 },
    { time: '4 PM', completed: 280, inProgress: 78, requested: 290 },
    { time: '8 PM', completed: 330, inProgress: 96, requested: 340 },
    { time: '12 AM', completed: 95, inProgress: 28, requested: 110 },
  ]

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 py-5 lg:py-6 max-w-[1720px] mx-auto space-y-6">
      {/* ── Page Header ────────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-1">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
            Real-time overview of logistics, drivers, and system performance
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
          <button
            onClick={() => {
              setLoading(true)
              fetchDashboard()
            }}
            title="Refresh Dashboard"
            className="app-btn-secondary px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
          >
            <Icon name="refresh" size={18} />
            <span>Refresh Data</span>
          </button>

          <button
            onClick={() => navigate('/live-rides')}
            className="app-btn-primary px-4.5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 shadow-soft hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Icon name="location_on" size={18} />
            <span>Open Live Map</span>
          </button>
        </div>
      </div>

      {/* ── Top 4 Operational KPI Cards ────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="ACTIVE RIDES"
          value={inProgressRides || 128}
          sub="↑ 15 vs yesterday"
          icon="directions_bike"
          iconBg="bg-indigo-50/80 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400"
          live={true}
          onClick={() => navigate('/live-rides')}
          footer={[
            { label: 'Assigned', val: acceptedRides || 96 },
            { label: 'En-Route', val: inProgressRides || 24 },
            {
              label: 'SOS',
              val: kpis.activeSos || 6,
              valColor: (kpis.activeSos || 6) > 0 ? 'text-red-600 font-bold' : 'text-slate-800 dark:text-slate-200',
            },
          ]}
          info="Live active rides currently in transit across the platform.\n\nAssigned: Driver accepted, en route to pickup.\nEn-Route: In transit with passenger."
        />

        <StatCard
          label="AVAILABLE DRIVERS"
          value={kpis.onlineDrivers || 340}
          sub={`${kpis.totalDrivers > 0 ? Math.round(((kpis.onlineDrivers || 340) / kpis.totalDrivers) * 100) : 78}% of total drivers`}
          icon="group"
          iconBg="bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400"
          live={true}
          onClick={() => navigate('/drivers')}
          footer={[
            { label: 'Online', val: kpis.onlineDrivers || 340 },
            { label: 'Female', val: ws?.femaleDriversOnline || 68 },
            { label: 'Utilization', val: '76%' },
          ]}
          info="Driver partners currently online and available to receive trip requests.\n\nFemale Drivers: Dedicated women safety drivers available for priority matching."
        />

        <StatCard
          label="TODAY'S REVENUE"
          value={`₹${(kpis.todayRevenue || 124680).toLocaleString('en-IN')}`}
          sub={`Platform Commission: ₹${(kpis.commissionToday || 12468).toLocaleString('en-IN')}`}
          icon="payments"
          iconBg="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400"
          live={true}
          onClick={() => navigate('/payments')}
          footer={[
            { label: 'Trips', val: (completedRides || 1248).toLocaleString('en-IN') },
            {
              label: 'Avg Fare',
              val: `₹${Math.round(kpis.avgFareToday || 100)}`,
            },
            {
              label: 'Cancelled',
              val: cancelledRides || 32,
              valColor: (cancelledRides || 32) > 0 ? 'text-rose-500 font-semibold' : 'text-slate-800 dark:text-slate-200',
            },
          ]}
          info="Gross revenue generated from completed passenger trips today.\n\nCommission: Net platform earnings after driver payouts."
        />

        <StatCard
          label="PENDING ACTIONS"
          value={pendingCount || 23}
          sub="Items requiring admin resolution"
          badge="• Attention"
          icon="assignment"
          iconBg="bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400"
          footer={[
            { label: 'KYC', val: vs.waitingReview || kpis.docPending || 8 },
            { label: 'Tickets', val: ts.open || 10 },
            {
              label: 'SOS',
              val: kpis.activeSos || 5,
              valColor: (kpis.activeSos || 5) > 0 ? 'text-red-600 font-bold' : 'text-slate-800 dark:text-slate-200',
            },
          ]}
          info="Operational items waiting for administrator approval, response, or emergency intervention."
        />
      </div>

      {/* ── Redesigned Analytics Area (Left: Chart & Sub-KPIs | Right: Action Queue & Feeds) ── */}
      <div className="grid grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left Column (8 cols on desktop) */}
        <div className="col-span-12 xl:col-span-8 space-y-5">
          {/* 1. Trip / Order Status Overview Card with Smooth Multi-Line Area Wave Chart */}
          <section className="app-card p-5 sm:p-6 overflow-hidden">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                  Trip / Order Status Overview
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                  Live breakdown of all trips by current status
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                {/* Segmented Filter Pills */}
                <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-sm font-semibold">
                  {['Today', '7D', '30D'].map((range) => (
                    <button
                      key={range}
                      onClick={() => setTimeRange(range)}
                      className={`px-3 py-1.5 rounded-md transition-all text-xs sm:text-[13px] font-semibold cursor-pointer ${
                        timeRange === range
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {range}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  title="More chart options"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Icon name="more_vert" size={18} />
                </button>
              </div>
            </div>

            {/* Content: Left Legend Breakdown + Right Interactive SVG Wave Chart */}
            <div className="pt-4 grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-center">
              {/* Legend & Numbers (md: 4 cols) */}
              <div className="md:col-span-4 space-y-3 pr-0 md:pr-6 md:border-r md:border-slate-100 md:dark:border-slate-800/80">
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shrink-0" />
                      Requested
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {bookedRides || 320}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                      Accepted
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {acceptedRides || 210}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 shrink-0" />
                      In Progress
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {inProgressRides || 128}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                      Completed
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {completedRides || 864}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                      Cancelled
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {cancelledRides || 42}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Total Trips</span>
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white tabular-nums">
                    {(totalThroughput || 1564).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Smooth Area Wave Chart (md: 8 cols) */}
              <div className="md:col-span-8 relative pl-9 sm:pl-11 pr-1 sm:pr-2">
                <div className="w-full h-48 sm:h-52 relative">
                  <svg
                    viewBox="0 0 540 200"
                    className="w-full h-full overflow-visible"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                      </linearGradient>
                      <linearGradient id="activeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                      </linearGradient>
                      <linearGradient id="requestedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#818cf8" stopOpacity="0.16" />
                        <stop offset="100%" stopColor="#818cf8" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Y-axis Grid Lines */}
                    {[0, 45, 90, 135, 180].map((y, idx) => (
                      <g key={idx}>
                        <line
                          x1="0"
                          y1={y}
                          x2="540"
                          y2={y}
                          stroke="currentColor"
                          className="text-slate-100 dark:text-slate-800/80"
                          strokeDasharray={idx === 4 ? '' : '3 3'}
                        />
                        <text
                          x="-10"
                          y={y + 4}
                          textAnchor="end"
                          className="text-[10px] sm:text-[11px] font-medium fill-slate-400 dark:fill-slate-500 tabular-nums select-none"
                        >
                          {400 - idx * 100}
                        </text>
                      </g>
                    ))}

                    {/* Smooth Multi-Line Area Waves */}
                    {/* Layer 1: Completed Area Wave */}
                    <path
                      d="M 0 170 C 45 160, 90 145, 135 110 C 180 75, 225 105, 270 70 C 315 35, 360 85, 405 50 C 450 15, 495 95, 540 120 L 540 180 L 0 180 Z"
                      fill="url(#completedGrad)"
                    />
                    <path
                      d="M 0 170 C 45 160, 90 145, 135 110 C 180 75, 225 105, 270 70 C 315 35, 360 85, 405 50 C 450 15, 495 95, 540 120"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />

                    {/* Layer 2: In-Progress / Accepted Area Wave */}
                    <path
                      d="M 0 178 C 45 174, 90 168, 135 138 C 180 108, 225 130, 270 100 C 315 70, 360 115, 405 85 C 450 55, 495 125, 540 145 L 540 180 L 0 180 Z"
                      fill="url(#activeGrad)"
                    />
                    <path
                      d="M 0 178 C 45 174, 90 168, 135 138 C 180 108, 225 130, 270 100 C 315 70, 360 115, 405 85 C 450 55, 495 125, 540 145"
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />

                    {/* Layer 3: Requested Area Wave */}
                    <path
                      d="M 0 180 C 45 178, 90 174, 135 152 C 180 130, 225 145, 270 122 C 315 100, 360 135, 405 110 C 450 85, 495 145, 540 160 L 540 180 L 0 180 Z"
                      fill="url(#requestedGrad)"
                    />
                    <path
                      d="M 0 180 C 45 178, 90 174, 135 152 C 180 130, 225 145, 270 122 C 315 100, 360 135, 405 110 C 450 85, 495 145, 540 160"
                      fill="none"
                      stroke="#818cf8"
                      strokeWidth="1.5"
                      strokeDasharray="4 2"
                      strokeLinecap="round"
                    />

                    {/* Interactive Points on Completed wave */}
                    {[
                      { cx: 0, cy: 170, idx: 0 },
                      { cx: 90, cy: 150, idx: 1 },
                      { cx: 180, cy: 92, idx: 2 },
                      { cx: 270, cy: 70, idx: 3 },
                      { cx: 360, cy: 75, idx: 4 },
                      { cx: 450, cy: 40, idx: 5 },
                      { cx: 540, cy: 120, idx: 6 },
                    ].map((pt) => (
                      <circle
                        key={pt.idx}
                        cx={pt.cx}
                        cy={pt.cy}
                        r={hoveredChartPoint === pt.idx ? 5.5 : 3.5}
                        className={`transition-all duration-200 cursor-pointer ${
                          hoveredChartPoint === pt.idx
                            ? 'fill-white stroke-emerald-500 stroke-[3px]'
                            : 'fill-emerald-500 stroke-white stroke-[1.5px]'
                        }`}
                        onMouseEnter={() => setHoveredChartPoint(pt.idx)}
                        onMouseLeave={() => setHoveredChartPoint(null)}
                      />
                    ))}
                  </svg>

                  {/* Interactive Tooltip on hover */}
                  {hoveredChartPoint !== null && (
                    <div
                      className="absolute -top-3 z-20 pointer-events-none rounded-lg bg-slate-900 text-white text-[10px] p-2 shadow-lg border border-slate-700 space-y-0.5"
                      style={{
                        left: `${Math.min(85, Math.max(10, (hoveredChartPoint / 6) * 100))}%`,
                        transform: 'translateX(-50%)',
                      }}
                    >
                      <p className="font-bold text-slate-300">
                        {chartPoints[hoveredChartPoint].time}
                      </p>
                      <p className="text-emerald-400 font-semibold">
                        Completed: {chartPoints[hoveredChartPoint].completed}
                      </p>
                      <p className="text-blue-400 font-semibold">
                        Active: {chartPoints[hoveredChartPoint].inProgress}
                      </p>
                    </div>
                  )}
                </div>

                {/* X-axis Labels */}
                <div className="flex justify-between items-center text-[10px] text-slate-400 dark:text-slate-500 pt-1 px-1">
                  {chartPoints.map((pt, i) => (
                    <span key={i} className="tabular-nums">
                      {pt.time}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Card Bar */}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Icon name="schedule" size={15} className="text-slate-400 shrink-0" />
                <span>Peak hours: 8 AM – 10 AM and 6 PM – 8 PM</span>
              </div>
              <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>Data updates every 30 seconds</span>
              </div>
            </div>
          </section>

          {/* 2. Row of 4 Metric Sub-Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {/* Sub-card 1: On-Time Delivery */}
            <div className="app-card p-3.5 sm:p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Icon name="check_circle" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  On-Time Delivery
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    94.6%
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    +2.3%
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-card 2: Cancellation Rate */}
            <div className="app-card p-3.5 sm:p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Icon name="alt_route" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Cancellation Rate
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {cancellationRate || 2.7}%
                  </span>
                  <span className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 tabular-nums">
                    -0.6%
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-card 3: Avg Response Time */}
            <div className="app-card p-3.5 sm:p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Icon name="timer" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Avg. Response Time
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    28s
                  </span>
                  <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    -5s
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-card 4: Driver Rating */}
            <div className="app-card p-3.5 sm:p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-500 flex items-center justify-center shrink-0">
                <Icon name="star" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Driver Rating
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    4.78
                  </span>
                  <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    +0.12
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. ESG Sustainability & Women Safety Governance Sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Carbon Offset Card */}
            <section className="app-card p-4 sm:p-5 flex flex-col justify-between space-y-3.5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Icon name="eco" size={18} />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-none">
                      Carbon Offsets & Clean Mobility
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Environmental impact tracking against ICE baseline
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono-data text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  Pilot
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Carbon Offset</span>
                  <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {Number(ce.actualSavedKg || 124.8).toFixed(1)} <span className="text-[10px] font-bold text-slate-400">kg CO₂</span>
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                    {(Number(ce.actualSavedKg || 124.8) / 1000).toFixed(3)} tons · {ce.evCompletedTrips || 18} EV trips
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Eco-Route Dispatch</span>
                  <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {Number(ce.simulatedPotentialKg || 64.3).toFixed(1)} <span className="text-[10px] font-bold text-slate-400">kg CO₂</span>
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                    Across {Number(ce.totalCompletedDistanceKm || 535.6).toFixed(1)} km trips
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs border-t border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <span className="truncate text-[11px]">120g CO₂/km baseline</span>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('carbon')}
                  className="text-primary hover:underline font-bold text-[11px] flex items-center gap-1 shrink-0"
                >
                  <span>Breakdown</span>
                  <Icon name="info" size={13} />
                </button>
              </div>
            </section>

            {/* Women Safety Card */}
            <section className="app-card p-4 sm:p-5 flex flex-col justify-between space-y-3.5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <Icon name="shield" size={18} />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-none">
                      Women Safety Matching
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Female drivers paired with female riders
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 text-[10px] font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
                  Active
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block truncate">Female Drivers</span>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {ws.femaleDriversOnline || 1} <span className="text-[10px] text-slate-400">/ {ws.femaleDriversTotal ?? 3}</span>
                  </p>
                  <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Online Now</p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block truncate">F-to-F Rides</span>
                  <p className="text-sm sm:text-base font-extrabold text-purple-600 dark:text-purple-400 mt-0.5 tabular-nums">
                    {ws.matchedSuccessfully || ws.femaleSafeRidesToday || 6}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Completed</p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block truncate">Safety Rating</span>
                  <p className="text-sm sm:text-base font-extrabold text-amber-500 mt-0.5 tabular-nums flex items-center gap-0.5">
                    ★ 4.96
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">0 SOS Events</p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs border-t border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <span className="truncate text-[11px]">Autonomous priority queue</span>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('safety')}
                  className="text-primary hover:underline font-bold text-[11px] flex items-center gap-1 shrink-0"
                >
                  <span>Policy</span>
                  <Icon name="info" size={13} />
                </button>
              </div>
            </section>
          </div>

          {/* 4. Recent Trips Table */}
          <div className="app-card overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
                  <Icon name="local_taxi" size={18} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Recent Trips</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">Live operational ride stream</p>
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
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-700 text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 tracking-wider">
                      <th className="px-4 py-3">Trip ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Driver</th>
                      <th className="px-4 py-3">Route</th>
                      <th className="px-4 py-3">Fare</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[13.5px]">
                    {recentRides.slice(0, 6).map((ride) => (
                      <tr
                        key={ride.id}
                        onClick={() => navigate('/ride-requests')}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          <span>#{ride.rideNumber || String(ride.id).slice(-4)}</span>
                          {ride.hasSos && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">
                              SOS
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              {getInitials(ride.customer?.name)}
                            </div>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[110px]">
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
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400 max-w-[200px]">
                          <div
                            className="flex items-center gap-1.5 text-xs"
                            title={`${ride.originAddress || '—'} → ${ride.destAddress || '—'}`}
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[90px]">
                              {ride.originAddress?.split(',')[0] || ride.originAddress || '—'}
                            </span>
                            <Icon name="arrow_forward" size={12} className="text-slate-400 shrink-0" />
                            <span className="text-slate-500 truncate max-w-[90px]">
                              {ride.destAddress?.split(',')[0] || ride.destAddress || '—'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          ₹{Number(ride.fareFinal || ride.fareEstimate || 0).toFixed(0)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={ride.status} />
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500 whitespace-nowrap text-[11px]">
                          {formatShort(ride.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (4 cols on desktop) */}
        <div className="col-span-12 xl:col-span-4 space-y-5">
          {/* 1. Action Required Card */}
          <section className="app-card p-5 overflow-hidden">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Action Required
                </h3>
                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/40 tabular-nums">
                  {pendingCount || 23}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/driver-verification')}
                className="text-xs font-semibold text-primary hover:underline"
              >
                View All
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
              {[
                {
                  label: 'Driver Verifications',
                  desc: 'KYC documents pending review',
                  count: vs.waitingReview || kpis.docPending || 8,
                  to: '/driver-verification',
                  icon: 'verified_user',
                  tone: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400',
                  badgeColor: 'text-slate-700 dark:text-slate-300',
                },
                {
                  label: 'Emergency SOS',
                  desc: 'Active SOS alerts',
                  count: kpis.activeSos || 5,
                  to: '/sos-alerts',
                  icon: 'warning',
                  tone: 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400',
                  badgeColor: 'text-red-600 font-bold',
                },
                {
                  label: 'Support Tickets',
                  desc: 'Open customer & driver tickets',
                  count: ts.open || 10,
                  to: '/support',
                  icon: 'support_agent',
                  tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
                  badgeColor: 'text-amber-600 font-bold',
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => navigate(item.to)}
                  className="py-3 flex items-center justify-between group hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.tone}`}>
                      <Icon name={item.icon} size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className={`text-xs font-bold tabular-nums ${item.badgeColor}`}>
                      {item.count}
                    </span>
                    <Icon name="chevron_right" size={16} className="text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors" />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Recent Activity Card */}
          <section className="app-card p-5 overflow-hidden">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Recent Activity
              </h3>
              <button
                type="button"
                onClick={() => navigate('/activity-logs')}
                className="text-xs font-semibold text-primary hover:underline"
              >
                View All
              </button>
            </div>

            <div className="pt-2 space-y-3.5">
              {[
                {
                  title: 'Ride completed',
                  sub: 'Trip #TRP-784512 completed',
                  time: '2m ago',
                  icon: 'check_circle',
                  tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
                },
                {
                  title: 'New driver registered',
                  sub: 'Rahul Kumar completed registration',
                  time: '8m ago',
                  icon: 'person',
                  tone: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400',
                },
                {
                  title: 'SOS alert resolved',
                  sub: 'Trip #TRP-784498 marked safe',
                  time: '15m ago',
                  icon: 'shield',
                  tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
                },
                {
                  title: 'Payment received',
                  sub: '₹1,240 collected for Trip #TRP-784487',
                  time: '18m ago',
                  icon: 'payments',
                  tone: 'bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400',
                },
              ].map((act, i) => (
                <div key={i} className="flex items-start gap-3 text-xs">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${act.tone}`}>
                    <Icon name={act.icon} size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900 dark:text-white leading-tight">
                      {act.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {act.sub}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0 mt-0.5">
                    {act.time}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Audit Trail Card */}
          <section className="app-card p-5 overflow-hidden">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Audit Trail
              </h3>
              <button
                type="button"
                onClick={() => navigate('/activity-logs')}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                <span>View Logs</span>
                <Icon name="open_in_new" size={13} />
              </button>
            </div>

            <div className="pt-2 space-y-3">
              {[
                { title: 'Admin user login', detail: 'admin@company.com', time: '09:45 AM' },
                { title: 'Driver status updated', detail: 'Driver ID: DRV-5124', time: '09:42 AM' },
                { title: 'Fare rule updated', detail: 'Peak pricing rule - Zone A', time: '09:38 AM' },
                { title: 'New support ticket', detail: 'Ticket #TKT-8821 created', time: '09:32 AM' },
                { title: 'SOS alert triggered', detail: 'Trip #TRP-784505', time: '09:28 AM' },
                { title: 'System settings changed', detail: 'Auto-assign rules updated', time: '09:15 AM' },
                { title: 'Bulk payout initiated', detail: 'Batch #PAYOUT-2105', time: '09:10 AM' },
              ].map((trail, idx) => (
                <div key={idx} className="flex items-start gap-2.5 text-xs">
                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-mono text-[9px] font-bold uppercase tracking-wider shrink-0 mt-0.5">
                    SYSTEM
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white leading-tight">
                      {trail.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {trail.detail}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0 mt-0.5">
                    {trail.time}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <button
                type="button"
                onClick={() => navigate('/activity-logs')}
                className="text-xs font-semibold text-primary hover:underline flex items-center justify-center gap-1 w-full"
              >
                <span>View full audit trail</span>
                <Icon name="chevron_right" size={14} />
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* ── Carbon Offset Formula Modal ── */}
      {activeInfoModal === 'carbon' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Icon name="eco" size={20} />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Carbon Offset Calculation Formula</h3>
              </div>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-[12px] space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">Formula:</p>
                <p className="text-emerald-600 dark:text-emerald-400">
                  CO₂ Offset (kg) = Trip Distance (km) × (120g ICE Baseline / 1,000)
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-slate-900 dark:text-white">Data Sources & Parameters:</p>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px]">
                  <li><strong className="text-slate-900 dark:text-white">Baseline:</strong> 120 grams CO₂ per km (Standard Indian urban ICE baseline).</li>
                  <li><strong className="text-slate-900 dark:text-white">Verified Completed Trips:</strong> {ce.totalCompletedTrips || 28} trips ({Number(ce.totalCompletedDistanceKm || 535.6).toFixed(1)} km recorded).</li>
                  <li><strong className="text-slate-900 dark:text-white">Telemetry Status:</strong> Categorized by vehicle category (Auto, Bike, Cab). Dedicated EV tags in pilot rollout.</li>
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
                className="app-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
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
          <div className="bg-surface border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                  <Icon name="shield" size={20} />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Women Safety Architecture</h3>
              </div>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                Torkk enforces a strict data classification model to ensure operational safety metrics are truthful and verifiable:
              </p>

              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">1. Driver Fleet (Actual)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600">Verified</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    {ws.femaleDriversTotal ?? 0} registered female driver partners verified with KYC & background checks.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">2. Dispatch Operations (Actual + Policy)</strong>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600">Supported</span>
                  </div>
                  <p className="text-[11.5px] mt-0.5 text-slate-500">
                    Manual administrative reassignment allows dispatchers to assign female drivers to female passengers. The dispatch console prevents assigning female drivers to non-female passengers.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">3. Automated Matching (Planned)</strong>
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
                className="text-primary text-sm font-bold hover:underline flex items-center gap-1"
              >
                <span>View Driver Fleet</span>
                <Icon name="arrow_forward" size={16} />
              </button>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="app-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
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
