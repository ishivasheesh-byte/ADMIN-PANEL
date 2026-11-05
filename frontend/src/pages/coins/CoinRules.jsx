import { useState, useMemo } from 'react'
import { useToast } from '../../contexts/ToastContext'
import api from '../../lib/api'
import Icon from '../../components/Icon'
import { Page, extractRows, number, useResource } from './shared'

export function CoinRulesPage() {
  const [activeTab, setActiveTab] = useState('all') // 'all', 'customer', 'driver'
  const [search, setSearch] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [editingRule, setEditingRule] = useState(null)
  const { showSuccess, showError } = useToast()

  const resource = useResource('/coins/rules', refresh)
  const allRules = extractRows(resource.data)
  const activeRules = allRules.filter((rule) => Boolean(rule.isEnabled)).length
  const customerRules = allRules.filter((rule) => rule.audience === 'customer' || rule.audience === 'both').length
  const driverRules = allRules.filter((rule) => rule.audience === 'driver' || rule.audience === 'both').length

  const filteredRules = useMemo(() => {
    return allRules.filter((rule) => {
      if (activeTab === 'customer' && rule.audience !== 'customer' && rule.audience !== 'both') return false
      if (activeTab === 'driver' && rule.audience !== 'driver' && rule.audience !== 'both') return false
      if (search) {
        const query = search.toLowerCase()
        return (
          rule.name?.toLowerCase().includes(query) ||
          rule.code?.toLowerCase().includes(query) ||
          rule.eventKey?.toLowerCase().includes(query)
        )
      }
      return true
    })
  }, [allRules, activeTab, search])

  const toggleRule = async (rule) => {
    const nextState = !rule.isEnabled
    if (!window.confirm(`${nextState ? 'Enable' : 'Disable'} “${rule.name}”? ${nextState ? 'This rule can start awarding coins.' : 'This will stop future rewards from this rule.'}`)) return
    try {
      await api.patch(`/coins/rules/${rule.id}/toggle`, { isEnabled: nextState })
      showSuccess(`Rule "${rule.name}" is now ${nextState ? 'Active' : 'Disabled'}`)
      setRefresh((v) => v + 1)
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update rule status.')
    }
  }

  return (
    <Page
      title="Coin Rules"
      description="Manage earning rules and reward limits for customers and drivers."
      icon="rule"
      actions={
        <button onClick={() => setEditingRule({})} className="app-btn-primary gap-2 w-full sm:w-auto justify-center">
          <Icon name="add" size={18} />
          Create rule
        </button>
      }
    >
      {/* Live rule summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Coin rule summary">
        {[
          { label: 'Total rules', value: allRules.length, caption: 'All configured rules', icon: 'rule', tone: 'bg-purple-500/10 text-purple-600 dark:text-purple-300' },
          { label: 'Active rules', value: activeRules, caption: 'Currently enabled', icon: 'check_circle', tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' },
          { label: 'Customer rules', value: customerRules, caption: 'Includes shared rules', icon: 'group', tone: 'bg-blue-500/10 text-blue-600 dark:text-blue-300' },
          { label: 'Driver rules', value: driverRules, caption: 'Includes shared rules', icon: 'directions_car', tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300' },
        ].map((item) => (
          <div key={item.label} className="app-card flex items-center gap-3 p-4 sm:p-5">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
              <Icon name={item.icon} size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-secondary">{item.label}</p>
              <p className="mt-0.5 text-2xl font-bold leading-none text-on-surface tabular-nums">{resource.loading ? '—' : number(item.value)}</p>
              <p className="mt-1 text-[11px] text-secondary">{item.caption}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Compact, persistent system policies */}
      <section aria-label="System coin policies" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-purple-500/20 bg-purple-500/[0.04] px-4 py-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300"><Icon name="toll" size={17} /></span>
          <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
            <div><p className="text-xs font-bold text-on-surface">Standard conversion</p><p className="mt-0.5 text-[11px] text-secondary">Fixed platform benefit cap</p></div>
            <p className="mt-2 text-sm font-extrabold text-purple-700 dark:text-purple-300 tabular-nums sm:mt-0">100 coins = ₹10 benefit cap</p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.035] px-4 py-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300"><Icon name="lock" size={17} /></span>
          <div className="min-w-0"><p className="text-xs font-bold text-on-surface">Non-cash system policy <span className="ml-1 font-medium text-rose-700 dark:text-rose-300">· Protected</span></p><p className="mt-0.5 text-[11px] text-secondary">Direct payouts are prohibited. Coin balances cannot be withdrawn as cash.</p></div>
        </div>
      </section>

      <section className="app-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Filter coin rules">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto bg-surface-container-low p-1 rounded-xl border border-outline-variant/60 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('all')}
            aria-pressed={activeTab === 'all'}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'all' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
            }`}
          >
            All <span className="ml-1 opacity-75">{resource.loading ? '—' : allRules.length}</span>
          </button>
          <button
            onClick={() => setActiveTab('customer')}
            aria-pressed={activeTab === 'customer'}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'customer' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
            }`}
          >
            Customer
          </button>
          <button
            onClick={() => setActiveTab('driver')}
            aria-pressed={activeTab === 'driver'}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'driver' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
            }`}
          >
            Driver
          </button>
        </div>

        <div className="relative w-full sm:max-w-sm sm:flex-1">
          <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, or event key…"
            className="app-input w-full pl-9 py-1.5 text-xs"
            aria-label="Search rules by name, code, or event key"
          />
        </div>
      </section>

      <section className="app-card overflow-hidden">
        <div className="border-b border-outline-variant/40 px-5 py-4 sm:px-6">
          <h2 className="text-base font-bold text-on-surface">Rules catalog</h2>
          <p className="mt-1 text-xs text-secondary">{resource.loading ? 'Loading rules…' : `${filteredRules.length} ${filteredRules.length === 1 ? 'rule' : 'rules'} shown`}</p>
        </div>
        {resource.loading ? (
          <div className="py-14 text-center text-sm text-secondary">Loading rules…</div>
        ) : resource.error ? (
          <div className="m-4 rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm text-rose-700 dark:text-rose-300" role="alert">{resource.error}</div>
        ) : filteredRules.length === 0 ? (
          <div className="py-14 text-center text-sm text-secondary"><Icon name="search_off" size={24} className="mx-auto mb-2 opacity-60" />No coin rules match the selection.</div>
        ) : (
          <>
          <div className="space-y-3 p-3 md:hidden">
            {filteredRules.map((rule) => (
              <article key={rule.id} className="rounded-xl border border-outline-variant/60 bg-surface p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="truncate text-sm font-bold text-on-surface">{rule.name}</h3><p className="mt-0.5 truncate font-mono text-[10px] text-secondary">{rule.code}</p></div>
                  <span className={`shrink-0 capitalize rounded-full px-2 py-1 text-[10px] font-bold ${rule.audience === 'driver' ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' : rule.audience === 'both' ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300' : 'bg-blue-500/10 text-blue-700 dark:text-blue-300'}`}>{rule.audience || '—'}</span>
                </div>
                <p className="mt-3 break-all font-mono text-[10px] text-secondary">{rule.eventKey || '—'}</p>
                <div className="mt-3 flex items-center justify-between border-t border-outline-variant/50 pt-3">
                  <div><p className="inline-flex items-center gap-1 text-sm font-bold text-purple-700 dark:text-purple-300"><Icon name="toll" size={15} />+{number(rule.fixedCoinAmount)}</p><p className="mt-0.5 text-[10px] text-secondary">{rule.dailyLimit ? `Max ${rule.dailyLimit}/day` : 'No daily cap'}{rule.monthlyLimit ? ` · ${rule.monthlyLimit}/month` : ''}</p></div>
                  <div className="flex items-center gap-3">
                    <button type="button" role="switch" aria-checked={Boolean(rule.isEnabled)} aria-label={`${rule.isEnabled ? 'Disable' : 'Enable'} ${rule.name}`} onClick={() => toggleRule(rule)} className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none ${rule.isEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`}><span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${rule.isEnabled ? 'translate-x-5' : 'translate-x-0'}`} /></button>
                    <button type="button" onClick={() => setEditingRule(rule)} className="app-btn-secondary px-2.5 py-1 text-xs gap-1"><Icon name="edit" size={14} />Edit</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-outline-variant/60 bg-surface-container-low text-[10px] font-bold uppercase tracking-wider text-secondary">
                <tr>
                  <th className="py-3 px-4">Rule</th>
                  <th className="py-3 px-4">Event key</th>
                  <th className="py-3 px-4">Audience</th>
                  <th className="py-3 px-4 text-right">Reward</th>
                  <th className="py-3 px-4">Limit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {filteredRules.map((rule) => (
                  <tr key={rule.id} className="border-b border-outline-variant/40 last:border-0 hover:bg-surface-container-low/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <div>
                        <p className="font-semibold text-on-surface">{rule.name}</p>
                        <p className="text-xs font-mono text-secondary">{rule.code}</p>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {rule.eventKey || '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`capitalize px-2.5 py-1 rounded-full text-[10px] font-bold ${rule.audience === 'driver' ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' : rule.audience === 'both' ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300' : 'bg-blue-500/10 text-blue-700 dark:text-blue-300'}`}>
                        {rule.audience || '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="inline-flex items-center justify-end gap-1.5 font-bold text-purple-700 dark:text-purple-300 tabular-nums"><Icon name="toll" size={15} />+{number(rule.fixedCoinAmount)}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {rule.dailyLimit ? `Max ${rule.dailyLimit}/day` : 'No daily cap'}
                      {rule.monthlyLimit ? <span className="block mt-0.5 text-[10px] text-secondary">Max {rule.monthlyLimit}/month</span> : null}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => toggleRule(rule)}
                        type="button"
                        role="switch"
                        aria-checked={Boolean(rule.isEnabled)}
                        aria-label={`${rule.isEnabled ? 'Disable' : 'Enable'} ${rule.name}`}
                        title={`${rule.isEnabled ? 'Disable' : 'Enable'} rule`}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          rule.isEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            rule.isEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setEditingRule(rule)}
                        className="app-btn-secondary px-2.5 py-1 text-xs gap-1"
                      >
                        <Icon name="edit" size={14} />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {/* Rule Create/Edit Modal */}
      {editingRule && (
        <RuleEditModal
          rule={editingRule}
          onClose={() => setEditingRule(null)}
          onSuccess={() => {
            setEditingRule(null)
            setRefresh((v) => v + 1)
          }}
        />
      )}
    </Page>
  )
}

function RuleEditModal({ rule, onClose, onSuccess }) {
  const isEditing = Boolean(rule.id)
  const { showSuccess, showError } = useToast()
  const [form, setForm] = useState({
    code: rule.code || '',
    name: rule.name || '',
    description: rule.description || '',
    eventKey: rule.eventKey || '',
    audience: rule.audience || 'customer',
    fixedCoinAmount: rule.fixedCoinAmount || 50,
    dailyLimit: rule.dailyLimit || '',
    monthlyLimit: rule.monthlyLimit || '',
    isEnabled: rule.isEnabled ?? true,
  })
  const originalForm = useMemo(() => ({
    code: rule.code || '', name: rule.name || '', description: rule.description || '',
    eventKey: rule.eventKey || '', audience: rule.audience || 'customer',
    fixedCoinAmount: rule.fixedCoinAmount || 50, dailyLimit: rule.dailyLimit || '',
    monthlyLimit: rule.monthlyLimit || '', isEnabled: rule.isEnabled ?? true,
  }), [rule])
  const isDirty = JSON.stringify(form) !== JSON.stringify(originalForm)
  const [saving, setSaving] = useState(false)

  const close = () => {
    if (isDirty && !window.confirm('Discard your unsaved coin rule changes?')) return
    onClose()
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!Number.isInteger(Number(form.fixedCoinAmount)) || Number(form.fixedCoinAmount) < 1) {
      showError('Coin reward must be a positive whole number.')
      return
    }
    if ((form.dailyLimit && (!Number.isInteger(Number(form.dailyLimit)) || Number(form.dailyLimit) < 1)) || (form.monthlyLimit && (!Number.isInteger(Number(form.monthlyLimit)) || Number(form.monthlyLimit) < 1))) {
      showError('Frequency limits must be positive whole numbers.')
      return
    }
    setSaving(true)
    try {
      const payloadData = {
        ...form,
        fixedCoinAmount: Number(form.fixedCoinAmount),
        dailyLimit: form.dailyLimit ? Number(form.dailyLimit) : null,
        monthlyLimit: form.monthlyLimit ? Number(form.monthlyLimit) : null,
      }
      if (isEditing) {
        await api.patch(`/coins/rules/${rule.id}`, payloadData)
        showSuccess('Rule updated successfully.')
      } else {
        await api.post('/coins/rules', payloadData)
        showSuccess('Rule created successfully.')
      }
      onSuccess()
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to save coin rule.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-950/40 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="coin-rule-drawer-title" className="flex h-full w-full max-w-xl flex-col border-l border-outline-variant/60 bg-surface shadow-2xl animate-fade-in">
        <div className="flex items-start justify-between border-b border-outline-variant/60 px-5 py-4 sm:px-7">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Coins & Rewards / Coin Rules</p><h3 id="coin-rule-drawer-title" className="mt-1 text-lg font-bold text-on-surface">{isEditing ? 'Edit coin rule' : 'Create coin rule'}</h3><p className="mt-1 text-xs text-secondary">Set the trigger, audience, reward, and earning limits.</p></div>
          <button type="button" onClick={close} aria-label="Close editor" className="rounded-lg p-2 text-secondary hover:bg-surface-container-low hover:text-on-surface"><Icon name="close" size={19} /></button>
        </div>
        <form id="coin-rule-form" onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Rule code</label>
              <input
                type="text"
                required
                disabled={isEditing}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. CUST_RIDE_1"
                className="app-input w-full mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Event key</label>
              <input
                type="text"
                required
                value={form.eventKey}
                onChange={(e) => setForm({ ...form, eventKey: e.target.value })}
                placeholder="e.g. user.ride_completed"
                className="app-input w-full mt-1 font-mono text-xs"
              />
            </div>
          </div>

          <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Rule name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. First Ride Bonus"
              className="app-input w-full mt-1"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Audience</label>
              <select
                value={form.audience}
                onChange={(e) => setForm({ ...form, audience: e.target.value })}
                className="app-input w-full mt-1"
              >
                <option value="customer">Customer</option>
                <option value="driver">Driver</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Coins awarded</label>
              <input
                type="number"
                min="1"
                required
                value={form.fixedCoinAmount}
                onChange={(e) => setForm({ ...form, fixedCoinAmount: e.target.value })}
                className="app-input w-full mt-1 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Description (Optional)</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Explain what action earns this reward" className="app-input mt-1 w-full resize-y" />
          </div>

          <div>
            <div className="mb-2"><p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Frequency limits</p><p className="mt-0.5 text-[11px] text-secondary">Leave blank to allow unlimited earning at that interval.</p></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Daily Limit (Optional)</label>
              <input
                type="number"
                min="1"
                value={form.dailyLimit}
                onChange={(e) => setForm({ ...form, dailyLimit: e.target.value })}
                placeholder="No limit"
                className="app-input w-full mt-1 tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Monthly limit (Optional)</label>
              <input
                type="number"
                min="1"
                value={form.monthlyLimit}
                onChange={(e) => setForm({ ...form, monthlyLimit: e.target.value })}
                placeholder="No limit"
                className="app-input w-full mt-1 tabular-nums"
              />
            </div>
          </div>
          </div>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-outline-variant/60 bg-surface-container-low/60 p-3.5">
            <span><span className="block text-xs font-semibold text-on-surface">Rule status</span><span className="mt-0.5 block text-[11px] text-secondary">{form.isEnabled ? 'Enabled for future qualifying events' : 'Disabled; no new rewards will be issued'}</span></span>
            <input type="checkbox" checked={Boolean(form.isEnabled)} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
          </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-outline-variant/60 bg-surface px-5 py-4 sm:px-7">
            <button type="button" onClick={close} className="app-btn-secondary px-4 py-2">Cancel</button>
            <button type="submit" disabled={saving} className="app-btn-primary px-4 py-2 disabled:cursor-not-allowed disabled:opacity-60"><Icon name={saving ? 'progress_activity' : 'check'} size={16} />{saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create rule'}</button>
          </div>
        </form>
      </aside>
    </div>
  )
}
