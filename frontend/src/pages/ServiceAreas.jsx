import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'

const emptyForm = { name: '', city: '', latitude: '', longitude: '', radiusKm: '5' }

const CITY_PRESETS = [
  { label: 'Delhi NCR', city: 'Delhi', name: 'Delhi NCR Hub', lat: '28.6139', lng: '77.2090', radius: '25' },
  { label: 'Mumbai Metro', city: 'Mumbai', name: 'Mumbai Metropolitan', lat: '19.0760', lng: '72.8777', radius: '20' },
  { label: 'Bengaluru', city: 'Bengaluru', name: 'Bengaluru Central', lat: '12.9716', lng: '77.5946', radius: '18' },
  { label: 'Hyderabad', city: 'Hyderabad', name: 'Hyderabad Cyberabad', lat: '17.3850', lng: '78.4867', radius: '18' },
  { label: 'Pune', city: 'Pune', name: 'Pune City Hub', lat: '18.5204', lng: '73.8567', radius: '15' },
  { label: 'Kolkata', city: 'Kolkata', name: 'Kolkata Metro', lat: '22.5726', lng: '88.3639', radius: '15' },
  { label: 'Chennai', city: 'Chennai', name: 'Chennai Central', lat: '13.0827', lng: '80.2707', radius: '15' },
]

