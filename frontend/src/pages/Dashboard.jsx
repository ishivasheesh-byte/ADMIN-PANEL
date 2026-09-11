import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { useSocket } from '../contexts/SocketContext'
import api from '../lib/api'

function getInitials(name) { return name ? name.split(' ').map(n => n[0]).join('') : '' }
function timeAgo(d) { if (!d) return ''; const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000); if (s < 60) return `${s}s ago`; if (s < 3600) return `${Math.floor(s / 60)}m ago`; return `${Math.floor(s / 3600)}h ago` }
function formatShort(d) { if (!d) return ''; return new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) }
function fmtDuration(sec) { if (!sec) return '—'; const m = Math.floor(sec / 60); return m > 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m` }

const STATUS_COLORS = {
  completed: 'bg-primary-fixed text-primary', in_progress: 'bg-surface-container-high text-on-surface',
  cancelled: 'bg-error-container text-error', requested: 'bg-primary-container text-on-primary-container',
  searching: 'bg-tertiary-container text-on-tertiary-container', driver_assigned: 'bg-secondary-container text-on-secondary-container',
}

const RIDE_TYPE_BADGE = {
  female_safe: 'bg-primary-container text-on-primary-container border-primary',
  standard: 'bg-surface-container-high text-on-surface border-outline-variant',
}

export default function Dashboard() {
  const { connected, sosAlerts, liveNotifications, socket } = useSocket()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [trendFilter, setTrendFilter] = useState('week')
  const [infoCard, setInfoCard] = useState(null)
  const abortRef = useRef(null)

  const fetchDashboard = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller
    try {
      setError(false)
      const { data: res } = await api.get('/analytics/dashboard', { signal: controller.signal })
      setData(res.data)
    } catch (err) {
      if (err.name !== 'CanceledError' && err.name !== 'AbortError') setError(true)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    fetchDashboard()
    const iv = setInterval(fetchDashboard, 60000)
    return () => { clearInterval(iv); if (abortRef.current) abortRef.current.abort() }
  }, [fetchDashboard])

  useEffect(() => {
    if (!socket) return
    const lastRef = { t: 0 }
    const handler = () => {
      const now = Date.now()
      if (now - lastRef.t < 5000) return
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
      <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-4">
          <Icon name="cloud_off" className="text-[48px] text-on-surface" />
          <p className="text-on-surface text-sm">Failed to load dashboard data</p>
          <button onClick={() => { setLoading(true); fetchDashboard() }}
            className="app-button app-button-primary px-4 py-2.5 rounded-btn text-sm font-bold">
            Retry
          </button>
        </div>
      </main>
    )
  }

  if (loading || !data) {
    return (
      <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
        <div className="animate-pulse space-y-6">
          <div className="h-10 w-full sm:w-96 bg-gray-200 rounded-card"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">{[1,2,3].map(i => <div key={i} className="h-44 bg-gray-200 rounded-card" />)}</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">{[1,2,3,4,5].map(i => <div key={i} className="h-24 bg-gray-200 rounded-card" />)}</div>
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-12 lg:col-span-7 h-72 bg-gray-200 rounded-card"></div>
            <div className="col-span-12 lg:col-span-5 h-72 bg-gray-200 rounded-card"></div>
          </div>
        </div>
      </main>
    )
  }

  const { kpis, rideBreakdown: rb, ticketStats: ts, verificationStats: vs, weeklyChart: wc, recentRides, recentActivity, ongoingRides, alerts, womenSafety: ws, rideTypeDistribution: rtd, driverDistribution: dd, safetyMonitoring: sm, weeklyFemaleSafeChart: wfsc } = data

  const totalTodayRides = (rb.booked || 0) + (rb.accepted || 0) + (rb.inProgress || 0) + (rb.completed || 0) + (rb.cancelled || 0)
  const maxWeekly = Math.max(...(wc.bookings || [1]), 1)
  const maxFemaleSafeWeek = Math.max(...(wfsc?.femaleSafe || [1]), 1)

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">

      <PageHeader
        title="Operational dashboard"
        description="Monitor ride safety, operations, and platform performance in real time."
        icon="dashboard"
        actions={<div className="flex flex-wrap items-center gap-2.5">
          {connected && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 bg-surface rounded-full border border-outline-variant/60 shadow-soft">
              <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse"></span>
              <span className="text-[10px] font-bold text-primary">LIVE</span>
            </span>
          )}
          {liveNotifications.length > 0 && (
            <span className="brand-gradient flex items-center gap-1.5 px-3.5 py-2 rounded-full shadow-soft">
              <Icon name="notifications" className="text-[14px]" />
              <span className="text-[10px] font-bold">{liveNotifications.length} alerts</span>
            </span>
          )}
        </div>}
      />

      <section className="app-card overflow-hidden border-red-200/70 dark:border-red-900/50">
        <div className="flex flex-col gap-3 border-b border-outline-variant/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300">
              <Icon name="priority_high" size={19} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-on-surface">Needs attention</h2>
              <p className="text-xs text-on-surface-variant">Operational queues that may need an admin response.</p>
            </div>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant">Live data only</span>
        </div>
        <div className="grid grid-cols-1 divide-y divide-outline-variant/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 lg:divide-y-0">
          {[
            { label: 'Active SOS alerts', value: kpis.activeSos, icon: 'emergency', tone: 'critical', to: '/sos-alerts' },
            { label: 'Pending verification', value: vs.waitingReview, icon: 'verified_user', tone: 'warning', to: '/driver-verification' },
            { label: 'High priority tickets', value: ts.high, icon: 'support_agent', tone: 'warning', to: '/support' },
            { label: 'Pending ride requests', value: rb.booked, icon: 'hail', tone: 'brand', to: '/ride-requests' },
            { label: 'Failed payments', value: null, icon: 'payment', tone: 'critical', to: '/payments' },
            { label: 'Expiring documents', value: null, icon: 'badge', tone: 'warning', to: '/driver-verification' },
            { label: 'High-risk AI alerts', value: null, icon: 'psychology', tone: 'critical', to: '/sos-alerts' },
            { label: 'Delayed rides', value: null, icon: 'schedule', tone: 'warning', to: '/live-rides' },
          ].map((item) => {
            const tone = item.tone === 'critical'
              ? 'text-red-600 bg-red-50 dark:bg-red-950/30 dark:text-red-300'
              : item.tone === 'warning'
                ? 'text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300'
                : 'text-indigo-700 bg-indigo-50 dark:bg-indigo-950/30 dark:text-indigo-300'
            return (
              <button key={item.label} type="button" onClick={() => navigate(item.to)} className="group flex items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-container-low">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon name={item.icon} size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-on-surface">{item.label}</span>
                  <span className="mt-0.5 block text-[11px] text-on-surface-variant">{item.value === null ? 'Not tracked by API' : `${item.value} requiring attention`}</span>
                </span>
                <Icon name="arrow_forward" size={17} className="text-on-surface-variant transition-transform group-hover:translate-x-0.5" />
              </button>
            )
          })}
        </div>
      </section>

      {/* ── Top KPI Cards (3) ──────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            key: 'revenue',
            label: 'Revenue',
            icon: 'payments',
            iconBg: 'bg-primary-fixed',
            iconColor: 'text-primary',
            value: `₹${(kpis.todayRevenue || 0).toLocaleString('en-IN')}`,
            valueColor: 'text-primary',
            sub: "Today's Revenue",
            footer: [
              { label: 'This Week', val: `₹${(kpis.todayRevenue * 7 || 0).toLocaleString('en-IN')}` },
            ],
            info: "Total revenue from completed ride payments today.\n\nThis Week is an extrapolated estimate (Today × 7).",
          },
          {
            key: 'operations',
            label: 'Live Operations',
            icon: 'hail',
            iconBg: 'bg-surface-container-high',
            iconColor: 'text-on-surface',
            value: kpis.todayRides || 0,
            valueColor: 'text-on-surface',
            sub: 'Active Rides',
            live: true,
            footer: [
              { label: 'Ongoing', val: kpis.ongoingRides || 0, valColor: 'text-primary' },
              { label: 'Waiting', val: rb.booked || 0, valColor: 'text-on-surface' },
              { label: 'SOS', val: kpis.activeSos || 0, valColor: 'text-error' },
            ],
            info: "Total rides created today across all statuses (requested, searching, assigned, in-progress, completed, cancelled).\n\nOngoing: Rides currently in-progress with a driver and customer.\n\nWaiting: Ride requests that haven't been assigned a driver yet.\n\nSOS: Active emergency alerts on ongoing rides.",
          },
          {
            key: 'safety',
            label: 'Women Safety',
            icon: 'shield',
            iconBg: 'bg-pink-100',
            iconColor: 'text-pink-700',
            badge: 'SIGNATURE',
            value: ws?.femaleSafeRidesToday || 0,
            valueColor: 'text-pink-700',
            sub: 'Female Safe Rides Today',
            footer: [
              { label: 'Drivers Online', val: ws?.femaleDriversOnline || 0, valColor: 'text-pink-700' },
              { label: 'Match Rate', val: `${ws?.safetyMatchRate || 0}%`, valColor: 'text-pink-700' },
            ],
            info: "Female Safe Rides: Today's rides where a female customer was matched with a female driver.\n\nDrivers Online: Female drivers currently online and available for matching.\n\nMatch Rate: Percentage of female safe ride requests that were successfully matched with a female driver. A low rate indicates shortage of female drivers in peak areas.",
          },
        ].map((card, i) => (
          <div key={i}
            onClick={() => setInfoCard(infoCard === card.key ? null : card.key)}
            className={`app-card ${card.key === 'revenue' || card.key === 'safety' ? 'brand-kpi' : ''} p-6 hover:-translate-y-0.5 hover:shadow-card-hover transition-all duration-200 cursor-pointer relative overflow-hidden flex flex-col`}>
            {card.badge && <div className="absolute top-0 right-0 w-24 h-24 bg-pink-100/40 rounded-bl-[48px]"></div>}
            <div className="flex items-start justify-between gap-4 relative">
              <div>
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  {card.label}
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  {card.badge && <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-pink-600 text-white">{card.badge}</span>}
                  {card.live && <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse"></span><span className="text-[9px] font-bold text-primary">LIVE</span></span>}
                </div>
              </div>
              <div className="flex items-center gap-2 relative">
                <button onClick={(e) => { e.stopPropagation(); setInfoCard(infoCard === card.key ? null : card.key) }}
                  className="w-6 h-6 rounded-full bg-gray-100 dark:bg-surface-container-lowest flex items-center justify-center text-gray-500 hover:bg-gray-200 transition-colors">
                  <span className="text-[11px] font-bold">i</span>
                </button>
                <div className={`w-10 h-10 rounded-mini flex items-center justify-center ${card.iconBg}`}>
                  <Icon name={card.icon} className={`text-[20px] ${card.iconColor}`} />
                </div>
              </div>
            </div>
            <p className={`text-3xl font-bold leading-none mt-5 relative ${card.valueColor}`}>{card.value}</p>
            <p className="text-xs text-gray-500 mt-2 relative">{card.sub}</p>
            {card.footer && (
              <>
                <div className="flex-1"></div>
                <div className="flex items-center gap-4 mt-5 pt-4 border-t border-outline-variant/60 relative">
                  {card.footer.map((f, fi) => (
                    <div key={fi}>
                      <p className={`text-[10px] uppercase tracking-wider font-medium text-gray-400 ${f.labelColor || ''}`}>{f.label}</p>
                      <p className={`text-sm font-bold mt-0.5 ${f.valColor || card.valueColor}`}>{f.val}</p>
                    </div>
                  )).reduce((acc, el, fi) => {
                    if (fi > 0) acc.push(<div key={`sep-${fi}`} className="w-px h-9 bg-outline-variant/50"></div>);
                    acc.push(el);
                    return acc;
                  }, [])}
                </div>
              </>
            )}
            {infoCard === card.key && (
              <div className="mt-4 p-3 rounded-mini bg-surface-container-low border border-outline-variant text-[11px] text-on-surface leading-relaxed whitespace-pre-line relative" onClick={(e) => e.stopPropagation()}>
                {card.info}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ── Ride Breakdown Row ──────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Booked', value: rb.booked || 0, color: 'text-tertiary', accent: 'bg-tertiary' },
          { label: 'Accepted', value: rb.accepted || 0, color: 'text-on-surface', accent: 'bg-on-surface-variant' },
          { label: 'In Progress', value: rb.inProgress || 0, color: 'text-blue-600', accent: 'bg-blue-500' },
          { label: 'Completed', value: rb.completed || 0, color: 'text-primary', accent: 'bg-primary' },
          { label: 'Cancelled', value: rb.cancelled || 0, color: 'text-error', accent: 'bg-error' },
        ].map((item, i) => (
          <div key={i} className="app-card p-4 text-center relative overflow-hidden hover:-translate-y-0.5 hover:shadow-card-hover transition-all duration-200">
            <div className={`absolute top-0 inset-x-0 h-1 ${item.accent}`}></div>
            <p className={`text-2xl font-bold leading-none mt-2 ${item.color}`}>{item.value}</p>
            <p className="text-xs font-semibold text-gray-500 mt-2">{item.label}</p>
          </div>
        ))}
      </div>

      {/* ── Revenue Analytics + Women Safety Analytics ──────── */}
      <div className="grid grid-cols-12 gap-6">

        {/* Revenue Analytics Chart */}
        <div className="app-card col-span-12 lg:col-span-7 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-on-surface">Revenue Analytics</h3>
              <p className="text-xs text-gray-500 mt-0.5">Daily revenue and ride count</p>
            </div>
            <div className="flex gap-1 bg-surface-container-low rounded-btn p-1">
              {['today', 'week', 'month'].map(f => (
                <button key={f} onClick={() => setTrendFilter(f)}
                  className={`px-3.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200 ${trendFilter === f ? 'bg-white dark:bg-surface-container-highest text-primary shadow-soft' : 'text-gray-500 hover:text-on-surface'}`}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="px-5 sm:px-6 py-6 h-72 relative">
            <div className="absolute inset-x-6 bottom-10 top-12 flex items-end justify-between gap-1.5">
              {(wc.bookings || []).map((val, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                  <div className="w-full flex gap-0.5 items-end" style={{ height: '100%' }}>
                    <div className="flex-1 bg-primary rounded-t" style={{ height: `${(val / maxWeekly) * 100}%`, minHeight: val > 0 ? '4px' : '0' }} title={`Bookings: ${val}`} />
                    <div className="flex-1 bg-primary-fixed-dim rounded-t" style={{ height: `${((wc.completed?.[i] || 0) / maxWeekly) * 100}%`, minHeight: (wc.completed?.[i] || 0) > 0 ? '4px' : '0' }} title={`Completed: ${wc.completed?.[i] || 0}`} />
                    <div className="flex-1 bg-error-container rounded-t" style={{ height: `${((wc.cancelled?.[i] || 0) / maxWeekly) * 100}%`, minHeight: (wc.cancelled?.[i] || 0) > 0 ? '4px' : '0' }} title={`Cancelled: ${wc.cancelled?.[i] || 0}`} />
                  </div>
                </div>
              ))}
            </div>
            <div className="absolute bottom-3 left-6 right-6 border-t border-outline-variant pt-2 flex justify-between text-[10px] text-gray-500 font-semibold uppercase">
              {(wc.days || []).map(d => <span key={d}>{d}</span>)}
            </div>
            <div className="absolute top-5 right-6 flex items-center gap-4 text-[10px] font-medium text-gray-500">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-primary"></span>Bookings</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-primary-fixed-dim"></span>Completed</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-error-container"></span>Cancelled</span>
            </div>
          </div>
        </div>

        {/* Women Safety Analytics */}
        <div className="app-card col-span-12 lg:col-span-5 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60 bg-pink-50/60 dark:bg-pink-50/5 flex justify-between items-center">
            <div>
              <div className="flex items-center gap-2">
                <Icon name="shield" className="text-[16px] text-pink-700" />
                <h3 className="text-sm font-semibold text-pink-700">Women Safety Analytics</h3>
              </div>
              <p className="text-xs text-pink-700/70 mt-0.5">Female rider ↔ female driver matching performance</p>
            </div>
            <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-pink-600 text-white shrink-0">SIGNATURE</span>
          </div>
          <div className="p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Today's Female Requests", value: ws?.femaleSafeRidesToday || 0 },
                { label: 'Matched Successfully', value: ws?.matchedSuccessfully || 0 },
                { label: 'Waiting for Female Driver', value: ws?.waitingForFemaleDriver || 0 },
                { label: 'Converted to Normal', value: ws?.convertedToNormal || 0 },
              ].map((item, i) => (
                <div key={i} className="bg-gray-50 dark:bg-surface-container-low rounded-mini p-4 hover:bg-pink-50 dark:hover:bg-pink-50/10 transition-colors duration-200">
                  <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">{item.label}</p>
                  <p className="text-xl font-bold text-pink-700 leading-none mt-2">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="bg-pink-50 dark:bg-pink-50/10 rounded-mini p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-pink-700 uppercase tracking-wider">Average Matching Time</p>
                <p className="text-[11px] text-gray-500 mt-1">Time to assign female driver</p>
              </div>
              <p className="text-2xl font-bold text-pink-700 leading-none">18s</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-2">Weekly Female Safe Rides</p>
              <div className="flex items-end gap-1 h-16">
                {(wfsc?.femaleSafe || []).map((val, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center">
                    <div className="w-full bg-pink-400 rounded-t hover:bg-pink-500 transition-colors" style={{ height: `${(val / maxFemaleSafeWeek) * 100}%`, minHeight: val > 0 ? '3px' : '0' }} title={`${wfsc.days[i]}: ${val}`} />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-[9px] text-gray-400 mt-1.5">
                {(wfsc?.days || []).map(d => <span key={d}>{d}</span>)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Driver Distribution + Ride Distribution + Safety ── */}
      <div className="grid grid-cols-12 gap-6">

        {/* Driver Distribution Doughnut */}
        <div className="app-card col-span-12 lg:col-span-4 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60">
            <h3 className="text-sm font-semibold text-on-surface">Driver Distribution</h3>
            <p className="text-xs text-gray-500 mt-0.5">By gender across platform</p>
          </div>
          <div className="p-5 sm:p-6 flex flex-col items-center gap-4">
            <div className="relative w-32 h-32">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" fill="none" r="16" stroke="var(--color-outline-variant)" strokeWidth="3" />
                <circle cx="18" cy="18" fill="none" r="16" stroke="var(--color-tertiary)" strokeWidth="3"
                  strokeDasharray={`${dd?.femalePct || 0}, ${100 - (dd?.femalePct || 0)}`} strokeDashoffset="0" />
                <circle cx="18" cy="18" fill="none" r="16" stroke="var(--color-primary)" strokeWidth="3"
                  strokeDasharray={`${dd?.malePct || 0}, ${100 - (dd?.malePct || 0)}`} strokeDashoffset={`-${dd?.femalePct || 0}`} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold text-on-surface leading-none">{dd?.female + dd?.male || 0}</span>
                <span className="text-[9px] text-gray-500 font-semibold mt-0.5">TOTAL</span>
              </div>
            </div>
            <div className="w-full space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-pink-500"></span><span className="text-gray-600">Female Drivers</span></div>
                <div className="flex items-center gap-2"><span className="font-bold text-on-surface">{dd?.female || 0}</span><span className="text-gray-400 text-[10px]">{dd?.femalePct || 0}%</span></div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-primary"></span><span className="text-gray-600">Male Drivers</span></div>
                <div className="flex items-center gap-2"><span className="font-bold text-on-surface">{dd?.male || 0}</span><span className="text-gray-400 text-[10px]">{dd?.malePct || 0}%</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Ride Distribution */}
        <div className="app-card col-span-12 lg:col-span-4 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60">
            <h3 className="text-sm font-semibold text-on-surface">Ride Distribution</h3>
            <p className="text-xs text-gray-500 mt-0.5">Today's rides by type</p>
          </div>
          <div className="p-5 sm:p-6 flex flex-col items-center gap-4">
            <div className="relative w-32 h-32">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                {(() => {
                  const total = (rtd?.standard || 0) + (rtd?.femaleSafe || 0) || 1
                  const femalePct = ((rtd?.femaleSafe || 0) / total) * 100
                  const standardPct = ((rtd?.standard || 0) / total) * 100
                  return (
                    <>
                      <circle cx="18" cy="18" fill="none" r="16" stroke="var(--color-outline-variant)" strokeWidth="3" />
                      {femalePct > 0 && <circle cx="18" cy="18" fill="none" r="16" stroke="var(--color-primary)" strokeWidth="3" strokeDasharray={`${femalePct}, ${100 - femalePct}`} strokeDashoffset="0" />}
                      {standardPct > 0 && <circle cx="18" cy="18" fill="none" r="16" stroke="var(--color-surface-container-high)" strokeWidth="3" strokeDasharray={`${standardPct}, ${100 - standardPct}`} strokeDashoffset={`-${femalePct}`} />}
                    </>
                  )
                })()}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold text-on-surface leading-none">{totalTodayRides}</span>
                <span className="text-[9px] text-gray-500 font-semibold mt-0.5">TOTAL</span>
              </div>
            </div>
            <div className="w-full space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-primary"></span><span className="text-gray-600">Female Safe Rides</span></div>
                <div className="flex items-center gap-2"><span className="font-bold text-on-surface">{rtd?.femaleSafe || 0}</span><span className="text-gray-400 text-[10px]">{((rtd?.femaleSafe || 0) / (((rtd?.standard || 0) + (rtd?.femaleSafe || 0)) || 1) * 100).toFixed(0)}%</span></div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-surface-container-high"></span><span className="text-gray-600">Standard Rides</span></div>
                <div className="flex items-center gap-2"><span className="font-bold text-on-surface">{rtd?.standard || 0}</span><span className="text-gray-400 text-[10px]">{((rtd?.standard || 0) / (((rtd?.standard || 0) + (rtd?.femaleSafe || 0)) || 1) * 100).toFixed(0)}%</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Safety Monitoring */}
        <div className="app-card col-span-12 lg:col-span-4 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60">
            <div className="flex items-center gap-2">
              <Icon name="health_and_safety" className="text-[16px] text-error" />
              <h3 className="text-sm font-semibold text-on-surface">Safety Monitoring</h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">Emergency and SOS overview</p>
          </div>
          <div className="p-5 sm:p-6 space-y-3">
            {[
              { label: 'SOS Active', value: sm?.sosActive || 0, color: 'text-error', dot: 'bg-error', live: true },
              { label: 'Emergency Calls', value: sm?.emergencyCalls || 0, color: 'text-on-surface', dot: 'bg-on-surface' },
              { label: 'Safety Escalations', value: sm?.safetyEscalations || 0, color: 'text-on-surface', dot: 'bg-on-surface-variant' },
              { label: 'Resolved Today', value: sm?.resolvedToday || 0, color: 'text-primary', dot: 'bg-primary' },
            ].map((item, i) => (
              <div key={i} className="bg-gray-50 dark:bg-surface-container-low rounded-mini px-4 py-3 flex justify-between items-center hover:bg-surface-container-low dark:hover:bg-surface-container-high transition-colors duration-200">
                <div className="flex items-center gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${item.dot} ${item.live ? 'animate-pulse' : ''}`}></span>
                  <span className="text-xs font-semibold text-gray-600">{item.label}</span>
                </div>
                <span className={`text-lg font-bold ${item.color}`}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Tickets + Verification + Ongoing ────────────────── */}
      <div className="grid grid-cols-12 gap-6">
        {/* Open Tickets */}
        <div className="app-card col-span-12 lg:col-span-3 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-on-surface">Open Tickets</h3>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-surface-container text-on-surface">{ts.open || 0}</span>
          </div>
          <div className="space-y-2.5">
            {[
              { label: 'Open', value: ts.open || 0, color: 'text-error' },
              { label: 'In Progress', value: ts.inProgress || 0, color: 'text-on-surface' },
              { label: 'High Priority', value: ts.high || 0, color: 'text-error' },
              { label: 'Resolved Today', value: ts.resolvedToday || 0, color: 'text-primary' },
            ].map((item, i) => (
              <div key={i} className="bg-gray-50 dark:bg-surface-container-low rounded-mini px-4 py-2.5 flex justify-between items-center">
                <span className="text-xs text-gray-600">{item.label}</span>
                <span className={`text-sm font-bold ${item.color}`}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Pending Verification */}
        <div className="app-card col-span-12 lg:col-span-3 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-on-surface">Driver Verification</h3>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-surface-container text-on-surface">{(vs.waitingReview || 0) + (vs.documentsMissing || 0)}</span>
          </div>
          <div className="space-y-2.5">
            {[
              { label: 'Waiting Review', value: vs.waitingReview || 0, color: 'text-on-surface' },
              { label: 'Rejected', value: vs.rejected || 0, color: 'text-error' },
              { label: 'Approved Today', value: vs.approvedToday || 0, color: 'text-primary' },
            ].map((item, i) => (
              <div key={i} className="bg-gray-50 dark:bg-surface-container-low rounded-mini px-4 py-2.5 flex justify-between items-center">
                <span className="text-xs text-gray-600">{item.label}</span>
                <span className={`text-sm font-bold ${item.color}`}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Ongoing Rides */}
        <div className="app-card col-span-12 lg:col-span-6 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-on-surface">Ongoing Rides</h3>
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse"></span><span className="text-[9px] font-bold text-primary">{ongoingRides?.length || 0} LIVE</span></span>
          </div>
          <div className="max-h-48 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
            {(!ongoingRides || ongoingRides.length === 0) ? (
              <p className="text-center text-xs text-gray-500 py-6">No ongoing rides</p>
            ) : ongoingRides.map((ride) => (
              <div key={ride.id} className="px-5 sm:px-6 py-3 border-b border-outline-variant/60 hover:bg-gray-50 dark:hover:bg-surface-container-low transition-colors cursor-pointer flex items-center gap-3">
                <span className="text-[10px] font-mono text-tertiary font-bold shrink-0">#{ride.rideNumber}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold truncate text-on-surface">{ride.driver?.name} → {ride.customer?.name}</p>
                    <span className={`text-[7px] font-black px-1.5 py-0.5 rounded border shrink-0 ${
                      ride.rideType === 'female_safe' ? 'bg-primary-container text-on-primary-container border-primary' : 'bg-surface-container-high text-on-surface border-outline-variant'
                    }`}>
                      {ride.rideType === 'female_safe' ? 'FEMALE SAFE' : 'STANDARD'}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 truncate">{ride.originAddress?.slice(0, 25)}...</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] font-bold text-primary">{fmtDuration(ride.duration)}</p>
                  <p className="text-[10px] text-gray-500">{formatShort(ride.startedAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Recent Activity + Recent Rides ──────────────────── */}
      <div className="grid grid-cols-12 gap-6">
        {/* Recent Activity */}
        <div className="app-card col-span-12 lg:col-span-4 overflow-hidden flex flex-col">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60 flex justify-between items-center shrink-0">
            <h3 className="text-sm font-semibold text-on-surface">Recent Activity</h3>
            <button className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors">View All</button>
          </div>
          <div className="px-5 sm:px-6 py-3 max-h-80 overflow-y-auto flex-1" style={{ scrollbarWidth: 'thin' }}>
            <div className="space-y-0">
              {(recentActivity || []).slice(0, 10).map((item, i) => {
                const TYPE_DOT = {
                  verification: 'bg-primary',
                  ticket: 'bg-on-surface-variant',
                  ride: 'bg-on-surface',
                  admin: 'bg-tertiary',
                  customer: 'bg-pink-500',
                  safety: 'bg-error',
                  payment: 'bg-primary-fixed-dim',
                }
                return (
                  <div key={item.id || i} className="flex gap-3 py-2.5 relative">
                    <div className="flex flex-col items-center shrink-0">
                      <div className={`w-3 h-3 rounded-full z-10 mt-1 ${TYPE_DOT[item.type] || 'bg-outline-variant'}`}></div>
                      {i < Math.min((recentActivity || []).length, 10) - 1 && (
                        <div className="w-[1.5px] flex-1 bg-outline-variant/60 mt-1"></div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pb-1">
                      <p className="text-xs font-semibold text-on-surface leading-snug">{item.text}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] text-gray-500">{item.admin || 'System'}</span>
                        <span className="text-[10px] text-gray-400">·</span>
                        <span className="text-[10px] text-gray-500">{timeAgo(item.date)}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Recent Rides Table */}
        <div className="app-card col-span-12 lg:col-span-8 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/60 flex justify-between items-center">
            <h3 className="text-sm font-semibold text-on-surface">Recent Rides</h3>
            <button className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors">View All</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 dark:bg-surface-container-low">
                  {['Ride ID', 'Customer', 'Driver', 'Type', 'Route', 'Fare', 'Payment', 'Status', 'Time'].map(h => (
                    <th key={h} className="px-4 py-2.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {(recentRides || []).slice(0, 8).map(ride => (
                  <tr key={ride.id} className="hover:bg-gray-50 dark:hover:bg-surface-container-low transition-colors cursor-pointer">
                    <td className="px-4 py-3">
                      <span className="text-xs font-mono font-bold text-tertiary whitespace-nowrap">#{ride.rideNumber}</span>
                      {ride.hasSos && <span className="ml-1.5 text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-error text-on-error">SOS</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-pink-100 flex items-center justify-center text-[9px] font-bold text-pink-600 shrink-0">{getInitials(ride.customer?.name)}</div>
                        <span className="text-xs font-semibold truncate max-w-[90px] text-on-surface">{ride.customer?.name || '—'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-surface-container-high flex items-center justify-center text-[9px] font-bold text-on-surface shrink-0">{getInitials(ride.driver?.name)}</div>
                        <span className="text-xs truncate max-w-[90px] text-on-surface">{ride.driver?.name || '—'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${RIDE_TYPE_BADGE[ride.rideType] || RIDE_TYPE_BADGE.standard}`}>
                        {ride.rideType === 'female_safe' ? 'FEMALE MATCH' : 'STANDARD'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 max-w-[110px] truncate">{ride.originAddress?.slice(0, 12)} → {ride.destAddress?.slice(0, 12)}</td>
                    <td className="px-4 py-3 text-xs font-bold text-on-surface whitespace-nowrap">₹{Number(ride.fareFinal || ride.fareEstimate || 0).toFixed(0)}</td>
                    <td className="px-4 py-3"><span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-surface-container uppercase text-on-surface whitespace-nowrap">{ride.paymentMethod || '—'}</span></td>
                    <td className="px-4 py-3"><span className={`text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS_COLORS[ride.status] || 'bg-surface-container text-on-surface'}`}>{ride.status?.replace(/_/g, ' ')}</span></td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatShort(ride.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

    </main>
  )
}
