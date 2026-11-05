import { useState } from 'react'
import { useToast } from '../../contexts/ToastContext'
import api from '../../lib/api'
import StatCard from '../../components/StatCard'
import StatusBadge from '../../components/StatusBadge'
import Icon from '../../components/Icon'
import { Page, Section, extractRows, number, useResource } from './shared'

export function FraudAbusePage() {
  const [refresh, setRefresh] = useState(0)
  const [selectedFlag, setSelectedFlag] = useState(null)
  const { showSuccess, showError } = useToast()

  const resource = useResource('/coins/fraud', refresh)
  const flags = extractRows(resource.data)

  const activeFlagsCount = flags.filter((f) => f.status === 'open' || f.status === 'frozen').length
  const frozenCount = flags.filter((f) => f.status === 'frozen').length

  const executeAction = async (flagId, action, notes = '') => {
    try {
      await api.post(`/coins/fraud/${flagId}/action`, { action, notes })
      showSuccess(`Fraud action "${action}" executed successfully.`)
      setSelectedFlag(null)
      setRefresh((v) => v + 1)
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to execute fraud action.')
    }
  }

  return (
    <Page
      title="Fraud & Abuse Detection"
      description="Safeguards against duplicate accounts, self-booking collusion, velocity surges, and abnormal accumulation."
      icon="security"
    >
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Active Fraud Alerts"
          value={number(activeFlagsCount)}
          sub="Requires investigation"
          icon="warning"
          iconBg="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
        />
        <StatCard
          label="Frozen Accounts"
          value={number(frozenCount)}
          sub="Earning & redemption suspended"
          icon="lock"
          iconBg="bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
        />
        <StatCard
          label="Safeguards Enforced"
          value="100%"
          sub="Device fingerprint & IMEI checks active"
          icon="verified_user"
          iconBg="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
        />
      </div>

      {/* PDF Section 12 Safeguards Summary */}
      <div className="p-4 rounded-xl border border-outline-variant/60 bg-surface-container-low text-xs space-y-2">
        <p className="font-bold text-on-surface">Platform Safeguards & Duplicate Protection Rules (PDF Section 12):</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-slate-600 dark:text-slate-300">
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>1. One Account Rule:</b> 1 Phone + 1 Device ID per user.
          </div>
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>2. Anti-Collusion:</b> Zero coins for driver-customer matched rides.
          </div>
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>3. Velocity Cap:</b> Max daily/weekly rule limits strictly checked.
          </div>
          <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/40">
            <b>4. OTP Verification:</b> High-value redemptions require 2-step OTP.
          </div>
        </div>
      </div>

      {/* Fraud Incidents Table */}
      <Section title={`Flagged Incidents (${flags.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading incident records…</div>
        ) : flags.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No active fraud flags detected.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-secondary">
                <tr>
                  <th className="py-3 px-3">Flag Trigger</th>
                  <th className="py-3 px-3">Account Holder</th>
                  <th className="py-3 px-3">Severity</th>
                  <th className="py-3 px-3">Evidence Description</th>
                  <th className="py-3 px-3 text-right">Coin Balance</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {flags.map((flag) => (
                  <tr key={flag.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{flag.flagType?.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-secondary font-mono">#{flag.id?.slice(0, 8)}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-on-surface">{flag.ownerName}</p>
                      <p className="text-xs text-secondary capitalize">{flag.userType} · {flag.ownerPhone}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                        flag.severity === 'critical'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : flag.severity === 'high'
                          ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}>
                        {flag.severity}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                      {flag.description}
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold tabular-nums text-purple-700 dark:text-purple-300">
                      🪙 {number(flag.currentBalance)}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={flag.status} />
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <button
                        onClick={() => setSelectedFlag(flag)}
                        className="app-btn-secondary px-3 py-1 text-xs gap-1"
                      >
                        <Icon name="gavel" size={14} />
                        Enforce
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* Fraud Action Modal */}
      {selectedFlag && (
        <div className="app-modal-backdrop">
          <div className="app-modal p-6 max-w-md">
            <h3 className="text-lg font-bold text-on-surface mb-2">Enforce Anti-Abuse Action</h3>
            <p className="text-xs text-secondary mb-4">
              Target: <b>{selectedFlag.ownerName}</b> ({selectedFlag.userType}) · Balance: 🪙 {number(selectedFlag.currentBalance)}
            </p>

            <div className="space-y-3">
              <button
                onClick={() => executeAction(selectedFlag.id, 'freeze_earning')}
                className="w-full p-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-left hover:bg-amber-100 transition-colors"
              >
                <p className="font-bold text-sm text-amber-900 dark:text-amber-100">1. Freeze Earning</p>
                <p className="text-xs text-amber-700 dark:text-amber-300">Suspends account from earning any further coins.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'freeze_redemption')}
                className="w-full p-3 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/30 text-left hover:bg-rose-100 transition-colors"
              >
                <p className="font-bold text-sm text-rose-900 dark:text-rose-100">2. Freeze Redemption</p>
                <p className="text-xs text-rose-700 dark:text-rose-300">Blocks coin burn and redemption claims.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'reverse_coins')}
                className="w-full p-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-purple-950/30 text-left hover:bg-purple-100 transition-colors"
              >
                <p className="font-bold text-sm text-purple-900 dark:text-purple-100">3. Reverse Fraudulent Coins</p>
                <p className="text-xs text-purple-700 dark:text-purple-300">Claws back coins obtained via collusion or abuse.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'unfreeze')}
                className="w-full p-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-left hover:bg-emerald-100 transition-colors"
              >
                <p className="font-bold text-sm text-emerald-900 dark:text-emerald-100">4. Unfreeze & Restore</p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">Reactivates account in good standing.</p>
              </button>

              <button
                onClick={() => executeAction(selectedFlag.id, 'mark_resolved')}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-left hover:bg-slate-100 transition-colors"
              >
                <p className="font-bold text-sm text-slate-800 dark:text-slate-200">5. Mark as Resolved</p>
                <p className="text-xs text-secondary">Close flag incident without disciplinary action.</p>
              </button>
            </div>

            <div className="mt-6 flex justify-end">
              <button onClick={() => setSelectedFlag(null)} className="app-btn-secondary px-4 py-2">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  )
}