export default function ServiceAreas() {
  const { hasPermission } = useAuth()
  const { addToast } = useToast()
  const [areas, setAreas] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const canManage = hasPermission('service_areas.manage')

  const loadAreas = useCallback(async () => {
    try {
      setLoading(true)
      const { data } = await api.get('/admin/service-areas')
      setAreas(data.data || [])
    } catch (error) {
      addToast(error.response?.data?.message || 'Could not load service areas.', 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast])

  useEffect(() => {
    loadAreas()
  }, [loadAreas])

  const activeCount = useMemo(() => areas.filter((a) => a.isActive).length, [areas])
  const inactiveCount = useMemo(() => areas.length - activeCount, [areas, activeCount])
  const totalRadius = useMemo(
    () => areas.reduce((sum, a) => sum + (Number(a.radiusKm) || 0), 0).toFixed(1),
    [areas]
  )

  const applyPreset = (preset) => {
    setForm({
      name: preset.name,
      city: preset.city,
      latitude: preset.lat,
      longitude: preset.lng,
      radiusKm: preset.radius,
    })
  }

  const createArea = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await api.post('/admin/service-areas', {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        radiusKm: Number(form.radiusKm),
      })
      setForm(emptyForm)
      addToast('Service area created in staging. Activate it to launch coverage and alert users.', 'success')
      await loadAreas()
    } catch (error) {
      addToast(error.response?.data?.message || 'Could not create service area.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const setActive = async (area) => {
    setBusyId(area.id)
    try {
      const action = area.isActive ? 'deactivate' : 'activate'
      const { data } = await api.patch(`/admin/service-areas/${area.id}/${action}`)
      addToast(
        area.isActive
          ? 'Service area deactivated.'
          : data.notificationQueued
          ? 'Service area activated! Location notifications have been queued for registered "Notify Me" users.'
          : 'Service area activated.',
        'success'
      )
      await loadAreas()
    } catch (error) {
      addToast(error.response?.data?.message || 'Could not update service area.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const deleteArea = async (area) => {
    if (!window.confirm(`Are you sure you want to remove coverage area "${area.name}"?`)) return
    setBusyId(area.id)
    try {
      await api.delete(`/admin/service-areas/${area.id}`)
      addToast('Service area deleted successfully.', 'success')
      await loadAreas()
    } catch (error) {
      addToast(error.response?.data?.message || 'Could not delete service area.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className="app-page px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      {/* Page Header with brand logo box and actions */}
      <PageHeader
        title="Service Areas"
        icon="map"
        description="Manage regional coverage areas, define geo-radius zones, and alert waiting customers when service launches."
        badge={activeCount > 0 ? `${activeCount} Active` : null}
        actions={
          <button
            type="button"
            onClick={loadAreas}
            disabled={loading}
            title="Refresh Service Areas"
            className="app-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-2 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-50"
          >
            <Icon name="refresh" size={17} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Coverage Areas"
          value={areas.length}
          icon="map"
          iconBg="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          sub="Operational & staging zones"
        />
        <StatCard
          label="Active Coverage"
          value={activeCount}
          icon="check_circle"
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          live={activeCount > 0}
          sub="Live zones accepting rides"
        />
        <StatCard
          label="Pending / Staging"
          value={inactiveCount}
          icon="schedule"
          iconBg="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          sub="Ready for launch & notification"
        />
        <StatCard
          label="Total Reach Radius"
          value={`${totalRadius} km`}
          icon="radar"
          iconBg="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
          sub="Combined coverage radius"
        />
      </div>

      {/* Create New Service Area Card */}
      {canManage && (
        <div className="app-card p-5 sm:p-6 rounded-2xl border border-outline-variant bg-surface space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Icon name="add_location_alt" size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-on-surface">Add New Coverage Zone</h3>
                <p className="text-xs text-secondary mt-0.5">
                  New areas start inactive. Activating an area dispatches outbox notifications to registered "Notify Me" customers within the coverage radius.
                </p>
              </div>
            </div>

            {/* Quick city presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-secondary mr-1">Presets:</span>
              {CITY_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-surface-container hover:bg-primary/10 hover:text-primary transition-colors text-secondary"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={createArea} className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Area Name
                </label>
                <input
                  required
                  maxLength={120}
                  placeholder="e.g. South Delhi Hub"
                  className="app-input text-xs w-full"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  City
                </label>
                <input
                  required
                  maxLength={100}
                  placeholder="e.g. Delhi"
                  className="app-input text-xs w-full"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Center Latitude
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  placeholder="e.g. 28.5355"
                  className="app-input text-xs w-full font-mono"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Center Longitude
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  placeholder="e.g. 77.2410"
                  className="app-input text-xs w-full font-mono"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Coverage Radius (km)
                </label>
                <input
                  required
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  placeholder="e.g. 15"
                  className="app-input text-xs w-full font-mono"
                  value={form.radiusKm}
                  onChange={(e) => setForm({ ...form, radiusKm: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setForm(emptyForm)}
                className="app-button app-button-secondary text-xs px-3.5 py-2 font-medium rounded-xl"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={saving}
                className="app-button app-button-primary text-xs px-5 py-2 font-semibold rounded-xl flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <Icon name="add" size={16} />
                {saving ? 'Creating Area...' : 'Add Service Area'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Configured Service Areas Table */}
      <div className="overflow-hidden rounded-2xl border border-outline-variant bg-surface">
        <div className="p-4 sm:p-5 border-b border-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Icon name="travel_explore" size={20} className="text-secondary" />
            <h3 className="text-sm font-bold text-on-surface">Configured Coverage Zones</h3>
          </div>
          <span className="text-xs text-secondary font-medium">
            {areas.length} {areas.length === 1 ? 'Zone' : 'Zones'} Total
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-outline-variant bg-surface-container-lowest text-xs uppercase tracking-wider text-secondary">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Area & City</th>
                <th className="px-5 py-3.5 font-semibold">Center Coordinates</th>
                <th className="px-5 py-3.5 font-semibold">Coverage Radius</th>
                <th className="px-5 py-3.5 font-semibold">Operational Status</th>
                {canManage && <th className="px-5 py-3.5 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 5 : 4} className="px-5 py-12 text-center text-secondary">
                    <div className="inline-flex items-center gap-2 text-sm">
                      <Icon name="refresh" size={18} className="animate-spin text-primary" />
                      Loading service areas...
                    </div>
                  </td>
                </tr>
              ) : areas.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 5 : 4} className="p-0">
                    <EmptyState
                      icon="map"
                      title="No service areas added yet"
                      description="Configure operational coverage areas to begin offering rides and alerting registered 'Notify Me' users."
                    />
                  </td>
                </tr>
              ) : (
                areas.map((area) => (
                  <tr key={area.id} className="hover:bg-surface-container-low/50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                          <Icon name="location_on" size={18} />
                        </div>
                        <div>
                          <p className="font-bold text-on-surface">{area.name}</p>
                          <p className="text-xs text-secondary">
                            {area.city} · <span className="font-mono text-[11px]">ID #{area.id}</span>
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <a
                        href={`https://www.google.com/maps?q=${area.latitude},${area.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-purple-600 dark:text-purple-400 hover:underline"
                        title="View center point on Google Maps"
                      >
                        <span>
                          {Number(area.latitude).toFixed(4)}, {Number(area.longitude).toFixed(4)}
                        </span>
                        <Icon name="open_in_new" size={13} />
                      </a>
                    </td>

                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-surface-container text-on-surface">
                        <Icon name="radar" size={13} className="text-secondary" />
                        {area.radiusKm} km
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          area.isActive
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-slate-500/10 text-secondary border border-slate-500/20'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            area.isActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                          }`}
                        />
                        {area.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    {canManage && (
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            disabled={busyId === area.id}
                            onClick={() => setActive(area)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${
                              area.isActive
                                ? 'app-button app-button-secondary'
                                : 'app-button bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                            }`}
                          >
                            <Icon
                              name={area.isActive ? 'pause_circle' : 'notifications_active'}
                              size={15}
                              className={busyId === area.id ? 'animate-spin' : ''}
                            />
                            {busyId === area.id
                              ? 'Updating...'
                              : area.isActive
                              ? 'Deactivate'
                              : 'Activate & Alert'}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === area.id}
                            onClick={() => deleteArea(area)}
                            title="Delete service area"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Icon name="delete" size={16} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  )
}
