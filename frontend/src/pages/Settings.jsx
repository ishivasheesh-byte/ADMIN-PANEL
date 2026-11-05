import { useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import api from '../lib/api'
import {
  formatTime, formatDate, formatDateTime,
  getStoredTimeFormat, getStoredDateFormat,
  setStoredTimeFormat, setStoredDateFormat,
  getTimeFormatOptions, getDateFormatOptions,
} from '../lib/formatDate'
import { CATEGORY_META, TABS, Toggle, OperationalLocationCard, SettingField } from './SettingsComponents'
import SupportTeamManagement from './SupportTeamManagement'

export default function Settings() {
  const { admin, hasPermission } = useAuth()
  const canManageSupportAccounts = hasPermission('admins.read') && hasPermission('admins.create') && hasPermission('admins.update') && hasPermission('roles.read')
  const visibleTabs = canManageSupportAccounts
    ? [...TABS, { key: 'support-team', label: 'Support Team', icon: 'support_agent' }]
    : TABS
  const [activeTab, setActiveTab] = useState('general')
  const [settings, setSettings] = useState({})
  const [originalSettings, setOriginalSettings] = useState({})
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const [profileForm, setProfileForm] = useState({ name: '', phone: '' })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
  const [timeFmt, setTimeFmt] = useState(getStoredTimeFormat())
  const [dateFmt, setDateFmt] = useState(getStoredDateFormat())
  const [previewNow, setPreviewNow] = useState(new Date())

  // Fetch initial data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const [settingsRes, profileRes] = await Promise.all([
        api.get('/settings'),
        api.get('/settings/profile'),
      ])
      if (settingsRes.data.success) {
        setSettings(settingsRes.data.data)
        setOriginalSettings(JSON.parse(JSON.stringify(settingsRes.data.data)))
      }
      if (profileRes.data.success) {
        setProfile(profileRes.data.data)
        setProfileForm({ name: profileRes.data.data.name || '', phone: profileRes.data.data.phone || '' })
      }
    } catch (err) {
      console.error('Failed to load settings:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Live preview clock for display tab
  useEffect(() => {
    if (activeTab !== 'display') return
    const id = setInterval(() => setPreviewNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [activeTab])

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  // Update in-memory setting value
  const handleSettingChange = (key, value) => {
    // Use the latest state so grouped changes (city + latitude + longitude)
    // do not overwrite one another in React's batched updates.
    setSettings((current) => {
      const updated = { ...current }
      let found = false
      for (const cat of Object.keys(updated)) {
        if (updated[cat]?.some((s) => s.key === key)) {
          updated[cat] = updated[cat].map((s) => s.key === key ? { ...s, value: String(value) } : s)
          found = true
          break
        }
      }
      if (!found) {
        if (!updated.general) updated.general = []
        updated.general = [...updated.general, { key, value: String(value), category: 'general', label: key, dataType: 'string' }]
      }
      return updated
    })
  }

  // Check if platform settings have uncommitted changes
  const hasUnsavedChanges = useMemo(() => {
    if (!settings || !originalSettings) return false
    const currentFlat = Object.values(settings).flat()
    const origFlat = Object.values(originalSettings).flat()
    if (currentFlat.length !== origFlat.length) return false
    return currentFlat.some((curr) => {
      const match = origFlat.find((o) => o.key === curr.key)
      return match && match.value !== curr.value
    })
  }, [settings, originalSettings])

  // Revert back to server values
  const handleRevertSettings = () => {
    setSettings(JSON.parse(JSON.stringify(originalSettings)))
    showToast('Changes discarded', 'info')
  }

  // Save platform settings via backend API contract
  const handleSaveSettings = async () => {
    setSaving(true)
    try {
      const allSettings = Object.values(settings).flat().map((s) => ({ key: s.key, value: s.value }))
      await api.put('/settings', { settings: allSettings })
      setOriginalSettings(JSON.parse(JSON.stringify(settings)))
      showToast('Platform settings saved successfully')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save settings', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Save admin profile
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

  // Save display preferences
  const handleSaveDisplay = () => {
    setStoredTimeFormat(timeFmt)
    setStoredDateFormat(dateFmt)
    window.dispatchEvent(new StorageEvent('storage', { key: 'torkk_time_format' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'torkk_date_format' }))
    window.dispatchEvent(new Event('torkk-display-pref-change'))
    showToast('Display preferences saved')
  }

  // Change admin password
  const handleChangePassword = async (e) => {
    e.preventDefault()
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
      <main className="px-4 sm:px-6 lg:px-8 xl:px-10 py-6 max-w-[1800px] mx-auto space-y-6">
        <PageHeader
          eyebrow="System Configuration"
          title="Settings"
          subtitle="Configure platform parameters, display formats, and account credentials"
          icon="tune"
        />
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </main>
    )
  }

  // Keep backend categories visible in predictable, domain-focused sections.
  const orderedCategories = ['general', 'rides', 'wallet', 'system']
  const availableCategories = Object.keys(settings)
  const sortedCategories = [
    ...orderedCategories.filter((c) => availableCategories.includes(c)),
    ...availableCategories.filter((c) => !orderedCategories.includes(c)),
  ]

  return (
    <main
      className="app-page max-w-[1800px] mx-auto space-y-5 px-4 sm:px-6 lg:px-8 py-5 lg:py-6 pb-8"
    >
      {/* Notification Toast */}
      {toast && (
        <div className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-[13.5px] font-semibold transition-all flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-error text-white' : 'bg-emerald-600 text-white'
        }`}>
          <Icon name={toast.type === 'error' ? 'error' : 'check_circle'} size={18} />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        eyebrow="System Configuration"
        title="Settings"
        subtitle="Manage platform pricing policies, automated driver verification rules, vehicle subscription catalogs, and administrative security."
        icon="tune"
        badge={hasPermission('settings.update') ? (
          <span className="app-badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
            Operations Console
          </span>
        ) : null}
      />

      {/* Tab Navigation */}
      <div className="app-card p-1.5 overflow-x-auto">
        <div role="tablist" aria-label="Settings sections" className="flex min-w-max items-center gap-1">
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              id={`settings-tab-${tab.key}`}
              aria-controls={`settings-panel-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-body-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-primary/10 text-primary shadow-xs font-semibold'
                  : 'text-secondary hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <Icon name={tab.icon} className={`text-[18px] ${isActive ? 'text-primary' : 'text-secondary'}`} />
              {tab.label}
            </button>
          )
        })}
        </div>
      </div>

      {activeTab === 'support-team' && canManageSupportAccounts && <SupportTeamManagement />}

      {/* Platform configuration is split into focused sections; all values still use the same API/save flow. */}
      {['general', 'operations', 'rides', 'wallet', 'system', 'subscriptions'].includes(activeTab) && (
        <div id={`settings-panel-${activeTab}`} role="tabpanel" aria-labelledby={`settings-tab-${activeTab}`} className="space-y-5">
          {(() => {
            const categoryForTab = activeTab === 'operations' ? 'general' : activeTab
            const categoryList = activeTab === 'general'
              ? sortedCategories.filter((category) => !['general', 'rides', 'wallet', 'system', 'subscriptions'].includes(category))
              : sortedCategories.filter((category) => category === categoryForTab)
            if (activeTab === 'general' && settings.general?.length) categoryList.unshift('general')
            if (activeTab === 'subscriptions' && !categoryList.includes('subscriptions')) categoryList.push('subscriptions')
            return categoryList.map((category) => {
            const items = settings[category] || []
            const meta = CATEGORY_META[category] || {
              label: category.charAt(0).toUpperCase() + category.slice(1).replace(/_/g, ' '),
              icon: 'settings',
              desc: 'Configuration parameters for this domain',
              badge: 'Settings',
            }

            // Dedicated UI for Subscriptions Management
            const isSubscriptions = category === 'subscriptions'
            const subSetting = isSubscriptions ? items.find((s) => s.key === 'subscription_plans') || items[0] : null
            const sectionCount = category === 'general'
              ? (activeTab === 'operations'
                ? items.filter((s) => ['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key)).length
                : items.filter((s) => !['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key)).length)
              : items.length

            return (
              <div
                key={category}
                className="app-card overflow-hidden border border-outline-variant/70 rounded-2xl bg-surface transition-all"
              >
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-outline-variant/60 bg-surface-container-low/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20">
                      <Icon name={meta.icon} className="text-[22px]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-on-surface text-body-md">{meta.label}</h3>
                        {meta.badge && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 uppercase tracking-wider">
                            {meta.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-secondary mt-0.5">{meta.desc}</p>
                    </div>
                  </div>

                  <span className="text-xs text-secondary font-medium">
                    {sectionCount} {sectionCount === 1 ? 'setting' : 'settings'}
                  </span>
                </div>

                {/* Section Body: Dedicated Subscriptions UI OR Structured 2-Column Grid */}
                <div className="p-5 sm:p-6">
                  {isSubscriptions ? (
                    <div className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-on-surface">Dedicated Subscriptions Hub</h4>
                        <p className="text-xs text-secondary max-w-xl">
                          Driver passes and customer subscription plans are managed on the dedicated Subscriptions page with real-time tariff updates and fleet analytics.
                        </p>
                      </div>
                      <Link
                        to="/subscriptions"
                        className="app-button app-button-primary px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 shrink-0 shadow-soft"
                      >
                        <Icon name="card_membership" size={16} />
                        <span>Open Subscriptions Hub</span>
                      </Link>
                    </div>
                  ) : category === 'general' && activeTab === 'operations' ? (
                    <OperationalLocationCard items={items} onChange={handleSettingChange} />
                  ) : category === 'general' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                      {items.filter((s) => !['platform_city', 'platform_address', 'platform_latitude', 'platform_longitude'].includes(s.key)).map((s) => (
                        <SettingField key={s.key} setting={s} onChange={handleSettingChange} />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                      {items.map((s) => (
                        <SettingField key={s.key} setting={s} onChange={handleSettingChange} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })
          })()}

          {/* Sticky save bar for backend-managed platform settings */}
          {hasPermission('settings.update') && (
            <div className="sticky bottom-4 z-40 w-full max-w-[1500px] mx-auto pt-4">
              <div className="p-3.5 sm:p-4 rounded-2xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-xl border border-outline-variant/80 shadow-2xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className={`w-2.5 h-2.5 rounded-full ${
                    hasUnsavedChanges ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                  }`} />
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      {hasUnsavedChanges ? 'Unsaved changes' : 'All platform settings saved'}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {hasUnsavedChanges
                        ? 'Save to apply your configuration changes.'
                        : 'Your configuration is synchronized with the server.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 ml-auto">
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleRevertSettings}
                      disabled={saving}
                      className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
                    >
                      Discard Changes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={saving}
                    className="app-btn-primary flex items-center gap-2 px-6 py-2 text-xs font-semibold shadow-soft"
                  >
                    {saving ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Icon name="save" className="text-[17px]" />
                    )}
                    <span>Save changes</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════ TAB 2: Display & Time ══════════════════ */}
      {activeTab === 'display' && (
        <div id="settings-panel-display" role="tabpanel" aria-labelledby="settings-tab-display" className="max-w-3xl space-y-6">
          <div className="app-card overflow-hidden border border-outline-variant/70 rounded-2xl bg-surface">
            <div className="flex items-center gap-3 p-5 border-b border-outline-variant/60 bg-surface-container-low/30">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20">
                <Icon name="schedule" className="text-[22px]" />
              </div>
              <div>
                <h3 className="font-semibold text-on-surface text-body-md">Time & Date Localization</h3>
                <p className="text-xs text-secondary">Control time representation format across all analytics tables and ride telemetry</p>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Time Format */}
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-2 font-semibold">
                  Time Representation
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {getTimeFormatOptions().map((opt) => {
                    const isSelected = timeFmt === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTimeFmt(opt.value)}
                        className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/5 text-on-surface shadow-xs ring-1 ring-primary/20'
                            : 'border-outline-variant hover:border-outline text-secondary bg-surface'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected ? 'border-primary' : 'border-outline-variant'
                        }`}>
                          {isSelected && <div className="w-2 h-2 rounded-full bg-primary" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold">{opt.label}</p>
                          <p className="font-mono text-xs text-secondary mt-0.5 tabular-nums">
                            {formatTime(previewNow, opt.value)}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Date Format */}
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-2 font-semibold">
                  Calendar Date Format
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {getDateFormatOptions().map((opt) => {
                    const isSelected = dateFmt === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDateFmt(opt.value)}
                        className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/5 text-on-surface shadow-xs ring-1 ring-primary/20'
                            : 'border-outline-variant hover:border-outline text-secondary bg-surface'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected ? 'border-primary' : 'border-outline-variant'
                        }`}>
                          {isSelected && <div className="w-2 h-2 rounded-full bg-primary" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold">{opt.label}</p>
                          <p className="font-mono text-xs text-secondary mt-0.5 tabular-nums">
                            {formatDate(previewNow, opt.value)}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="p-4 bg-surface-container-low/60 rounded-xl border border-outline-variant/60 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Icon name="visibility" className="text-[20px]" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-secondary uppercase tracking-wider">Live System Clock Preview</p>
                  <p className="font-mono text-xl font-bold text-on-surface mt-0.5 tabular-nums">
                    {formatTime(previewNow, timeFmt)}
                  </p>
                  <p className="text-xs text-secondary font-mono mt-0.5 tabular-nums">
                    {formatDate(previewNow, dateFmt)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSaveDisplay}
              className="app-btn-primary flex items-center gap-2 px-6 py-2.5 text-xs font-semibold shadow-soft"
            >
              <Icon name="save" className="text-[18px]" />
              <span>Save Display Preferences</span>
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 3: My Profile ══════════════════ */}
      {activeTab === 'profile' && profile && (
        <div id="settings-panel-profile" role="tabpanel" aria-labelledby="settings-tab-profile" className="max-w-2xl space-y-6">
          <div className="app-card p-6 border border-outline-variant/70 rounded-2xl bg-surface">
            {/* Avatar Header */}
            <div className="flex items-center gap-4 mb-6 pb-6 border-b border-outline-variant/60">
              <div className="w-16 h-16 rounded-2xl brand-gradient flex items-center justify-center text-white font-bold text-xl shadow-soft">
                {profile.name?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'AD'}
              </div>
              <div>
                <h3 className="font-bold text-on-surface text-lg">{profile.name}</h3>
                <p className="text-xs text-secondary">{profile.email}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="app-badge bg-primary/10 text-primary uppercase text-[10px] font-semibold tracking-wider">
                    {(typeof profile.role === 'object' ? (profile.role?.name || profile.role?.description) : profile.role)?.replace(/_/g, ' ') || 'Administrator'}
                  </span>
                  <span className="text-[11px] text-secondary">
                    • {profile.permissions?.length || 0} permissions granted
                  </span>
                </div>
              </div>
            </div>

            {/* Profile Form in 2 Columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Administrator Full Name
                </label>
                <input
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Email Address
                </label>
                <input
                  value={profile.email}
                  disabled
                  className="app-input w-full px-3.5 bg-surface-container-low text-secondary cursor-not-allowed text-[13.5px]"
                />
                <p className="text-[10px] text-secondary mt-1">Managed via system authentication credentials.</p>
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Contact Phone
                </label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="app-input w-full px-3.5 text-[13.5px]"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Last Login Session
                </label>
                <input
                  value={profile.lastLoginAt ? formatDateTime(new Date(profile.lastLoginAt), timeFmt, dateFmt) : 'Current Session'}
                  disabled
                  className="app-input w-full px-3.5 bg-surface-container-low text-secondary cursor-not-allowed font-mono text-[12px] tabular-nums"
                />
              </div>
            </div>
          </div>

          {hasPermission('settings.update') && (
            <div className="flex justify-end">
              <button
                onClick={handleSaveProfile}
                disabled={saving}
                className="app-btn-primary flex items-center gap-2 px-6 py-2.5 text-xs font-semibold shadow-soft"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon name="save" className="text-[18px]" />
                )}
                <span>Save Profile Information</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════ TAB 4: Change Password ══════════════════ */}
      {activeTab === 'password' && (
        <div id="settings-panel-password" role="tabpanel" aria-labelledby="settings-tab-password" className="max-w-xl space-y-6">
          <div className="app-card p-6 border border-outline-variant/70 rounded-2xl bg-surface">
            <div className="flex items-center gap-3 mb-6 pb-6 border-b border-outline-variant/60">
              <div className="w-10 h-10 rounded-xl bg-error/10 text-error flex items-center justify-center shrink-0 border border-error/20">
                <Icon name="lock" className="text-[22px]" />
              </div>
              <div>
                <h3 className="font-bold text-on-surface text-body-md">Change Password</h3>
                <p className="text-xs text-secondary">
                  Update your admin security password. You will need to sign in again across active sessions.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                  placeholder="Enter your current password"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                  placeholder="Minimum 8 characters"
                />
              </div>

              <div>
                <label className="text-xs text-secondary uppercase tracking-wider block mb-1.5 font-semibold">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.confirmNewPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, confirmNewPassword: e.target.value }))}
                  className="app-input w-full px-3.5 text-[13.5px]"
                  placeholder="Re-enter your new password"
                />
              </div>

              {pwForm.newPassword && pwForm.confirmNewPassword && (
                <div className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                  pwForm.newPassword === pwForm.confirmNewPassword
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-error/10 text-error'
                }`}>
                  <Icon name={pwForm.newPassword === pwForm.confirmNewPassword ? 'check_circle' : 'error'} size={15} />
                  <span>
                    {pwForm.newPassword === pwForm.confirmNewPassword
                      ? 'Passwords match'
                      : 'Passwords do not match'}
                  </span>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving || !pwForm.currentPassword || !pwForm.newPassword}
                  className="px-6 py-2.5 bg-error text-white rounded-xl font-semibold text-xs hover:opacity-90 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center gap-2 shadow-xs"
                >
                  {saving ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon name="lock_reset" className="text-[18px]" />
                  )}
                  <span>Update Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
