import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import api from '../lib/api'
import PageHeader from '../components/PageHeader'
import SearchToolbar from '../components/SearchToolbar'
import EmptyState from '../components/EmptyState'
import { TableSkeleton } from '../components/LoadingSkeleton'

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

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  const allActions = [...new Set(logs.map((l) => l.action))].filter(Boolean).sort()
  const allResources = [...new Set(logs.map((l) => l.resource))].filter(Boolean).sort()

  const totalPages = pagination ? pagination.totalPages : 1
  const showStart = pagination && pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0
  const showEnd = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 2xl:px-10 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Admin Activity Logs"
        description="Comprehensive immutable audit trail of administrator modifications, auth events, and operational interventions."
        icon="manage_search"
        badge={
          <span className="font-semibold text-secondary text-xs">
            System Compliance Trail
          </span>
        }
        actions={
          <button
            type="button"
            onClick={fetchLogs}
            className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <Icon name="refresh" size={17} />
            <span>Refresh Logs</span>
          </button>
        }
      />

      {/* Filter Toolbar */}
      <SearchToolbar
        placeholder=""
        filters={
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-secondary font-bold">Action:</span>
              <select
                value={filterAction}
                onChange={(e) => {
                  setFilterAction(e.target.value)
                  setPage(1)
                }}
                className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
              >
                <option value="">All Actions</option>
                {allActions.map((a) => (
                  <option key={a} value={a}>
                    {a.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-secondary font-bold">Resource:</span>
              <select
                value={filterResource}
                onChange={(e) => {
                  setFilterResource(e.target.value)
                  setPage(1)
                }}
                className="app-input px-3 py-1.5 text-xs bg-surface-container-low rounded-xl border border-outline-variant/70 text-secondary focus:border-primary outline-none"
              >
                <option value="">All Resources</option>
                {allResources.map((r) => (
                  <option key={r} value={r}>
                    {RESOURCE_LABELS[r] || r}
                  </option>
                ))}
              </select>
            </div>
          </div>
        }
      />

      {/* Logs Table */}
      <div className="app-card overflow-hidden">
        <div className="app-table-wrap border-0 rounded-none">
          {loading ? (
            <TableSkeleton rows={10} cols={5} />
          ) : logs.length === 0 ? (
            <EmptyState
              icon="manage_search"
              title="No activity logs found"
              description="No audit trail events match the selected filters."
              actionText={filterAction || filterResource ? 'Reset Filters' : null}
              onAction={() => {
                setFilterAction('')
                setFilterResource('')
                setPage(1)
              }}
            />
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                  <th className="px-5 py-3.5">Action</th>
                  <th className="px-5 py-3.5">Admin</th>
                  <th className="px-5 py-3.5">Resource</th>
                  <th className="px-5 py-3.5">Details</th>
                  <th className="px-5 py-3.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-[13.5px]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-container-low/70 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface-container text-on-surface">
                        <Icon name={ACTION_ICONS[log.action] || 'history'} size={15} className="text-secondary" />
                        <span className="capitalize">{log.action?.replace(/_/g, ' ')}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-semibold text-on-surface">{log.admin?.name || log.adminName || 'System'}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-secondary font-medium">
                      {RESOURCE_LABELS[log.resource] || log.resource || '—'}
                      {log.resourceId && (
                        <span className="ml-1 table-id text-secondary/80">
                          #{String(log.resourceId).slice(-6)}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 max-w-sm truncate text-secondary">
                      {typeof log.details === 'object' ? JSON.stringify(log.details) : log.details || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap text-secondary text-xs tabular-nums">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString('en-IN') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && pagination && pagination.total > 0 && (
          <div className="px-5 py-3.5 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary">
            <span>
              Showing <strong className="text-on-surface">{showStart}</strong> to{' '}
              <strong className="text-on-surface">{showEnd}</strong> of{' '}
              <strong className="text-on-surface">{pagination.total}</strong> log entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_left" size={16} />
              </button>
              <span className="px-3 py-1 font-semibold text-on-surface">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Icon name="chevron_right" size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
