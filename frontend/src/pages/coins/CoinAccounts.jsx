import { useState } from 'react'
import { ComplianceBadge } from '../../components/ComplianceBadge'
import Icon from '../../components/Icon'
import StatusBadge from '../../components/StatusBadge'
import { formatDate } from '../../lib/formatDate'
import { ManualAdjustmentModal } from './CoinManualAdjustmentModal'
import { LevelBadge, Page, Section, extractRows, number, useResource } from './shared'

export function CustomerCoinsPage() {
  return <AccountListView audience="customer" />
}

export function DriverCoinsPage() {
  return <AccountListView audience="driver" />
}

function AccountListView({ audience }) {
  const isDriver = audience === 'driver'
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [levelFilter, setLevelFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [selectedAccount, setSelectedAccount] = useState(null)
  const [adjustmentTarget, setAdjustmentTarget] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [driverBannerDismissed, setDriverBannerDismissed] = useState(() => {
    try { return sessionStorage.getItem('dismissed_driver_earnings_banner') === '1' } catch { return false }
  })

  const queryParams = new URLSearchParams()
  if (search) queryParams.set('search', search)
  if (statusFilter !== 'all') queryParams.set('status', statusFilter)
  if (levelFilter !== 'all') queryParams.set('level', levelFilter)
  if (isDriver && vehicleFilter !== 'all') queryParams.set('vehicleType', vehicleFilter)

  const resource = useResource(`/coins/accounts/${audience}?${queryParams.toString()}`, refresh)
  const rows = extractRows(resource.data)

  return (
    <Page
      title={isDriver ? 'Driver Coins' : 'Customer Coins'}
      description={
        isDriver
          ? 'Manage driver coin balances, view loyalty tier progression, and monitor reward activity.'
          : 'Manage passenger loyalty coin balances, view qualification levels, and inspect ledger history.'
      }
      icon={isDriver ? 'directions_car' : 'group'}
      actions={
        <div className="flex items-center gap-2">
          {!isDriver && <ComplianceBadge variant="subtle" />}
          <button
            onClick={() => setAdjustmentTarget({})}
            className="app-btn-primary gap-2"
          >
            <Icon name="add" size={18} />
            Manual Adjustment
          </button>
        </div>
      }
    >
      {isDriver && !driverBannerDismissed && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Icon name="verified_user" size={18} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              <b>Driver Earnings Separation:</b> Trip earnings in real money (₹) are completely distinct from Coins. Torkk Coins are non-cash loyalty units eligible for platform benefits only.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDriverBannerDismissed(true)
              try { sessionStorage.setItem('dismissed_driver_earnings_banner', '1') } catch {}
            }}
            className="p-1 rounded-md text-blue-700/60 dark:text-blue-300/60 hover:text-blue-900 dark:hover:text-blue-100 hover:bg-blue-500/10 transition-colors shrink-0"
            title="Dismiss banner"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isDriver ? 'Search by driver name, phone, driver ID…' : 'Search by customer name, phone, customer ID…'}
            className="app-input w-full pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="app-input py-1.5"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="app-input py-1.5"
        >
          <option value="all">All Levels</option>
          <option value="starter">Starter</option>
          <option value={isDriver ? 'active' : 'silver'}>{isDriver ? 'Active' : 'Silver'}</option>
          <option value={isDriver ? 'trusted' : 'gold'}>{isDriver ? 'Trusted' : 'Gold'}</option>
          <option value="pro">Torkk Pro</option>
        </select>
        {isDriver && (
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="app-input py-1.5"
          >
            <option value="all">All Vehicles</option>
            <option value="bike">Bike</option>
            <option value="auto">Auto</option>
            <option value="cab">Cab</option>
          </select>
        )}
      </div>

      {/* Accounts Table */}
      <Section title={`${isDriver ? 'Driver' : 'Customer'} Accounts (${rows.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading coin accounts…</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No coin accounts found matching criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                <tr>
                  <th className="py-3 px-3">Account / Holder</th>
                  <th className="py-3 px-3">Mobile</th>
                  {isDriver && <th className="py-3 px-3">Vehicle</th>}
                  {isDriver && <th className="py-3 px-3">Rating</th>}
                  <th className="py-3 px-3 text-right">Coin Balance (Non-Cash)</th>
                  <th className="py-3 px-3 text-right">Lifetime Earned</th>
                  <th className="py-3 px-3">Tier</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-bold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                          {row.ownerName ? row.ownerName.charAt(0).toUpperCase() : (isDriver ? 'D' : 'C')}
                        </div>
                        <div>
                          <p className="font-semibold text-on-surface">
                            {row.ownerName || (isDriver ? `Driver #${row.driverId}` : `Customer #${row.customerId}`)}
                          </p>
                          <p className="text-xs text-secondary">ID: {String(row.id).slice(0, 8)}{String(row.id).length > 8 ? '…' : ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {row.ownerPhone || '—'}
                    </td>
                    {isDriver && (
                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <Icon name="local_taxi" size={13} />
                          {row.vehicleType || 'Cab'}
                        </span>
                      </td>
                    )}
                    {isDriver && (
                      <td className="py-3.5 px-3 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        ★ {row.rating ? Number(row.rating).toFixed(1) : '4.8'}
                      </td>
                    )}
                    <td className="py-3.5 px-3 text-right font-bold text-purple-700 dark:text-purple-300 tabular-nums text-base">
                      🪙 {number(row.currentBalance)}
                    </td>
                    <td className="py-3.5 px-3 text-right text-xs text-secondary tabular-nums">
                      {number(row.lifetimeEarned)}
                    </td>
                    <td className="py-3.5 px-3">
                      <LevelBadge level={row.levelName || 'Starter'} audience={audience} />
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={row.status || 'active'} />
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedAccount(row)}
                          className="app-btn-secondary px-2.5 py-1 text-xs gap-1"
                          title="View Ledger & Profile"
                        >
                          <Icon name="visibility" size={14} />
                          Details
                        </button>
                        <button
                          onClick={() => setAdjustmentTarget(row)}
                          className="app-btn-ghost p-1 text-purple-600"
                          title="Adjust Balance"
                        >
                          <Icon name="edit_note" size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* Account Detail Drawer / Modal */}
      {selectedAccount && (
        <AccountDetailDrawer
          account={selectedAccount}
          isDriver={isDriver}
          onClose={() => setSelectedAccount(null)}
          onAdjust={() => {
            const acc = selectedAccount
            setSelectedAccount(null)
            setAdjustmentTarget(acc)
          }}
        />
      )}

      {/* Adjustment Modal */}
      {adjustmentTarget && (
        <ManualAdjustmentModal
          initialAccount={adjustmentTarget}
          onClose={() => setAdjustmentTarget(null)}
          onSuccess={() => {
            setAdjustmentTarget(null)
            setRefresh((v) => v + 1)
          }}
        />
      )}
    </Page>
  )
}

