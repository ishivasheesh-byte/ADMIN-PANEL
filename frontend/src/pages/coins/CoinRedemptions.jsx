import { useState, useMemo } from 'react'
import { useToast } from '../../contexts/ToastContext'
import api from '../../lib/api'
import { ComplianceBadge } from '../../components/ComplianceBadge'
import Icon from '../../components/Icon'
import { formatDateTime } from '../../lib/formatDate'
import StatusBadge from '../../components/StatusBadge'
import { Page, Section, extractRows, number, useResource } from './shared'

export function RedemptionsPage() {
  const [refresh, setRefresh] = useState(0)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const { showSuccess, showError } = useToast()

  const resource = useResource('/coins/redemptions', refresh)
  const rows = extractRows(resource.data)

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (search) {
        const q = search.toLowerCase()
        return (
          r.userName?.toLowerCase().includes(q) ||
          r.rewardName?.toLowerCase().includes(q) ||
          r.redemptionKey?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [rows, statusFilter, search])

  const updateStatus = async (redemptionId, nextStatus) => {
    try {
      await api.patch(`/coins/redemptions/${redemptionId}/status`, { status: nextStatus })
      showSuccess(`Redemption marked as ${nextStatus}.`)
      setRefresh((v) => v + 1)
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update redemption status.')
    }
  }

  return (
    <Page
      title="Reward Redemptions Queue"
      description="Review, verify, approve, and fulfill customer and driver benefit claims."
      icon="redeem"
      actions={
        <div className="flex items-center gap-2">
          <ComplianceBadge variant="subtle" />
        </div>
      }
    >

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search redemption key, user, reward…"
            className="app-input w-full pl-9"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
            <Icon name="verified" size={14} />
            Perks & Vouchers Only
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-outline-variant/60 bg-surface-container text-secondary text-xs" title="Cash withdrawal or bank transfer conversion is permanently blocked by system policy">
            <Icon name="block" size={13} className="text-rose-500" />
            Cashouts Blocked (0)
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="app-input py-1.5"
          >
            <option value="all">All Statuses</option>
            <option value="requested">Requested</option>
            <option value="approved">Approved</option>
            <option value="fulfilled">Fulfilled</option>
            <option value="cancelled">Cancelled</option>
            <option value="rejected">Rejected</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      <Section title={`Redemption Requests (${filteredRows.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading redemptions…</div>
        ) : filteredRows.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No redemption requests found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                <tr>
                  <th className="py-3 px-3">Redemption Key</th>
                  <th className="py-3 px-3">Requester</th>
                  <th className="py-3 px-3">Reward Item</th>
                  <th className="py-3 px-3">Fulfillment</th>
                  <th className="py-3 px-3 text-right">Coins Deducted</th>
                  <th className="py-3 px-3">Requested Date</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Review Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {filteredRows.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3 font-mono text-xs text-slate-600 dark:text-secondary">
                      {r.redemptionKey || r.id?.slice(0, 10)}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{r.userName || `${r.requesterType} #${r.requesterId}`}</p>
                      <p className="text-xs text-secondary capitalize">{r.requesterType}</p>
                    </td>
                    <td className="py-3.5 px-3 font-medium text-on-surface">
                      {r.rewardName}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                        Platform Voucher
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -🪙 {number(r.requestedAmount || r.coinCost)}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-secondary">
                      {r.createdAt ? formatDateTime(new Date(r.createdAt)) : '—'}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={r.status || 'requested'} />
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      {r.status === 'requested' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => updateStatus(r.id, 'approved')}
                            className="app-btn-primary px-2.5 py-1 text-xs"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => updateStatus(r.id, 'rejected')}
                            className="app-btn-danger px-2.5 py-1 text-xs"
                          >
                            Reject
                          </button>
                        </div>
                      ) : r.status === 'approved' ? (
                        <button
                          onClick={() => updateStatus(r.id, 'fulfilled')}
                          className="app-btn-secondary px-2.5 py-1 text-xs text-emerald-600 dark:text-emerald-400 border-emerald-300"
                        >
                          Mark Fulfilled
                        </button>
                      ) : (
                        <span className="text-xs text-secondary">Processed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Page>
  )
}
