import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import { formatDateTime, getStoredTimeFormat, getStoredDateFormat } from '../lib/formatDate'

const ACTION_STYLES = {
  create: 'bg-green-100 text-green-700',
  update: 'bg-blue-100 text-blue-700',
  delete: 'bg-red-100 text-red-700',
  login: 'bg-purple-100 text-purple-700',
  logout: 'bg-gray-100 text-gray-600',
  sos_trigger: 'bg-red-100 text-red-700',
  sos_acknowledge: 'bg-amber-100 text-amber-700',
  sos_resolve: 'bg-green-100 text-green-700',
  sos_false_alarm: 'bg-gray-100 text-gray-600',
  password_change: 'bg-orange-100 text-orange-700',
  role_change: 'bg-indigo-100 text-indigo-700',
}

const ACTION_ICONS = {
  create: 'add_circle',
  update: 'edit',
  delete: 'delete',
  login: 'login',
  logout: 'logout',
  sos_trigger: 'emergency',
  sos_acknowledge: 'handshake',
  sos_resolve: 'check_circle',
  sos_false_alarm: 'cancel',
  password_change: 'lock',
  role_change: 'admin_panel_settings',
}

const RESOURCE_LABELS = {
  admin: 'Admin',
  admins: 'Admins',
  role: 'Role',
  roles: 'Roles',
  ride: 'Ride',
  rides: 'Rides',
  customer: 'Customer',
  customers: 'Customers',
  driver: 'Driver',
  drivers: 'Drivers',
  sos_event: 'SOS Event',
  sos_events: 'SOS Events',
  notification: 'Notification',
  notifications: 'Notifications',
  settings: 'Settings',
  wallet: 'Wallet',
  payment: 'Payment',
  payments: 'Payments',
  coupon: 'Coupon',
  coupons: 'Coupons',
  kyc: 'KYC',
  permission: 'Permission',
  permissions: 'Permissions',
}

export default function ActivityLogs() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [filterAction, setFilterAction] = useState('')
  const [filterResource, setFilterResource] = useState('')
  const [timeFmt] = useState(getStoredTimeFormat())
  const [dateFmt] = useState(getStoredDateFormat())

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit: 25 }
      if (filterAction) params.action = filterAction
      if (filterResource) params.resource = filterResource
      const { data } = await api.get('/admin/logs', { params })
      if (data.success) {
        setLogs(data.data)
        setPagination(data.pagination)
      }
    } catch {
      console.error('Failed to fetch activity logs')
    } finally {
      setLoading(false)
    }
  }, [page, filterAction, filterResource])

  useEffect(() => { fetchLogs() }, [fetchLogs])

  const allActions = [...new Set(logs.map((l) => l.action))].sort()
  const allResources = [...new Set(logs.map((l) => l.resource))].sort()

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-headline-lg font-headline-lg text-on-background">Activity Logs</h2>
            <span className="px-2 py-0.5 bg-surface-container-high text-secondary rounded-full text-[10px] font-bold">Audit Trail</span>
          </div>
          <p className="text-body-md text-secondary mt-1">Track all admin actions and system events for compliance and debugging.</p>
        </div>
        <button onClick={fetchLogs}
          className="flex items-center gap-2 px-4 py-2 border border-outline-variant rounded-xl text-body-sm font-medium hover:bg-surface-container-low transition-colors">
          <Icon name="refresh" className="text-sm" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 items-center flex-wrap">
        <span className="text-body-sm text-secondary font-bold">Action:</span>
        <button onClick={() => { setFilterAction(''); setPage(1) }}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
            !filterAction ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-secondary hover:bg-surface-container-high border border-outline-variant'
          }`}>All</button>
        {allActions.map((a) => (
          <button key={a} onClick={() => { setFilterAction(a); setPage(1) }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
              filterAction === a ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-secondary hover:bg-surface-container-high border border-outline-variant'
            }`}>{a.replace(/_/g, ' ')}</button>
        ))}
        <div className="h-5 w-px bg-outline-variant mx-2" />
        <span className="text-body-sm text-secondary font-bold">Resource:</span>
        <button onClick={() => { setFilterResource(''); setPage(1) }}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
            !filterResource ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-secondary hover:bg-surface-container-high border border-outline-variant'
          }`}>All</button>
        {allResources.map((r) => (
          <button key={r} onClick={() => { setFilterResource(r); setPage(1) }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
              filterResource === r ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-secondary hover:bg-surface-container-high border border-outline-variant'
            }`}>{RESOURCE_LABELS[r] || r}</button>
        ))}
      </div>

      {/* Logs Table */}
      <div className="glass-card rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-16">
            <Icon name="history" className="text-[48px] text-outline mb-3" />
            <p className="text-body-lg text-secondary font-bold">No activity logs found</p>
            <p className="text-body-sm text-secondary mt-1">Try adjusting your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-surface-container-low/50 border-b border-outline-variant">
                  {['Admin', 'Action', 'Resource', 'IP Address', 'Time'].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-[11px] font-label-md text-secondary uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-container flex items-center justify-center text-[11px] font-bold text-on-primary-container border border-outline-variant shrink-0">
                          {log.admin?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??'}
                        </div>
                        <div>
                          <p className="text-body-sm font-semibold">{log.admin?.name || 'Unknown'}</p>
                          <p className="text-[10px] text-secondary">{log.admin?.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${ACTION_STYLES[log.action] || 'bg-gray-100 text-gray-700'}`}>
                        <Icon name={ACTION_ICONS[log.action] || 'info'} className="text-[12px]" />
                        {log.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-body-sm text-secondary">{RESOURCE_LABELS[log.resource] || log.resource}</span>
                      {log.resourceId && (
                        <p className="text-[10px] font-mono-data text-secondary mt-0.5 truncate max-w-[120px]" title={log.resourceId}>{log.resourceId.slice(0, 8)}...</p>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-[11px] font-mono-data text-secondary">{log.ipAddress || '—'}</span>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-[11px] text-secondary whitespace-nowrap">
                        {formatDateTime(new Date(log.createdAt), timeFmt, dateFmt)}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-outline-variant bg-surface-container-low/30">
            <p className="text-[11px] text-secondary">
              Page {pagination.page} of {pagination.totalPages} • {pagination.total} total entries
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
    </main>
  )
}
