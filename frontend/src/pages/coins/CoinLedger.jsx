import { useState, useMemo } from 'react'
import Icon from '../../components/Icon'
import { ComplianceBadge } from '../../components/ComplianceBadge'
import { formatDateTime } from '../../lib/formatDate'
import { Page, Section, extractRows, number, useResource } from './shared'

export function CoinLedgerPage() {
  const [search, setSearch] = useState('')
  const [entryTypeFilter, setEntryTypeFilter] = useState('all')
  const resource = useResource('/coins/ledger')
  const allEntries = extractRows(resource.data)

  const filteredEntries = useMemo(() => {
    return allEntries.filter((tx) => {
      if (entryTypeFilter !== 'all' && tx.entryType !== entryTypeFilter) return false
      if (search) {
        const q = search.toLowerCase()
        return (
          tx.eventKey?.toLowerCase().includes(q) ||
          tx.source?.toLowerCase().includes(q) ||
          String(tx.referenceId ?? '').toLowerCase().includes(q) ||
          String(tx.accountId ?? '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [allEntries, entryTypeFilter, search])

  return (
    <Page
      title="Immutable Coin Ledger"
      description="Append-only transaction ledger recording every credit, debit, redemption, and administrative adjustment."
      icon="receipt_long"
      actions={
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
            <Icon name="toll" size={14} />
            Points Ledger (Closed-Loop)
          </span>
          <ComplianceBadge variant="subtle" />
        </div>
      }
    >
      {/* Non-Monetary Disclaimer & Classification */}
      <div className="p-3.5 rounded-2xl border border-outline-variant/70 bg-surface-container-low text-xs text-secondary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-start sm:items-center gap-2.5">
          <Icon name="info" size={18} className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <b>Non-Monetary Loyalty Ledger:</b> This append-only register records closed-loop loyalty point accruals, expirations, and redemptions. For real currency (₹) payment transactions, bank transfers, and driver earnings settlements, please refer to <b>Payments</b> and <b>Driver Wallet</b>.
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-md text-[10px] uppercase font-bold tracking-wider bg-surface border border-outline-variant/60 text-secondary shrink-0">
          Non-Fiat Ledger
        </span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event key, reference ID, source…"
            className="app-input w-full pl-9"
          />
        </div>
        <select
          value={entryTypeFilter}
          onChange={(e) => setEntryTypeFilter(e.target.value)}
          className="app-input py-1.5"
        >
          <option value="all">All Entry Types</option>
          <option value="RULE_REWARD">RULE_REWARD</option>
          <option value="REDEMPTION">REDEMPTION</option>
          <option value="ADMIN_ADJUSTMENT">ADMIN_ADJUSTMENT</option>
          <option value="EXPIRY">EXPIRY</option>
          <option value="MATCH_REWARD">MATCH_REWARD</option>
        </select>
      </div>

      <Section title={`Ledger Audit Entries (${filteredEntries.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading ledger…</div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No transactions recorded matching search.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                <tr>
                  <th className="py-3 px-3">Date & Time</th>
                  <th className="py-3 px-3">Entry Type / Event Key</th>
                  <th className="py-3 px-3">Account ID</th>
                  <th className="py-3 px-3 text-right">Delta (Coins 🪙)</th>
                  <th className="py-3 px-3 text-right">Balance After (Coins 🪙)</th>
                  <th className="py-3 px-3">Source & Reference</th>
                  <th className="py-3 px-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {filteredEntries.map((tx) => {
                  const isPos = tx.signedDelta > 0
                  return (
                    <tr key={tx.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="py-3 px-3 text-xs text-secondary whitespace-nowrap">
                        {tx.createdAt ? formatDateTime(new Date(tx.createdAt)) : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-xs text-on-surface">{tx.entryType}</p>
                        <p className="font-mono text-[11px] text-secondary">{tx.eventKey}</p>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-secondary">
                        {String(tx.accountId ?? '').slice(0, 8)}{String(tx.accountId ?? '').length > 8 ? '…' : ''}
                      </td>
                      <td className={`py-3 px-3 text-right font-bold tabular-nums ${
                        isPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}>
                        {isPos ? `+${tx.amount}` : `-${tx.amount}`} 🪙
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-xs text-secondary">
                        🪙 {number(tx.balanceAfter)}
                      </td>
                      <td className="py-3 px-3 text-xs text-secondary">
                        <p className="font-medium text-on-surface">{tx.source || 'system'}</p>
                        <p className="font-mono text-[10px]">{tx.referenceId || '—'}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-secondary capitalize">
                        {tx.actorType || 'system'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Page>
  )
}
