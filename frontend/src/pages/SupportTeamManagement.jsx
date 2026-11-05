import { useCallback, useEffect, useState } from 'react'
import api from '../lib/api'
import Icon from '../components/Icon'

const emptyForm = { name: '', email: '', phone: '', password: '' }

export default function SupportTeamManagement() {
  const [supportRole, setSupportRole] = useState(null)
  const [admins, setAdmins] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [resetTarget, setResetTarget] = useState(null)
  const [resetPassword, setResetPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadTeam = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const rolesResponse = await api.get('/admin/roles')
      const role = (rolesResponse.data.data || []).find((item) => item.name === 'support_executive')
      if (!role) {
        setSupportRole(null)
        setAdmins([])
        setError('The support role is not available yet. Ensure backend RBAC bootstrap has run.')
        return
      }
      setSupportRole(role)
      const adminsResponse = await api.get('/admin/admins', {
        params: { roleId: role.id, limit: 100, page: 1 },
      })
      setAdmins(adminsResponse.data.data || [])
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load support team accounts.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadTeam() }, [loadTeam])

  const handleCreate = async (event) => {
    event.preventDefault()
    if (!supportRole || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/admin/admins', {
        ...form,
        email: form.email.trim(),
        name: form.name.trim(),
        phone: form.phone.trim() || undefined,
        roleId: supportRole.id,
      })
      setForm(emptyForm)
      setNotice('Support account created. Share its login details with the assigned agent securely.')
      await loadTeam()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not create the support account.')
    } finally {
      setSaving(false)
    }
  }

  const toggleAccount = async (account) => {
    setError('')
    setNotice('')
    try {
      await api.put(`/admin/admins/${account.id}`, { isActive: !account.isActive })
      setNotice(`${account.name}'s account ${account.isActive ? 'disabled' : 'enabled'}.`)
      await loadTeam()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this account.')
    }
  }

  const handleResetPassword = async (event) => {
    event.preventDefault()
    if (!resetTarget || resetPassword.length < 12 || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/admin/admins/${resetTarget.id}/reset-password`, { password: resetPassword })
      setNotice(`Password reset for ${resetTarget.name}. Share the new password securely.`)
      setResetTarget(null)
      setResetPassword('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not reset this account password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section id="settings-panel-support-team" role="tabpanel" aria-labelledby="settings-tab-support-team" className="space-y-5">
      <div className="app-card p-5 sm:p-6 space-y-2">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon name="support_agent" size={21} /></span>
          <div>
            <h2 className="text-base font-bold text-on-surface">Customer support access</h2>
            <p className="mt-1 max-w-3xl text-sm text-secondary">Create individual agent accounts with the restricted Support role. Agents can work assigned tickets and claim unassigned ones; they cannot open operational admin pages.</p>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      <form onSubmit={handleCreate} className="app-card p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-on-surface">Create support agent</h3>
          <p className="mt-1 text-xs text-secondary">Use a unique work email and a temporary password of at least 12 characters.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-secondary">Full name
            <input required autoComplete="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="app-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-secondary">Work email
            <input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="app-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-secondary">Phone (optional)
            <input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} className="app-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-secondary">Temporary password
            <input required type="password" autoComplete="new-password" minLength={12} value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} className="app-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm" />
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving || loading || !supportRole} className="app-button app-button-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50">
            <Icon name="person_add" size={17} />{saving ? 'Creating…' : 'Create support account'}
          </button>
        </div>
      </form>

      <div className="app-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-outline-variant/60 px-5 py-4">
          <div><h3 className="text-sm font-bold text-on-surface">Support accounts</h3><p className="mt-0.5 text-xs text-secondary">Disable access immediately or reset an agent password.</p></div>
          <button type="button" onClick={loadTeam} disabled={loading} aria-label="Refresh support accounts" className="rounded-lg p-2 text-secondary hover:bg-surface-container-low"><Icon name="refresh" size={18} /></button>
        </div>
        {loading ? <div className="p-8 text-center text-sm text-secondary">Loading support accounts…</div> : admins.length === 0 ? (
          <div className="p-8 text-center text-sm text-secondary">No support accounts yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="bg-surface-container-low text-[11px] uppercase tracking-wide text-secondary"><th className="px-5 py-3">Agent</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Last login</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-outline-variant/50">
                {admins.map((account) => (
                  <tr key={account.id}>
                    <td className="px-5 py-3 font-semibold text-on-surface">{account.name}</td>
                    <td className="px-5 py-3 text-secondary">{account.email}</td>
                    <td className="px-5 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${account.isActive ? 'bg-emerald-500/10 text-emerald-700' : 'bg-slate-500/10 text-secondary'}`}>{account.isActive ? 'Active' : 'Disabled'}</span></td>
                    <td className="px-5 py-3 text-xs text-secondary">{account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleString() : 'Never'}</td>
                    <td className="px-5 py-3"><div className="flex justify-end gap-2">
                      <button type="button" onClick={() => { setResetTarget(account); setResetPassword(''); setError(''); setNotice('') }} className="app-button app-button-secondary rounded-lg px-3 py-1.5 text-[11px] font-semibold">Reset password</button>
                      <button type="button" onClick={() => toggleAccount(account)} className="app-button app-button-secondary rounded-lg px-3 py-1.5 text-[11px] font-semibold">{account.isActive ? 'Disable' : 'Enable'}</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {resetTarget && (
        <div className="app-modal-backdrop" onClick={() => setResetTarget(null)}>
          <form onSubmit={handleResetPassword} className="app-modal w-full max-w-md space-y-4 p-6" onClick={(event) => event.stopPropagation()}>
            <div><h3 className="text-base font-bold text-on-surface">Reset agent password</h3><p className="mt-1 text-sm text-secondary">Set a new password for {resetTarget.name}. Refresh sessions are revoked; already-issued access tokens expire normally.</p></div>
            <label className="block space-y-1 text-xs font-semibold text-secondary">New temporary password
              <input autoFocus required type="password" autoComplete="new-password" minLength={12} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} className="app-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetTarget(null)} className="app-button app-button-secondary rounded-xl px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={saving || resetPassword.length < 12} className="app-button app-button-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50">{saving ? 'Resetting…' : 'Reset password'}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
