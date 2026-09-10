import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { useSocket } from '../contexts/SocketContext'
import { formatDateTime, getStoredTimeFormat, getStoredDateFormat } from '../lib/formatDate'

const STATUS_STYLES = {
  active: 'bg-red-500 text-white animate-pulse',
  acknowledged: 'bg-amber-500 text-white',
  resolved: 'bg-green-500 text-white',
  false_alarm: 'bg-gray-400 text-white',
}

const STATUS_LABELS = {
  active: 'ACTIVE',
  acknowledged: 'ACKNOWLEDGED',
  resolved: 'RESOLVED',
  false_alarm: 'FALSE ALARM',
}

export default function SosAlerts() {
  const { socket } = useSocket()
  const [events, setEvents] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [acting, setActing] = useState(null)
  const [resolveModal, setResolveModal] = useState(null)
  const [resolveNotes, setResolveNotes] = useState('')
  const [toast, setToast] = useState(null)
  const [timeFmt] = useState(getStoredTimeFormat())
  const [dateFmt] = useState(getStoredDateFormat())

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/sos/stats')
      if (data.success) setStats(data.data)
    } catch {}
  }, [])

  const fetchEvents = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const params = { page, limit: 15 }
      if (filterStatus) params.status = filterStatus
      const { data } = await api.get('/sos', { params })
      if (data.success) {
        setEvents(data.data)
        setPagination(data.pagination)
      }
    } catch (err) {
      if (!silent) showToast('Failed to load SOS events', 'error')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [page, filterStatus])

  useEffect(() => {
    const refresh = () => { fetchStats(); fetchEvents(true) }
    refresh()
    const iv = setInterval(refresh, 8000)
    return () => clearInterval(iv)
  }, [fetchStats, fetchEvents])

  useEffect(() => {
    if (!socket) return
    const refresh = () => { fetchStats(); fetchEvents(true) }
    socket.on('db:change', refresh)
    return () => { socket.off('db:change', refresh) }
  }, [socket, fetchStats, fetchEvents])

  const handleAcknowledge = async (id) => {
    setActing(id)
    try {
      await api.post(`/sos/${id}/acknowledge`)
      showToast('SOS acknowledged successfully')
      fetchEvents()
      fetchStats()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to acknowledge', 'error')
    } finally { setActing(null) }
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
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to resolve', 'error')
    } finally { setActing(null) }
  }

  const handleFalseAlarm = async (id) => {
    setActing(id)
    try {
      await api.post(`/sos/${id}/false-alarm`, { notes: 'Marked as false alarm' })
      showToast('Marked as false alarm')
      fetchEvents()
      fetchStats()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to mark', 'error')
    } finally { setActing(null) }
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      {toast && (
        <div className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-50 px-5 py-3 rounded-xl shadow-lg text-body-sm font-bold transition-all ${
          toast.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'
        }`}>{toast.msg}</div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-headline-lg font-headline-lg text-on-background">SOS & Emergency Alerts</h2>
            {stats && stats.active > 0 && (
              <span className="flex items-center gap-1.5 px-3 py-1 bg-red-500 text-white rounded-full text-[11px] font-bold animate-pulse">
                <Icon name="emergency" className="text-[14px]" /> {stats.active} Active
              </span>
            )}
          </div>
          <p className="text-body-md text-secondary mt-1">Monitor and respond to SOS emergencies in real-time.</p>
        </div>
        <button onClick={() => { fetchEvents(); fetchStats() }}
          className="flex items-center gap-2 px-4 py-2 border border-outline-variant rounded-xl text-body-sm font-medium hover:bg-surface-container-low transition-colors">
          <Icon name="refresh" className="text-sm" /> Refresh
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
        {[
          { label: 'Today\'s Alerts', value: stats?.totalToday ?? '—', icon: 'today', color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Active (Unresolved)', value: stats?.active ?? '—', icon: 'warning', color: 'text-red-600', bg: 'bg-red-50', pulse: stats?.active > 0 },
          { label: 'Resolved Today', value: stats?.resolved ?? '—', icon: 'check_circle', color: 'text-green-600', bg: 'bg-green-50' },
          { label: 'Total All Time', value: stats?.totalAll ?? '—', icon: 'shield', color: 'text-purple-600', bg: 'bg-purple-50' },
        ].map((s, i) => (
          <div key={i} className="glass-card rounded-xl p-5 shadow-sm flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl ${s.bg} flex items-center justify-center relative`}>
              <Icon name={s.icon} className={`text-[22px] ${s.color}`} />
              {s.pulse && <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full animate-ping" />}
            </div>
            <div>
              <p className="text-label-md text-secondary uppercase tracking-wider">{s.label}</p>
              <p className={`text-headline-md font-black ${s.pulse ? 'text-red-600' : 'text-on-background'}`}>{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <span className="text-body-sm text-secondary font-bold">Filter:</span>
        {[
          { value: '', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'acknowledged', label: 'Acknowledged' },
          { value: 'resolved', label: 'Resolved' },
          { value: 'false_alarm', label: 'False Alarm' },
        ].map((f) => (
          <button key={f.value} onClick={() => { setFilterStatus(f.value); setPage(1) }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
              filterStatus === f.value ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-secondary hover:bg-surface-container-high border border-outline-variant'
            }`}>{f.label}</button>
        ))}
      </div>

      {/* Events Table */}
      <div className="glass-card rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-16">
            <Icon name="verified_user" className="text-[48px] text-green-400 mb-3" />
            <p className="text-body-lg text-secondary font-bold">No SOS events found</p>
            <p className="text-body-sm text-secondary mt-1">All clear. No emergencies to report.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                  {['Status', 'Ride', 'Details', 'Location', 'Time', 'Actions'].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-[11px] font-label-md text-secondary uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {events.map((evt) => (
                  <tr key={evt.id} className={`transition-colors ${
                    evt.status === 'active' ? 'bg-red-50/50 hover:bg-red-50' : 'hover:bg-primary/5'
                  }`}>
                    <td className="px-5 py-4">
                      <div className="flex flex-col gap-1.5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${STATUS_STYLES[evt.status]}`}>
                          {evt.status === 'active' && <Icon name="circle" className="text-[8px]" filled />}
                          {STATUS_LABELS[evt.status]}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-mono-data text-body-sm font-bold text-primary">#{evt.ride?.rideNumber}</p>
                      <p className="text-[11px] text-secondary mt-0.5">{evt.ride?.status?.replace(/_/g, ' ')}</p>
                    </td>
                    <td className="px-5 py-4 max-w-xs">
                      <p className="text-body-sm font-semibold truncate">{evt.reason}</p>
                      {evt.notes && (
                        <p className="text-[10px] text-secondary mt-1 italic bg-surface-container-low rounded px-2 py-1 border border-outline-variant">
                          Note: {evt.notes}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        {evt.triggeredBy && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-surface-container-high rounded text-secondary">
                            by {evt.triggeredBy}
                          </span>
                        )}
                        {evt.acknowledgedBy && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded">
                            ACK by {evt.acknowledgedBy.name}
                          </span>
                        )}
                        {evt.resolvedBy && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-green-50 text-green-700 rounded">
                            RES by {evt.resolvedBy.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-[11px] text-secondary">{evt.address || '—'}</p>
                      {evt.lat && evt.lng && (
                        <p className="text-[10px] font-mono-data text-secondary mt-0.5">{Number(evt.lat).toFixed(4)}, {Number(evt.lng).toFixed(4)}</p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-[11px] text-secondary whitespace-nowrap">
                        {formatDateTime(new Date(evt.createdAt), timeFmt, dateFmt)}
                      </p>
                      {evt.acknowledgedAt && (
                        <p className="text-[10px] text-amber-600 mt-0.5">
                          ACK {formatDateTime(new Date(evt.acknowledgedAt), timeFmt, dateFmt)}
                        </p>
                      )}
                      {evt.resolvedAt && (
                        <p className="text-[10px] text-green-600 mt-0.5">
                          RES {formatDateTime(new Date(evt.resolvedAt), timeFmt, dateFmt)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5">
                        {evt.status === 'active' && (
                          <>
                            <button onClick={() => handleAcknowledge(evt.id)} disabled={acting === evt.id}
                              className="px-2.5 py-1.5 bg-amber-500 text-white rounded-lg text-[10px] font-bold hover:bg-amber-600 transition-colors disabled:opacity-50 flex items-center gap-1">
                              <Icon name="handshake" className="text-[12px]" /> ACK
                            </button>
                            <button onClick={() => setResolveModal(evt)} disabled={acting === evt.id}
                              className="px-2.5 py-1.5 bg-green-500 text-white rounded-lg text-[10px] font-bold hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center gap-1">
                              <Icon name="check_circle" className="text-[12px]" /> Resolve
                            </button>
                            <button onClick={() => handleFalseAlarm(evt.id)} disabled={acting === evt.id}
                              className="px-2.5 py-1.5 bg-gray-400 text-white rounded-lg text-[10px] font-bold hover:bg-gray-500 transition-colors disabled:opacity-50 flex items-center gap-1">
                              <Icon name="cancel" className="text-[12px]" /> False
                            </button>
                          </>
                        )}
                        {evt.status === 'acknowledged' && (
                          <button onClick={() => setResolveModal(evt)} disabled={acting === evt.id}
                            className="px-2.5 py-1.5 bg-green-500 text-white rounded-lg text-[10px] font-bold hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center gap-1">
                            <Icon name="check_circle" className="text-[12px]" /> Resolve
                          </button>
                        )}
                        {evt.status === 'resolved' && (
                          <span className="text-[10px] text-green-600 font-bold flex items-center gap-1">
                            <Icon name="check_circle" className="text-[12px]" /> {evt.resolution || 'Resolved'}
                          </span>
                        )}
                        {evt.status === 'false_alarm' && (
                          <span className="text-[10px] text-gray-500 font-bold">False alarm</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-outline-variant bg-surface-container-low/30">
            <p className="text-[11px] text-secondary">
              Page {pagination.page} of {pagination.totalPages} • {pagination.total} total events
            </p>
            <div className="flex gap-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}
                className="px-3 py-1 border border-outline-variant rounded-lg text-[11px] font-bold disabled:opacity-40 hover:bg-surface-container-high transition-colors">
                Prev
              </button>
              <button onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))} disabled={page >= pagination.totalPages}
                className="px-3 py-1 border border-outline-variant rounded-lg text-[11px] font-bold disabled:opacity-40 hover:bg-surface-container-high transition-colors">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Resolve Modal */}
      {resolveModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl shadow-2xl p-6 w-full max-w-md m-0 sm:mx-4 border border-outline-variant max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center">
                <Icon name="check_circle" className="text-green-600 text-[22px]" />
              </div>
              <div>
                <h3 className="font-headline-md font-bold text-on-background">Resolve SOS Event</h3>
                <p className="text-body-sm text-secondary">Ride #{resolveModal.ride?.rideNumber}</p>
              </div>
            </div>
            <div className="mb-4">
              <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Resolution Notes</label>
              <textarea value={resolveNotes} onChange={(e) => setResolveNotes(e.target.value)}
                className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none h-24 resize-none"
                placeholder="Describe how the situation was resolved..." />
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => { setResolveModal(null); setResolveNotes('') }}
                className="px-4 py-2 border border-outline-variant rounded-xl text-body-sm font-bold hover:bg-surface-container-low transition-colors">
                Cancel
              </button>
              <button onClick={() => handleResolve(resolveModal.id)} disabled={acting === resolveModal.id}
                className="px-6 py-2 bg-green-500 text-white rounded-xl text-body-sm font-bold hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center gap-2">
                {acting === resolveModal.id ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="check_circle" className="text-[16px]" />
                )}
                Confirm Resolve
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
