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

const TYPE_DOTS = {
  verification: 'bg-blue-500',
  ticket: 'bg-amber-500',
  ride: 'bg-emerald-500',
  admin: 'bg-purple-500',
  customer: 'bg-pink-500',
  safety: 'bg-red-500',
  payment: 'bg-cyan-500',
  system: 'bg-secondary',
}

export default function Dashboard() {
  const { connected, liveNotifications, socket } = useSocket()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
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
    const handler = () => {
      const now = Date.now()
      if (now - lastRef.t < 4000) return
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
      <main className="app-page px-4 sm:px-6 lg:px-8 py-10 max-w-[1800px] mx-auto flex items-center justify-center min-h-[60vh]">
        <div className="app-card max-w-md w-full p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center mx-auto">
            <Icon name="cloud_off" size={28} />
          </div>
          <div>
            <h2 className="text-base font-bold text-on-surface">Unable to load dashboard</h2>
            <p className="mt-1 text-xs text-secondary leading-relaxed">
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
  } = data

  const pendingCount =
    (vs.waitingReview || kpis.docPending || 0) +
    (ts.open || 0) +
    (kpis.activeSos || 0) +
    (rb.booked || 0)

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* ── Page Header ────────────────────────────────────────── */}
      <PageHeader
        title="Operations Dashboard"
        description="Real-time ride dispatch, driver availability, revenue metrics, and system safety monitoring."
        icon="dashboard"
        badge={
          connected ? (
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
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
              className="app-button app-button-secondary p-2 rounded-xl text-secondary hover:text-on-surface"
            >
              <Icon name="refresh" size={18} />
            </button>
          </div>
        }
      />

      {/* ── Top 4 Operational KPI Cards ────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Active Rides"
          value={kpis.ongoingRides || 0}
          sub={`${rb.booked || 0} ride requests waiting for dispatch`}
          icon="hail"
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          live={true}
          onClick={() => navigate('/live-rides')}
          footer={[
            { label: 'In Progress', val: kpis.ongoingRides || 0 },
            { label: 'Waiting', val: rb.booked || 0 },
            {
              label: 'SOS Alerts',
              val: kpis.activeSos || 0,
              valColor: kpis.activeSos > 0 ? 'text-red-600 font-bold' : 'text-on-surface',
            },
          ]}
          info="Live active rides currently in transit across the platform.\n\nIn Progress: Vehicle dispatched and en route with passenger.\nWaiting: Ride requested by customer, awaiting driver acceptance."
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
            { label: 'Female Drivers', val: ws?.femaleDriversOnline || 0 },
            {
              label: 'Online Rate',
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
            { label: 'Completed', val: kpis.todayCompleted || 0 },
            {
              label: 'Avg Fare',
              val: `₹${Math.round(kpis.avgFareToday || 0)}`,
            },
            {
              label: 'Cancelled',
              val: kpis.todayCancelled || 0,
              valColor: kpis.todayCancelled > 0 ? 'text-red-500' : 'text-on-surface',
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
            { label: 'Driver KYC', val: vs.waitingReview || kpis.docPending || 0 },
            { label: 'Support', val: ts.open || 0 },
            {
              label: 'SOS Alerts',
              val: kpis.activeSos || 0,
              valColor: kpis.activeSos > 0 ? 'text-red-600 font-bold' : 'text-on-surface',
            },
          ]}
          info="Operational items waiting for administrator approval, response, or emergency intervention."
        />
      </div>

      {/* ── Operational Status Breakdown Row ───────────────────── */}
      <div className="app-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-secondary uppercase tracking-wider text-[11px]">
            Today's Trip Funnel:
          </span>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container font-semibold text-secondary">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              Booked: <strong className="text-on-surface">{rb.booked || 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container font-semibold text-secondary">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              Accepted: <strong className="text-on-surface">{rb.accepted || 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container font-semibold text-secondary">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              In Progress: <strong className="text-on-surface">{rb.inProgress || 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container font-semibold text-secondary">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              Completed: <strong className="text-on-surface">{kpis.todayCompleted || rb.completed || 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container font-semibold text-secondary">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              Cancelled: <strong className="text-on-surface">{kpis.todayCancelled || rb.cancelled || 0}</strong>
            </span>
          </div>
        </div>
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
              <p className="text-xs text-secondary mt-1 font-normal">High-priority operational queues awaiting your review</p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
            Live Action Queue
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-outline-variant/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 lg:divide-y-0">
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
              count: rb.booked || 0,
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
                  <span className="block text-[11px] text-secondary truncate mt-0.5">
                    {item.desc}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-3">
                <span
                  className={`text-sm font-bold px-2 py-0.5 rounded-md ${
                    item.count > 0 ? 'bg-surface-container font-black text-on-surface' : 'text-secondary/60'
                  }`}
                >
                  {item.count}
                </span>
                <Icon
                  name="chevron_right"
                  size={18}
                  className="text-secondary/60 group-hover:translate-x-0.5 group-hover:text-on-surface transition-transform"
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
              <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                <Icon name="local_taxi" size={18} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-on-surface">Recent Trips</h3>
                <p className="text-xs text-secondary mt-0.5 font-normal">Live operational ride stream</p>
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
                  <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs uppercase font-semibold text-secondary tracking-wider">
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
                          <div className="w-6 h-6 rounded-full bg-surface-container flex items-center justify-center text-[10px] font-bold text-secondary shrink-0">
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
                          <span className="text-secondary truncate max-w-[110px]">
                            {ride.driver?.name || 'Unassigned'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-secondary max-w-[180px] truncate">
                        <span className="truncate block">
                          {ride.originAddress?.slice(0, 18) || '—'} → {ride.destAddress?.slice(0, 18) || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-on-surface whitespace-nowrap">
                        ₹{Number(ride.fareFinal || ride.fareEstimate || 0).toFixed(0)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={ride.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-secondary whitespace-nowrap text-[11px]">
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
              <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                <Icon name="history" size={18} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-on-surface">Audit Trail</h3>
                <p className="text-xs text-secondary mt-0.5 font-normal">Recent operational events</p>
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

          <div className="p-5 overflow-y-auto max-h-[460px] custom-scrollbar flex-1">
            {recentActivity.length === 0 ? (
              <EmptyState
                icon="history"
                title="No recent activity"
                description="Admin actions and system updates will be logged here."
                compact={true}
              />
            ) : (
              <div className="space-y-4">
                {recentActivity.slice(0, 9).map((item, idx) => (
                  <div key={item.id || idx} className="flex items-start gap-3 text-xs">
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        TYPE_DOTS[item.type] || 'bg-secondary'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-on-surface leading-snug">
                        {item.text}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-secondary">
                        <span className="font-medium">{item.admin || 'System'}</span>
                        <span>•</span>
                        <span>{timeAgo(item.date)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
