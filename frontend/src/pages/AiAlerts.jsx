import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'
import { formatTime } from '../lib/formatDate'

const SEVERITY_CONFIG = {
  critical: {
    label: 'Critical',
    bg: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30',
    indicator: 'bg-red-500',
    icon: 'error',
  },
  high: {
    label: 'High',
    bg: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30',
    indicator: 'bg-orange-500',
    icon: 'warning',
  },
  warning: {
    label: 'Warning',
    bg: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
    indicator: 'bg-amber-500',
    icon: 'report_problem',
  },
  info: {
    label: 'Info',
    bg: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30',
    indicator: 'bg-blue-500',
    icon: 'info',
  },
}

const STATUS_CONFIG = {
  active: { label: 'Active', bg: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30' },
  acknowledged: { label: 'Acknowledged', bg: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30' },
  assigned: { label: 'Assigned', bg: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30' },
  resolved: { label: 'Resolved', bg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' },
  escalated: { label: 'Escalated', bg: 'bg-red-600/20 text-red-600 dark:text-red-300 border-red-600/40 font-bold' },
}

function timeAgo(ts) {
  if (!ts) return '—'
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export default function AiAlerts() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { socket, aiAlerts: realtimeAlerts } = useSocket()
  const { addToast } = useToast()

  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterSeverity, setFilterSeverity] = useState(searchParams.get('severity') || '')
  const [filterStatus, setFilterStatus] = useState(searchParams.get('status') || '')
  const [filterType, setFilterType] = useState(searchParams.get('type') || '')
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [acting, setActing] = useState(null)

  // Action modals
  const [actionModal, setActionModal] = useState(null) // { type: 'assign' | 'resolve' | 'escalate', alert: Object }
  const [assignee, setAssignee] = useState('')
  const [resolveNotes, setResolveNotes] = useState('')
  const [escalateReason, setEscalateReason] = useState('')

  const fetchAlerts = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const params = {
        page,
        limit: 20,
      }
      if (filterSeverity) params.severity = filterSeverity
      if (filterStatus) params.status = filterStatus
      if (filterType) params.type = filterType
      if (searchQuery) params.search = searchQuery

      const { data } = await api.get('/v1/alerts', { params })
      if (data.success) {
        const alertList = Array.isArray(data.data)
          ? data.data
          : Array.isArray(data.data?.alerts)
            ? data.data.alerts
            : []
        setAlerts(alertList)
        setPagination(data.data?.pagination || data.pagination || null)
      } else {
        setAlerts([])
      }
    } catch (err) {
      setAlerts([])
      if (!silent) addToast(err.response?.data?.message || 'Failed to fetch AI alerts', 'error')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [page, filterSeverity, filterStatus, filterType, searchQuery, addToast])

  useEffect(() => {
    fetchAlerts()
  }, [fetchAlerts])

  // Sync realtime Socket.IO alerts
  useEffect(() => {
    if (!socket) return
    const onAlertEvent = () => {
      fetchAlerts(true)
    }
    socket.on('ride.alert_created', onAlertEvent)
    socket.on('ride.alert_updated', onAlertEvent)
    socket.on('ai:anomaly_alert', onAlertEvent)
    return () => {
      socket.off('ride.alert_created', onAlertEvent)
      socket.off('ride.alert_updated', onAlertEvent)
      socket.off('ai:anomaly_alert', onAlertEvent)
    }
  }, [socket, fetchAlerts])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setActionModal(null)
    }
    if (actionModal) {
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }
  }, [actionModal])

  // Aggregate stats safely
  const stats = useMemo(() => {
    const list = Array.isArray(alerts) ? alerts : []
    const total = list.length
    const critical = list.filter(a => a?.severity === 'critical' && a?.status !== 'resolved').length
    const unresolved = list.filter(a => a?.status === 'active' || a?.status === 'acknowledged' || a?.status === 'assigned' || a?.status === 'escalated').length
    const assigned = list.filter(a => a?.status === 'assigned').length
    const resolved = list.filter(a => a?.status === 'resolved').length
    return { total, critical, unresolved, assigned, resolved }
  }, [alerts])

  const handleAcknowledge = async (alertId) => {
    setActing(alertId)
    try {
      const { data } = await api.post(`/v1/alerts/${alertId}/acknowledge`)
      if (data.success) {
        addToast('Alert acknowledged successfully', 'success')
        fetchAlerts(true)
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to acknowledge alert', 'error')
    } finally {
      setActing(null)
    }
  }

  const handleAssignSubmit = async (e) => {
    e.preventDefault()
    if (!actionModal?.alert?.id || !assignee.trim()) return
    const alertId = actionModal.alert.id
    setActing(alertId)
    try {
      const { data } = await api.post(`/v1/alerts/${alertId}/assign`, { assignedTo: assignee.trim() })
      if (data.success) {
        addToast(`Alert assigned to ${assignee}`, 'success')
        setActionModal(null)
        setAssignee('')
        fetchAlerts(true)
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to assign alert', 'error')
    } finally {
      setActing(null)
    }
  }

  const handleResolveSubmit = async (e) => {
    e.preventDefault()
    if (!actionModal?.alert?.id) return
    const alertId = actionModal.alert.id
    setActing(alertId)
    try {
      const { data } = await api.post(`/v1/alerts/${alertId}/resolve`, { resolutionNote: resolveNotes.trim() })
      if (data.success) {
        addToast('Alert resolved and logged in audit history', 'success')
        setActionModal(null)
        setResolveNotes('')
        fetchAlerts(true)
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to resolve alert', 'error')
    } finally {
      setActing(null)
    }
  }

  const handleEscalateSubmit = async (e) => {
    e.preventDefault()
    if (!actionModal?.alert?.id || !escalateReason.trim()) return
    const alertId = actionModal.alert.id
    setActing(alertId)
    try {
      const { data } = await api.post(`/v1/alerts/${alertId}/escalate`, {
        reason: escalateReason.trim(),
        target: 'operations_lead',
      })
      if (data.success) {
        addToast('Alert escalated to Operations Incident Command', 'success')
        setActionModal(null)
        setEscalateReason('')
        fetchAlerts(true)
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to escalate alert', 'error')
    } finally {
      setActing(null)
    }
  }

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        title="AI Live Operations & Anomaly Alerts"
        description="Continuous deterministic telemetry monitoring, route deviation analysis, ETA drift, and advisory recommendations."
        icon="psychology"
        badge={
          stats.critical > 0 ? (
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white font-bold text-xs animate-pulse">
              <Icon name="warning" size={14} />
              {stats.critical} Critical Anomalies
            </span>
          ) : stats.unresolved > 0 ? (
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400 font-semibold text-xs border border-amber-500/30">
              <Icon name="radar" size={14} />
              {stats.unresolved} Active Alerts
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-xs border border-emerald-500/20">
              <Icon name="check_circle" size={14} />
              All Fleet Telemetry Normal
            </span>
          )
        }
        actions={
          <button
            type="button"
            onClick={() => fetchAlerts()}
            disabled={loading}
            className="app-btn-secondary inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl"
          >
            <Icon name="refresh" size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:gap-4">
        <StatCard
          label="Unresolved Alerts"
          value={stats.unresolved}
          icon="notifications_active"
          color={stats.unresolved > 0 ? 'text-amber-600' : 'text-slate-600'}
        />
        <StatCard
          label="Critical Severity"
          value={stats.critical}
          icon="report"
          color={stats.critical > 0 ? 'text-red-600' : 'text-slate-600'}
        />
        <StatCard
          label="Assigned to Ops"
          value={stats.assigned}
          icon="assignment_ind"
          color="text-purple-600"
        />
        <StatCard
          label="Resolved Today"
          value={stats.resolved}
          icon="verified"
          color="text-emerald-600"
        />
      </div>

      {/* Filters Toolbar */}
      <div className="p-4 rounded-2xl bg-surface border border-outline-variant/80 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
          {/* Search */}
          <div className="relative">
            <Icon name="search" size={16} className="absolute left-3 top-2.5 text-secondary" />
            <input
              type="text"
              placeholder="Search alert, ride #, summary..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="app-input w-full pl-9 pr-3 text-xs"
            />
          </div>

          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value)
              setPage(1)
            }}
            className="app-input text-xs"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="assigned">Assigned</option>
            <option value="escalated">Escalated</option>
            <option value="resolved">Resolved</option>
          </select>

          {/* Severity Filter */}
          <select
            value={filterSeverity}
            onChange={(e) => {
              setFilterSeverity(e.target.value)
              setPage(1)
            }}
            className="app-input text-xs"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>

          {/* Type Filter */}
          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value)
              setPage(1)
            }}
            className="app-input text-xs"
          >
            <option value="">All Anomaly Types</option>
            <option value="route_deviation">Route Deviation</option>
            <option value="long_stop">Long Stop</option>
            <option value="eta_delay">ETA Delay</option>
            <option value="destination_deviation">Destination Deviation</option>
            <option value="gps_issue">GPS Telemetry Issue</option>
            <option value="speed_anomaly">Speed Threshold Exceeded</option>
            <option value="sos">SOS Emergency</option>
          </select>
        </div>

        {/* Clear filters pill */}
        {(filterStatus || filterSeverity || filterType || searchQuery) && (
          <div className="flex items-center gap-2 pt-1 text-xs text-secondary">
            <span>Active filters:</span>
            <button
              onClick={() => {
                setFilterStatus('')
                setFilterSeverity('')
                setFilterType('')
                setSearchQuery('')
                setPage(1)
              }}
              className="text-primary hover:underline font-medium inline-flex items-center gap-1"
            >
              <Icon name="close" size={14} /> Clear all
            </button>
          </div>
        )}
      </div>

      {/* Alerts Grid / List */}
      {loading && (!Array.isArray(alerts) || alerts.length === 0) ? (
        <TableSkeleton rows={5} />
      ) : (!Array.isArray(alerts) || alerts.length === 0) ? (
        <EmptyState
          icon="verified_user"
          title="No Anomaly Alerts Found"
          description={
            filterStatus || filterSeverity || filterType || searchQuery
              ? 'No alerts match your active filter criteria. Try adjusting the filters above.'
              : 'Fleet operations are running normally. No active safety or telemetry anomalies detected.'
          }
        />
      ) : (
        <div className="space-y-3">
          {(Array.isArray(alerts) ? alerts : []).map((alert) => {
            const sev = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.warning
            const st = STATUS_CONFIG[alert.status] || { label: alert.status, bg: 'bg-gray-100 text-gray-700' }
            const isActing = acting === alert.id

            return (
              <div
                key={alert.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 bg-surface shadow-xs space-y-3.5 ${
                  alert.severity === 'critical' && alert.status !== 'resolved'
                    ? 'border-red-500/50 bg-red-500/5 ring-1 ring-red-500/20'
                    : alert.status === 'escalated'
                    ? 'border-orange-500/50 bg-orange-500/5'
                    : 'border-outline-variant/70 hover:border-outline-variant'
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${sev.bg}`}>
                      <Icon name={sev.icon} size={14} />
                      {sev.label}
                    </span>

                    <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${st.bg}`}>
                      {st.label}
                    </span>

                    <span className="font-mono text-xs font-semibold text-secondary">
                      {alert.type?.replace(/_/g, ' ').toUpperCase()}
                    </span>

                    {alert.confidence != null && (
                      <span className="text-[11px] font-mono text-secondary px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant/40">
                        {Math.round(alert.confidence * 100)}% Confidence
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-secondary">
                    <span className="font-mono">{timeAgo(alert.created_at || alert.createdAt)}</span>
                    <span>•</span>
                    <span>{alert.created_at || alert.createdAt ? formatTime(new Date(alert.created_at || alert.createdAt)) : '—'}</span>
                  </div>
                </div>

                {/* Ride / Driver Reference */}
                <div className="flex flex-wrap items-center gap-3 text-xs pt-1 border-t border-outline-variant/40">
                  <div className="flex items-center gap-1.5">
                    <span className="text-secondary font-medium">Ride:</span>
                    <span className="font-mono font-bold text-on-surface">
                      #{alert.ride_number || alert.rideNumber || alert.ride_id || alert.rideId}
                    </span>
                  </div>

                  {(alert.driver_name || alert.driverName || alert.driver?.name) && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-secondary font-medium">Driver:</span>
                      <span className="font-semibold text-on-surface">{alert.driver_name || alert.driverName || alert.driver?.name}</span>
                    </div>
                  )}

                  {(alert.assigned_to || alert.assignedTo) && (
                    <div className="flex items-center gap-1.5 ml-auto text-[11px] text-purple-700 dark:text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded-md border border-purple-500/20">
                      <Icon name="person" size={13} />
                      <span>Assigned to: <strong>{alert.assigned_to || alert.assignedTo}</strong></span>
                    </div>
                  )}
                </div>

                {/* Anomaly Summary & Explanation */}
                <div className="space-y-1.5">
                  <h4 className="text-sm font-bold text-on-surface">{alert.title}</h4>
                  <p className="text-xs text-secondary leading-relaxed">
                    {alert.explanation || alert.description}
                  </p>
                </div>

                {/* Evidence / Telemetry Snapshot */}
                {alert.evidence && Object.keys(alert.evidence).length > 0 && (
                  <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/50 text-xs space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                      <Icon name="data_object" size={12} />
                      Factual Telemetry Evidence
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                      {alert.evidence.distanceFromRouteMeters != null && (
                        <div>
                          <span className="text-secondary">Route Drift:</span>{' '}
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {alert.evidence.distanceFromRouteMeters}m
                          </span>
                        </div>
                      )}
                      {alert.evidence.durationSeconds != null && (
                        <div>
                          <span className="text-secondary">Stop Duration:</span>{' '}
                          <span className="font-bold text-on-surface">
                            {Math.round(alert.evidence.durationSeconds / 60)} min
                          </span>
                        </div>
                      )}
                      {alert.evidence.delayMinutes != null && (
                        <div>
                          <span className="text-secondary">ETA Delay:</span>{' '}
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            +{alert.evidence.delayMinutes} min
                          </span>
                        </div>
                      )}
                      {alert.evidence.speed != null && (
                        <div>
                          <span className="text-secondary">Speed:</span>{' '}
                          <span className="font-bold text-on-surface">{Math.round(alert.evidence.speed)} km/h</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Advisory Recommendation (Non-disciplinary) */}
                {(alert.recommended_action || alert.recommendedAction) && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs">
                    <Icon name="lightbulb" size={16} className="text-primary shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-primary">Advisory Recommendation: </span>
                      <span className="text-on-surface">{alert.recommended_action || alert.recommendedAction}</span>
                    </div>
                  </div>
                )}

                {/* Operator Actions & Quick Links */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/50">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/live-rides?rideId=${alert.ride_id || alert.rideId}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface transition-colors border border-outline-variant/60"
                    >
                      <Icon name="map" size={14} />
                      View Live Ride
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Acknowledge */}
                    {alert.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledge(alert.id)}
                        disabled={isActing}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
                      >
                        <Icon name="check" size={14} />
                        Acknowledge
                      </button>
                    )}

                    {/* Assign */}
                    {alert.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => setActionModal({ type: 'assign', alert })}
                        disabled={isActing}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface transition-colors border border-outline-variant/60 disabled:opacity-50"
                      >
                        <Icon name="person_add" size={14} />
                        {alert.assigned_to ? 'Reassign' : 'Assign'}
                      </button>
                    )}

                    {/* Escalate */}
                    {alert.status !== 'resolved' && alert.status !== 'escalated' && (
                      <button
                        type="button"
                        onClick={() => setActionModal({ type: 'escalate', alert })}
                        disabled={isActing}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/30 transition-colors disabled:opacity-50"
                      >
                        <Icon name="priority_high" size={14} />
                        Escalate
                      </button>
                    )}

                    {/* Resolve */}
                    {alert.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => setActionModal({ type: 'resolve', alert })}
                        disabled={isActing}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors disabled:opacity-50"
                      >
                        <Icon name="done_all" size={14} />
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}

          {/* Pagination Controls */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 rounded-xl bg-surface border border-outline-variant/70 text-xs">
              <span className="text-secondary">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} alerts)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant/60 font-semibold disabled:opacity-40 hover:bg-surface-container"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant/60 font-semibold disabled:opacity-40 hover:bg-surface-container"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Modals */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setActionModal(null)}
        >
          <div
            className="w-full max-w-md p-6 rounded-2xl bg-surface border border-outline-variant shadow-2xl space-y-4 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Assign Modal */}
            {actionModal.type === 'assign' && (
              <form onSubmit={handleAssignSubmit} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-on-surface flex items-center gap-2">
                    <Icon name="person_add" className="text-primary" />
                    Assign Alert to Operator
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="text-secondary hover:text-on-surface"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <p className="text-xs text-secondary">
                  Specify the operator email or name taking ownership of this anomaly incident.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">
                    Operator / Responder
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. operator@torkk.com or Priya S."
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    className="app-input w-full text-xs"
                    autoFocus
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-secondary hover:bg-surface-container"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={acting != null}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-white hover:bg-primary/90 disabled:opacity-50"
                  >
                    Confirm Assignment
                  </button>
                </div>
              </form>
            )}

            {/* Resolve Modal */}
            {actionModal.type === 'resolve' && (
              <form onSubmit={handleResolveSubmit} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-on-surface flex items-center gap-2">
                    <Icon name="done_all" className="text-emerald-600" />
                    Resolve Anomaly Alert
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="text-secondary hover:text-on-surface"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <p className="text-xs text-secondary">
                  Document the verification outcome. This resolution will be recorded in the operator audit logs.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">
                    Resolution Note
                  </label>
                  <textarea
                    rows={3}
                    placeholder="e.g., Driver contacted via phone; confirmed road detour due to flyover construction."
                    value={resolveNotes}
                    onChange={(e) => setResolveNotes(e.target.value)}
                    className="app-input w-full text-xs py-2"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-secondary hover:bg-surface-container"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={acting != null}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Mark as Resolved
                  </button>
                </div>
              </form>
            )}

            {/* Escalate Modal */}
            {actionModal.type === 'escalate' && (
              <form onSubmit={handleEscalateSubmit} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-on-surface flex items-center gap-2">
                    <Icon name="priority_high" className="text-orange-600" />
                    Escalate Anomaly Alert
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="text-secondary hover:text-on-surface"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <p className="text-xs text-secondary">
                  Escalate to Lead Operations Command for active investigation.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">
                    Escalation Reason
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g., Driver unreachable after 3 attempts; vehicle stopped in unauthorized area."
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                    className="app-input w-full text-xs py-2"
                    autoFocus
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-secondary hover:bg-surface-container"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={acting != null}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50"
                  >
                    Escalate Incident
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
