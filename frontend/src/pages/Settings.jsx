import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import Icon from '../components/Icon'
import api from '../lib/api'
import {
  formatTime, formatDate, formatDateTime,
  getStoredTimeFormat, getStoredDateFormat,
  setStoredTimeFormat, setStoredDateFormat,
  getTimeFormatOptions, getDateFormatOptions,
} from '../lib/formatDate'

const CATEGORY_META = {
  general: { label: 'General', icon: 'business', desc: 'Platform identity and contact information' },
  rides: { label: 'Rides & Pricing', icon: 'local_taxi', desc: 'Fare rules, surge pricing, and ride policies' },
  wallet: { label: 'Wallet & Payouts', icon: 'account_balance_wallet', desc: 'Driver payouts, wallet limits, and withdrawal rules' },
  system: { label: 'System', icon: 'tune', desc: 'Maintenance mode, app updates, and approval policies' },
}

const TABS = [
  { key: 'platform', label: 'Platform Settings', icon: 'tune' },
  { key: 'display', label: 'Display & Time', icon: 'schedule' },
  { key: 'profile', label: 'My Profile', icon: 'person' },
  { key: 'password', label: 'Change Password', icon: 'lock' },
]

function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
        checked ? 'bg-primary' : 'bg-surface-container-highest'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`} />
    </button>
  )
}

function SettingRow({ setting, onChange }) {
  const isBool = setting.dataType === 'boolean'
  const isNum = setting.dataType === 'number'

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-b border-outline-variant last:border-0">
      <div className="sm:flex-1 sm:mr-4 min-w-0">
        <p className="text-body-md font-semibold text-on-background">{setting.label}</p>
        {setting.description && <p className="text-body-sm text-secondary mt-0.5">{setting.description}</p>}
      </div>
      <div className="w-full sm:w-auto sm:shrink-0">
        {isBool ? (
          <Toggle checked={setting.value === 'true'} onChange={(v) => onChange(setting.key, v ? 'true' : 'false')} />
        ) : isNum ? (
          <input
            type="number"
            value={setting.value}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="w-full sm:w-28 border border-outline-variant rounded-lg px-3 py-1.5 text-body-sm text-right font-mono-data focus:ring-2 focus:ring-primary/20 outline-none"
          />
        ) : (
          <input
            type="text"
            value={setting.value}
            onChange={(e) => onChange(setting.key, e.target.value)}
            className="w-full sm:w-64 border border-outline-variant rounded-lg px-3 py-1.5 text-body-sm focus:ring-2 focus:ring-primary/20 outline-none"
          />
        )}
      </div>
    </div>
  )
}

export default function Settings() {
  const { admin, hasPermission } = useAuth()
  const [activeTab, setActiveTab] = useState('platform')
  const [settings, setSettings] = useState({})
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const [profileForm, setProfileForm] = useState({ name: '', phone: '' })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
  const [timeFmt, setTimeFmt] = useState(getStoredTimeFormat())
  const [dateFmt, setDateFmt] = useState(getStoredDateFormat())
  const [previewNow, setPreviewNow] = useState(new Date())

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [settingsRes, profileRes] = await Promise.all([
          api.get('/settings'),
          api.get('/settings/profile'),
        ])
        if (settingsRes.data.success) setSettings(settingsRes.data.data)
        if (profileRes.data.success) {
          setProfile(profileRes.data.data)
          setProfileForm({ name: profileRes.data.data.name || '', phone: profileRes.data.data.phone || '' })
        }
      } catch (err) {
        console.error('Failed to load settings:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  useEffect(() => {
    if (activeTab !== 'display') return
    const id = setInterval(() => setPreviewNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [activeTab])

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const handleSettingChange = (key, value) => {
    const updated = { ...settings }
    for (const cat of Object.keys(updated)) {
      updated[cat] = updated[cat].map((s) => s.key === key ? { ...s, value } : s)
    }
    setSettings(updated)
  }

  const handleSaveSettings = async () => {
    setSaving(true)
    try {
      const allSettings = Object.values(settings).flat().map((s) => ({ key: s.key, value: s.value }))
      await api.put('/settings', { settings: allSettings })
      showToast('Platform settings saved successfully')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save settings', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      const { data } = await api.put('/settings/profile', profileForm)
      if (data.success) {
        setProfile((prev) => ({ ...prev, ...profileForm }))
        showToast('Profile updated successfully')
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update profile', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveDisplay = () => {
    setStoredTimeFormat(timeFmt)
    setStoredDateFormat(dateFmt)
    window.dispatchEvent(new StorageEvent('storage', { key: 'torkk_time_format' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'torkk_date_format' }))
    window.dispatchEvent(new Event('torkk-display-pref-change'))
    showToast('Display preferences saved')
  }

  const handleChangePassword = async () => {
    if (pwForm.newPassword !== pwForm.confirmNewPassword) {
      showToast('New passwords do not match', 'error')
      return
    }
    if (pwForm.newPassword.length < 8) {
      showToast('Password must be at least 8 characters', 'error')
      return
    }
    setSaving(true)
    try {
      await api.put('/settings/password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      })
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
      showToast('Password changed successfully')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to change password', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </main>
    )
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8">
      {toast && (
        <div className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-50 px-5 py-3 rounded-xl shadow-lg text-body-sm font-bold transition-all ${
          toast.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'
        }`}>
          {toast.msg}
        </div>
      )}

      <div>
        <div className="flex items-center gap-3">
          <h2 className="text-headline-lg font-headline-lg text-on-background">Settings</h2>
          {hasPermission('settings.update') && (
            <span className="px-2 py-0.5 bg-green-50 text-green-700 rounded-full text-[10px] font-bold">Editable</span>
          )}
        </div>
        <p className="text-body-md text-secondary mt-1">Configure platform settings, profile, and security preferences.</p>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-outline-variant">
        {TABS.map((tab) => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-6 py-3 text-body-sm font-bold border-b-2 transition-colors ${
              activeTab === tab.key ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-on-surface'
            }`}>
            <Icon name={tab.icon} className="text-[18px]" /> {tab.label}
          </button>
        ))}
      </div>

      {/* ─── Platform Settings Tab ─── */}
      {activeTab === 'platform' && (
        <div className="space-y-6">
          {Object.entries(settings).map(([category, items]) => {
            const meta = CATEGORY_META[category] || { label: category, icon: 'settings', desc: '' }
            return (
              <div key={category} className="glass-card rounded-xl shadow-sm overflow-hidden">
                <div className="flex items-center gap-3 p-6 border-b border-outline-variant bg-surface-container-low/30">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Icon name={meta.icon} className="text-primary text-[20px]" />
                  </div>
                  <div>
                    <h3 className="font-headline-md font-bold text-on-background">{meta.label}</h3>
                    <p className="text-body-sm text-secondary">{meta.desc}</p>
                  </div>
                </div>
                <div className="p-6">
                  {items.map((s) => (
                    <SettingRow key={s.key} setting={s} onChange={handleSettingChange} />
                  ))}
                </div>
              </div>
            )
          })}

          {hasPermission('settings.update') && (
            <div className="flex justify-end">
              <button onClick={handleSaveSettings} disabled={saving}
                className="flex items-center gap-2 px-8 py-3 bg-primary text-on-primary rounded-xl font-bold text-sm hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-50">
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="save" className="text-[18px]" />
                )}
                Save Changes
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── Display & Time Tab ─── */}
      {activeTab === 'display' && (
        <div className="max-w-2xl space-y-6">
          <div className="glass-card rounded-xl shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 p-6 border-b border-outline-variant bg-surface-container-low/30">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Icon name="schedule" className="text-primary text-[20px]" />
              </div>
              <div>
                <h3 className="font-headline-md font-bold text-on-background">Time Format</h3>
                <p className="text-body-sm text-secondary">Choose how time is displayed in the navbar and across the admin panel</p>
              </div>
            </div>
            <div className="p-6 space-y-6">
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Time Format</label>
                <div className="grid grid-cols-2 gap-3">
                  {getTimeFormatOptions().map((opt) => (
                    <button key={opt.value} onClick={() => setTimeFmt(opt.value)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-all ${
                        timeFmt === opt.value
                          ? 'border-primary bg-primary/5 text-on-surface'
                          : 'border-outline-variant hover:border-outline text-secondary'
                      }`}>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        timeFmt === opt.value ? 'border-primary' : 'border-outline-variant'
                      }`}>
                        {timeFmt === opt.value && <div className="w-2 h-2 rounded-full bg-primary" />}
                      </div>
                      <div>
                        <p className="text-body-sm font-semibold">{opt.label}</p>
                        <p className="font-mono-data text-[11px] text-secondary mt-0.5">
                          {formatTime(previewNow, opt.value)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-2">Date Format</label>
                <div className="grid grid-cols-1 gap-3">
                  {getDateFormatOptions().map((opt) => (
                    <button key={opt.value} onClick={() => setDateFmt(opt.value)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-all ${
                        dateFmt === opt.value
                          ? 'border-primary bg-primary/5 text-on-surface'
                          : 'border-outline-variant hover:border-outline text-secondary'
                      }`}>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        dateFmt === opt.value ? 'border-primary' : 'border-outline-variant'
                      }`}>
                        {dateFmt === opt.value && <div className="w-2 h-2 rounded-full bg-primary" />}
                      </div>
                      <div>
                        <p className="text-body-sm font-semibold">{opt.label}</p>
                        <p className="font-mono-data text-[11px] text-secondary mt-0.5">
                          {formatDate(previewNow, opt.value)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live preview */}
          <div className="glass-card rounded-xl shadow-sm p-6">
            <h3 className="font-headline-md font-bold text-on-background mb-4">Live Preview</h3>
            <div className="flex items-center gap-4 p-4 bg-surface-container-low rounded-xl border border-outline-variant">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Icon name="schedule" className="text-primary text-[20px]" />
              </div>
              <div>
                <p className="font-mono-data text-headline-md font-bold text-on-surface">{formatTime(previewNow, timeFmt)}</p>
                <p className="text-body-sm text-secondary">{formatDate(previewNow, dateFmt)}</p>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button onClick={handleSaveDisplay}
              className="flex items-center gap-2 px-8 py-3 bg-primary text-on-primary rounded-xl font-bold text-sm hover:shadow-lg transition-all active:scale-[0.98]">
              <Icon name="save" className="text-[18px]" /> Save Display Preferences
            </button>
          </div>
        </div>
      )}

      {/* ─── Profile Tab ─── */}
      {activeTab === 'profile' && profile && (
        <div className="max-w-2xl space-y-6">
          <div className="glass-card rounded-xl shadow-sm p-6">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center text-on-primary font-bold text-xl">
                {profile.name?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
              </div>
              <div>
                <h3 className="font-headline-md font-bold text-on-background">{profile.name}</h3>
                <p className="text-body-sm text-secondary">{profile.email}</p>
                <p className="text-[11px] text-secondary mt-1 uppercase tracking-wider">{profile.role?.replace(/_/g, ' ')}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Full Name</label>
                <input value={profileForm.name} onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none" />
              </div>
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Email</label>
                <input value={profile.email} disabled
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md bg-surface-container-low text-secondary cursor-not-allowed" />
                <p className="text-[11px] text-secondary mt-1">Email cannot be changed from here.</p>
              </div>
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Phone</label>
                <input value={profileForm.phone} onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Optional"
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none" />
              </div>
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Last Login</label>
                <input value={profile.lastLoginAt ? formatDateTime(new Date(profile.lastLoginAt), timeFmt, dateFmt) : 'N/A'} disabled
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md bg-surface-container-low text-secondary cursor-not-allowed" />
              </div>
            </div>
          </div>

          {hasPermission('settings.update') && (
            <div className="flex justify-end">
              <button onClick={handleSaveProfile} disabled={saving}
                className="flex items-center gap-2 px-8 py-3 bg-primary text-on-primary rounded-xl font-bold text-sm hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-50">
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="save" className="text-[18px]" />
                )}
                Save Profile
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── Password Tab ─── */}
      {activeTab === 'password' && (
        <div className="max-w-lg space-y-6">
          <div className="glass-card rounded-xl shadow-sm p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center">
                <Icon name="lock" className="text-red-500 text-[20px]" />
              </div>
              <div>
                <h3 className="font-headline-md font-bold text-on-background">Change Password</h3>
                <p className="text-body-sm text-secondary">Update your account password. You will be signed out of other sessions.</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Current Password</label>
                <input type="password" value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none"
                  placeholder="Enter current password" />
              </div>
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">New Password</label>
                <input type="password" value={pwForm.newPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none"
                  placeholder="Min. 8 characters" />
              </div>
              <div>
                <label className="text-label-md text-secondary uppercase tracking-wider block mb-1">Confirm New Password</label>
                <input type="password" value={pwForm.confirmNewPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, confirmNewPassword: e.target.value }))}
                  className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-body-md focus:ring-2 focus:ring-primary/20 outline-none"
                  placeholder="Re-enter new password" />
              </div>
            </div>
          </div>

          {hasPermission('settings.update') && (
            <div className="flex justify-end">
              <button onClick={handleChangePassword} disabled={saving}
                className="flex items-center gap-2 px-8 py-3 bg-red-500 text-white rounded-xl font-bold text-sm hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-50">
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="lock" className="text-[18px]" />
                )}
                Change Password
              </button>
            </div>
          )}
        </div>
      )}
    </main>
  )
}