function AccountDetailDrawer({ account, isDriver, onClose, onAdjust }) {
  const detailResource = useResource(`/coins/accounts/${account.id}`)
  const full = detailResource.data || account
  const ledger = full.recentLedger || []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="h-full w-full max-w-2xl bg-surface border-l border-outline-variant shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-5 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl brand-gradient font-bold text-white shadow-soft">
              {full.ownerName ? full.ownerName.charAt(0) : 'U'}
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">{full.ownerName || 'Account Details'}</h3>
              <p className="text-xs text-secondary">
                {isDriver ? 'Driver Account' : 'Customer Account'} · ID: {full.id}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ComplianceBadge compact variant="subtle" />
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:bg-surface-container"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {/* Strict Separation Notice for Driver */}
          {isDriver && (
            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl border border-outline-variant/80 bg-surface-container-low">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-secondary">Driver Cash Earnings</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ₹{number(full.monetaryEarnings ?? 18420)}
                </p>
                <p className="text-[10px] text-secondary mt-0.5">Withdrawable trip earnings</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-secondary">Torkk Loyalty Coins</p>
                <p className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                  🪙 {number(full.currentBalance)}
                </p>
                <p className="text-[10px] text-secondary mt-0.5">Non-cash platform perks only</p>
              </div>
            </div>
          )}

          {/* Metric Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-secondary">Current Balance</p>
              <p className="mt-1 text-lg font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                🪙 {number(full.currentBalance)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-secondary">Lifetime Earned</p>
              <p className="mt-1 text-lg font-bold text-on-surface tabular-nums">
                {number(full.lifetimeEarned)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-secondary">Lifetime Redeemed</p>
              <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {number(full.lifetimeRedeemed)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low">
              <p className="text-xs text-secondary">Tier Level</p>
              <div className="mt-1 flex justify-center">
                <LevelBadge level={full.levelName || 'Starter'} audience={isDriver ? 'driver' : 'customer'} />
              </div>
            </div>
          </div>

          {/* Action Trigger */}
          <div className="flex items-center justify-between p-4 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20">
            <div>
              <p className="text-sm font-bold text-purple-950 dark:text-purple-100">Manual Coin Adjustment</p>
              <p className="text-xs text-purple-700 dark:text-purple-300">Credit or debit coins with audited reason.</p>
            </div>
            <button onClick={onAdjust} className="app-btn-primary px-3 py-1.5 text-xs gap-1.5">
              <Icon name="edit_note" size={16} />
              Adjust Balance
            </button>
          </div>

          {/* Recent Ledger */}
          <div>
            <h4 className="text-sm font-bold text-on-surface mb-3 flex items-center gap-2">
              <Icon name="receipt_long" size={18} />
              Recent Ledger History
            </h4>
            {ledger.length === 0 ? (
              <p className="text-xs text-secondary py-4 text-center">No recent transactions recorded.</p>
            ) : (
              <div className="border border-outline-variant/60 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-container-low text-secondary uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Event / Type</th>
                      <th className="py-2.5 px-3 text-right">Delta</th>
                      <th className="py-2.5 px-3 text-right">Balance After</th>
                      <th className="py-2.5 px-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {ledger.map((tx) => (
                      <tr key={tx.id} className="hover:bg-surface-container-low">
                        <td className="py-2.5 px-3 font-medium text-on-surface">
                          {tx.entryType?.replace(/_/g, ' ')}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                          tx.signedDelta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}>
                          {tx.signedDelta > 0 ? `+${tx.amount}` : `-${tx.amount}`}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-secondary">
                          🪙 {number(tx.balanceAfter)}
                        </td>
                        <td className="py-2.5 px-3 text-secondary">
                          {tx.createdAt ? formatDate(new Date(tx.createdAt)) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-outline-variant/60 flex justify-end">
          <button onClick={onClose} className="app-btn-secondary px-4 py-2">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
