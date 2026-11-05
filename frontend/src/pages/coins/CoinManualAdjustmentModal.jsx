import { useToast } from '../../contexts/ToastContext'
import { useState } from 'react'
import api from '../../lib/api'
import Icon from '../../components/Icon'
import { extractRows, number, useResource } from './shared'

export function ManualAdjustmentModal({ initialAccount, onClose, onSuccess }) {
  const { showSuccess, showError } = useToast()
  const [searchAccount, setSearchAccount] = useState(initialAccount?.id || '')
  const [selectedAccount, setSelectedAccount] = useState(initialAccount || null)
  const [type, setType] = useState('CREDIT')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('Customer Compensation')
  const [adminNote, setAdminNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Quick account search if not passed
  const accountsResource = useResource('/coins/accounts')
  const accountsList = extractRows(accountsResource.data)

  const submit = async (e) => {
    e.preventDefault()
    if (!selectedAccount?.ownerPhone) {
      showError('Please select a target coin account.')
      return
    }
    if (!amount || Number(amount) <= 0) {
      showError('Please provide a valid positive coin amount.')
      return
    }
    if (!adminNote.trim()) {
      showError('Internal admin justification note is mandatory.')
      return
    }

    setSubmitting(true)
    try {
      await api.post('/coins/adjustments', {
        phone: selectedAccount.ownerPhone,
        user_type: selectedAccount.ownerType,
        type,
        amount: Number(amount),
        reason,
        adminNote,
      })
      showSuccess(`Successfully ${type === 'CREDIT' ? 'credited' : 'debited'} ${amount} Coins.`)
      onSuccess()
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to execute coin adjustment.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app-modal-backdrop">
      <div className="app-modal p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-on-surface">New Manual Adjustment</h3>
          <button onClick={onClose} className="text-secondary hover:text-on-surface">
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Compliance Guardrail Alert */}
        <div className="mb-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200 text-xs flex items-start gap-2.5">
          <Icon name="warning" size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Closed-Loop Loyalty Coins Only (Non-Cash)</p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
              Manual adjustments credit or debit non-monetary loyalty units (Torkk Coins) into the user's loyalty ledger. Never use this to issue fiat cash, currency compensation, or bank refunds. Cash transactions must be processed strictly through the Banking/Wallet Settlement module.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {/* Account Selector */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target Account</label>
            {selectedAccount?.id ? (
              <div className="mt-1 p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-on-surface">{selectedAccount.ownerName || 'User'}</p>
                  <p className="text-xs text-secondary">
                    {selectedAccount.ownerType} ID: {selectedAccount.userId || selectedAccount.customerId || selectedAccount.driverId || selectedAccount.id} · Current Balance: 🪙 {number(selectedAccount.currentBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAccount(null)}
                  className="text-xs text-purple-600 hover:underline"
                >
                  Change
                </button>
              </div>
            ) : (
              <select
                value={selectedAccount?.id || ''}
                onChange={(e) => {
                  const target = accountsList.find((a) => a.id === e.target.value)
                  if (target) setSelectedAccount(target)
                }}
                className="app-input w-full mt-1"
                required
              >
                <option value="">Select a customer or driver account…</option>
                {accountsList.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.ownerName || 'Account'} ({a.ownerType || 'user'}) - Balance: {number(a.currentBalance)} Coins
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Type: Credit or Debit */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setType('CREDIT')}
              className={`p-3 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                type === 'CREDIT'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shadow-xs'
                  : 'border-outline-variant/60 text-secondary'
              }`}
            >
              <Icon name="add_circle" size={18} />
              Credit Coins (+)
            </button>
            <button
              type="button"
              onClick={() => setType('DEBIT')}
              className={`p-3 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                type === 'DEBIT'
                  ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 shadow-xs'
                  : 'border-outline-variant/60 text-secondary'
              }`}
            >
              <Icon name="remove_circle" size={18} />
              Debit Coins (-)
            </button>
          </div>

          {/* Amount */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Coin Amount (🪙 Coins - Non-Monetary Loyalty Units)
            </label>
            <div className="relative mt-1">
              <input
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 250"
                className="app-input w-full pr-16 font-bold text-lg tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-secondary pointer-events-none">
                Coins
              </span>
            </div>
            <p className="text-[10px] text-secondary mt-1">Units: Closed-loop Torkk Coins. Not convertible to cash or bank balances.</p>
          </div>

          {/* Reason */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Adjustment Reason</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="app-input w-full mt-1"
            >
              <option value="Customer Compensation">Customer Compensation (Service Delay)</option>
              <option value="System Error Correction">System Error Correction</option>
              <option value="Promotional Grant">Promotional Grant / Campaign</option>
              <option value="Fraud Reversal">Fraud Reversal / Policy Deduction</option>
              <option value="Goodwill Credit">Goodwill Loyalty Credit</option>
              <option value="Other">Other (Documented in note)</option>
            </select>
          </div>

          {/* Internal Admin Note */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Admin Justification Note <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Provide context and ticket ID or internal reason for audit purposes…"
              className="app-input w-full mt-1 p-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-outline-variant/60">
            <button type="button" onClick={onClose} className="app-btn-secondary px-4 py-2">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="app-btn-primary px-4 py-2">
              {submitting ? 'Executing…' : 'Confirm Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
