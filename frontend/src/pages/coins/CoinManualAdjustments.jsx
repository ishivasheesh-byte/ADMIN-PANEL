import { useState } from 'react'
import { ComplianceBadge } from '../../components/ComplianceBadge'
import Icon from '../../components/Icon'
import { formatDateTime } from '../../lib/formatDate'
import { ManualAdjustmentModal } from './CoinManualAdjustmentModal'
import { Page, Section, extractRows, number, useResource } from './shared'

export function ManualAdjustmentsPage() {
  const [refresh, setRefresh] = useState(0)
  const [modalOpen, setModalOpen] = useState(false)
  const resource = useResource('/coins/adjustments', refresh)
  const adjustments = extractRows(resource.data)

  return (
    <Page
      title="Manual Coin Adjustments"
      description="Direct audited balance corrections, promotional credits, and goodwill coin grants."
      icon="edit_note"
      actions={
        <div className="flex items-center gap-2">
          <ComplianceBadge variant="subtle" />
          <button onClick={() => setModalOpen(true)} className="app-btn-primary gap-2">
            <Icon name="add" size={18} />
            New Adjustment
          </button>
        </div>
      }
    >
      <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4 text-xs text-purple-900 dark:text-purple-200 flex items-start gap-3">
        <Icon name="gavel" size={20} className="text-purple-600 dark:text-purple-400 shrink-0" />
        <div>
          <p className="font-bold text-sm text-purple-950 dark:text-purple-100">Audited Ledger Insertions</p>
          <p className="mt-0.5 leading-relaxed">
            Every manual credit or debit creates an immutable record in the coin ledger with an mandatory reason and administrator identity. Direct balance manipulation without an audit trace is strictly prevented.
          </p>
        </div>
      </div>

      <Section title={`Adjustment History (${adjustments.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading adjustments log…</div>
        ) : adjustments.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No manual adjustments recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                <tr>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Account Holder</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">Adjustment</th>
                  <th className="py-3 px-3 text-right">Balance Change</th>
                  <th className="py-3 px-3">Reason & Note</th>
                  <th className="py-3 px-3">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {adjustments.map((adj) => {
                  const isCredit = adj.adjustmentType === 'CREDIT' || adj.signedDelta > 0
                  return (
                    <tr key={adj.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="py-3.5 px-3 text-xs text-secondary whitespace-nowrap">
                        {adj.createdAt ? formatDateTime(new Date(adj.createdAt)) : '—'}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-on-surface">{adj.ownerName || 'Account Holder'}</p>
                        <p className="text-xs text-secondary capitalize">{adj.ownerType || 'user'} · {adj.ownerPhone || '—'}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          isCredit
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                        }`}>
                          {isCredit ? 'CREDIT (+)' : 'DEBIT (-)'}
                        </span>
                      </td>
                      <td className={`py-3.5 px-3 text-right font-bold text-base tabular-nums ${
                        isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}>
                        {isCredit ? `+${number(adj.amount)}` : `-${number(adj.amount)}`} 🪙
                      </td>
                      <td className="py-3.5 px-3 text-right text-xs tabular-nums text-secondary">
                        {number(adj.balanceBefore)} → <b className="text-on-surface">{number(adj.balanceAfter)}</b>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-xs text-on-surface">{adj.reason}</p>
                        <p className="text-xs text-secondary italic">{adj.adminNote}</p>
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {adj.adminName || 'Admin'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {modalOpen && (
        <ManualAdjustmentModal
          onClose={() => setModalOpen(false)}
          onSuccess={() => {
            setModalOpen(false)
            setRefresh((v) => v + 1)
          }}
        />
      )}
    </Page>
  )
}
