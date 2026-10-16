import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { useSos } from '../contexts/SosContext'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/PageHeader'
import { formatDateTime } from '../lib/formatDate'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

export default function SosAlerts() {
  const { socket } = useSocket()
  const { refetchSos } = useSos()
  const { addToast } = useToast()
  const [events, setEvents] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [acting, setActing] = useState(null)
  const [resolveModal, setResolveModal] = useState(null)
  const [resolveNotes, setResolveNotes] = useState('')

  const showToast = (msg, type = 'success') => {
    addToast(msg, type)
  }

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/sos/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  const fetchEvents = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const params = { page, limit: 15 }
        if (filterStatus) params.status = filterStatus
        const { data } = await api.get('/sos', { params })
        if (data.success) {
          setEvents(data.data)
          setPagination(data.pagination)
          setLoadError('')
        } else if (!silent) {
          setLoadError('Unable to load SOS alerts')
        }
      } catch {
        if (!silent) {
          setLoadError('Unable to load SOS alerts')
          showToast('Failed to load SOS events', 'error')
        }
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [page, filterStatus]
  )

  useEffect(() => {
    const refreshLiveData = () => {
      fetchStats()
      fetchEvents(true)
    }
    // The first request must not be silent: it owns the initial loading state.
    // A silent request previously left the skeleton visible until Refresh ran.
    fetchStats()
    fetchEvents()
    const iv = setInterval(refreshLiveData, 8000)
    return () => clearInterval(iv)
  }, [fetchStats, fetchEvents])

  useEffect(() => {
    if (!socket) return
    const refresh = () => {
      fetchStats()
      fetchEvents(true)
    }
    socket.on('db:change', refresh)
    socket.on('sos:alert', refresh)
    return () => {
      socket.off('db:change', refresh)
      socket.off('sos:alert', refresh)
    }
  }, [socket, fetchStats, fetchEvents])

  const handleAcknowledge = async (id) => {
    setActing(id)
    try {
      await api.post(`/sos/${id}/acknowledge`)
      showToast('SOS acknowledged successfully')
      fetchEvents()
      fetchStats()
      refetchSos()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to acknowledge', 'error')
    } finally {
      setActing(null)
    }
  }

  const handleResolve = async (id) => {
    setActing(id)
    try {
      await api.post(`/sos/${id}/resolve`, { resolution: 'Resolved', notes: resolveNotes })
      showToast('SOS resolved successfully')
      setResolveModal(null)
      setResolveNotes('')
      fetchEvents()
      fetchStats()
      refetchSos()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to resolve', 'error')
    } finally {
      setActing(null)
    }
  }

  const handleFalseAlarm = async (id) => {
    setActing(id)
    try {
      await api.post(`/sos/${id}/false-alarm`, { notes: 'Marked as false alarm' })
      showToast('Marked as false alarm')
      fetchEvents()
      fetchStats()
      refetchSos()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to mark', 'error')
    } finally {
      setActing(null)
    }
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setResolveModal(null)
    }
    if (resolveModal) {
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }
  }, [resolveModal])

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="SOS Emergency Operations"
        description="Real-time incident response, distress call dispatch, and emergency audit tracking."
        icon="emergency"
        badge={
          stats && stats.active > 0 ? (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white font-bold text-[11px] animate-pulse">
              <Icon name="warning" size={14} />
              {stats.active} CRITICAL INCIDENTS
            </span>
          ) : null
        }
        actions={
          <button
            type="button"
            onClick={() => {
              fetchEvents()
              fetchStats()
            }}
            className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <Icon name="refresh" size={17} />
            <span>Refresh</span>
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          label="Active Incidents"
          value={stats?.active ?? 0}
          sub="Unresolved emergency events"
          icon="emergency"
          iconBg="bg-red-500/10 text-red-600 dark:text-red-400"
          live={(stats?.active || 0) > 0}
          info="Live active SOS alarms triggered by riders or drivers currently requiring emergency intervention."
        />
        <StatCard
          label="Today's Total Alerts"
          value={stats?.totalToday ?? 0}
          sub="Triggered since midnight"
          icon="today"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          info="Cumulative count of all emergency alerts generated today."
        />
        <StatCard
          label="Resolved Today"
          value={stats?.resolved ?? 0}
          sub="Incidents cleared by operations"
          icon="check_circle"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          info="SOS situations verified, contacted, and successfully resolved today."
        />
        <StatCard
          label="All-Time Total"
          value={stats?.totalAll ?? 0}
          sub="Cumulative platform alerts"
          icon="shield"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          info="Lifetime record of all emergency distress events registered on Torkk."
        />
      </div>

      {/* Filter Toolbar */}
      <SearchToolbar
        placeholder=""
        filters={
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-secondary font-bold mr-1">Status:</span>
            {[
              { value: '', label: 'All Incidents' },
              { value: 'active', label: 'Active Alarms' },
              { value: 'acknowledged', label: 'Acknowledged' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'false_alarm', label: 'False Alarms' },
            ].map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  setFilterStatus(f.value)
                  setPage(1)
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  filterStatus === f.value
                    ? 'bg-primary text-white font-bold shadow-soft'
                    : 'bg-surface-container-low text-secondary hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
      />

      {/* SOS Events Table */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : loadError ? (
            <EmptyState
              icon="error"
              title="Unable to load SOS alerts"
              description="The emergency alert list could not be loaded. Please try again."
              actionText="Retry"
              onAction={() => {
                fetchEvents()
                fetchStats()
              }}
            />
          ) : events.length === 0 ? (
            <EmptyState
              icon="verified_user"
              title="No SOS alerts found"
              description="All clear. No SOS incidents match the current criteria."
              actionText={filterStatus ? 'Show All' : null}
              onAction={() => {
                setFilterStatus('')
                setPage(1)
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Trip</th>
                  <th className="px-5 py-3.5">Reason & Detail</th>
                  <th className="px-5 py-3.5">Location</th>
                  <th className="px-5 py-3.5">Triggered</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {events.map((evt) => (
                  <tr
                    key={evt.id}
                    className={`transition-colors ${
                      evt.status === 'active'
                        ? 'bg-red-50/50 dark:bg-red-950/20 hover:bg-red-50/70'
                        : 'hover:bg-surface-container-low/70'
                    }`}
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={evt.status} pulse={evt.status === 'active'} />
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="table-id font-semibold text-on-surface">
                        #{evt.ride?.rideNumber || `RK-${evt.rideId}`}
                      </p>
                      <p className="text-xs text-secondary capitalize">{evt.ride?.status?.replace(/_/g, ' ')}</p>
                    </td>
                    <td className="px-5 py-3.5 max-w-xs">
                      <p className="font-semibold text-on-surface">{evt.reason || 'Distress signal'}</p>
                      {evt.notes && (
                        <p className="text-xs text-secondary mt-0.5 italic">Note: {evt.notes}</p>
                      )}
                      <div className="flex items-center gap-1.5 mt-1 text-xs text-secondary">
                        {evt.triggeredBy && <span>By {evt.triggeredBy}</span>}
                        {evt.acknowledgedBy && (
                          <span>• Ack by {evt.acknowledgedBy.name}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-secondary max-w-[200px] truncate">
                      <p className="truncate font-medium text-on-surface">{evt.address || 'GPS Location'}</p>
                      {evt.lat && evt.lng && (
                        <p className="font-mono text-xs text-secondary mt-0.5 tabular-nums">
                          {Number(evt.lat).toFixed(4)}, {Number(evt.lng).toFixed(4)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary text-xs tabular-nums">
                      {evt.createdAt ? formatDateTime(new Date(evt.createdAt)) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {evt.status === 'active' && (
                          <button
                            type="button"
                            disabled={acting === evt.id}
                            onClick={() => handleAcknowledge(evt.id)}
                            className="app-button app-button-secondary px-3 py-1 text-xs font-semibold rounded-lg"
                          >
                            Acknowledge
                          </button>
                        )}
                        {(evt.status === 'active' || evt.status === 'acknowledged') && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setResolveModal(evt)
                                setResolveNotes('')
                              }}
                              className="app-button app-button-primary px-3 py-1 text-xs font-semibold rounded-lg shadow-soft"
                            >
                              Resolve
                            </button>
                            <button
                              type="button"
                              disabled={acting === evt.id}
                              onClick={() => handleFalseAlarm(evt.id)}
                              className="p-1 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container"
                              title="Mark as false alarm"
                            >
                              <Icon name="cancel" size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Resolve Modal */}
      {resolveModal && (
        <div className="app-modal-backdrop" onClick={() => setResolveModal(null)}>
          <div className="app-modal max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <h3 className="text-base font-bold text-on-surface">Resolve Emergency Alert</h3>
              <button
                type="button"
                onClick={() => setResolveModal(null)}
                className="p-1 rounded-lg text-secondary hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="text-secondary">
                Please enter resolution notes describing how this emergency was handled and verified safe:
              </p>
              <textarea
                value={resolveNotes}
                onChange={(e) => setResolveNotes(e.target.value)}
                placeholder="e.g. Passenger contacted via phone, confirmed safe at destination with driver."
                rows={3}
                className="app-input w-full p-3 rounded-xl text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setResolveModal(null)}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={acting === resolveModal.id}
                onClick={() => handleResolve(resolveModal.id)}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft"
              >
                {acting === resolveModal.id ? 'Resolving...' : 'Confirm Resolution'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
