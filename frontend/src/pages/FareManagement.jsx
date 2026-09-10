import { useState, useEffect, useCallback } from 'react'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import Icon from '../components/Icon'

const VEHICLE_TYPES = ['Bike', 'Auto', 'Cab', 'Cab XL', 'Cab XXL']
const CITIES = ['Delhi', 'Gurgaon', 'Noida', 'Faridabad', 'Greater Noida', 'Ghaziabad']

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      {[1, 2, 3, 4, 5].map((i) => (
        <td key={i} className="px-6 py-4">
          <div className={`h-4 bg-gray-200 dark:bg-gray-700 rounded ${i === 1 ? 'w-24' : i === 4 ? 'w-32' : 'w-16'}`} />
        </td>
      ))}
    </tr>
  )
}

function SkeletonCard() {
  return (
    <div className="animate-pulse bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6 space-y-4">
      <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-40" />
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-64" />
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-48" />
    </div>
  )
}

export default function FareManagement() {
  const { admin, hasPermission } = useAuth()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [fareData, setFareData] = useState(null)
  const [originalData, setOriginalData] = useState(null)
  const [toast, setToast] = useState(null)
  const [editModal, setEditModal] = useState(false)
  const [editingVehicle, setEditingVehicle] = useState(null)
  const [editingErrors, setEditingErrors] = useState({})
  const [confirmSave, setConfirmSave] = useState(false)
  const [effectiveMode, setEffectiveMode] = useState('now')
  const [scheduledAt, setScheduledAt] = useState('')
  const [showAudit, setShowAudit] = useState(false)
  const [auditLogs, setAuditLogs] = useState([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditPage, setAuditPage] = useState(1)
  const [auditTotalPages, setAuditTotalPages] = useState(1)
  const [calcVehicle, setCalcVehicle] = useState('Cab')
  const [calcDistance, setCalcDistance] = useState(8)
  const [calcWaiting, setCalcWaiting] = useState(10)
  const [calcNight, setCalcNight] = useState(false)
  const [calcPickupCity, setCalcPickupCity] = useState('Delhi')
  const [calcDropCity, setCalcDropCity] = useState('Gurgaon')

  // Toll Routes state
  const [tollRoutes, setTollRoutes] = useState([])
  const [tollRoutesLoading, setTollRoutesLoading] = useState(false)
  const [routeModal, setRouteModal] = useState(false)
  const [routeDeleteConfirm, setRouteDeleteConfirm] = useState(null)
  const [editingRoute, setEditingRoute] = useState(null)
  const [routeForm, setRouteForm] = useState({ fromCity: '', toCity: '', tollAmount: 100, isTollApplicable: true })
  const [routeSearch, setRouteSearch] = useState('')
  const [routeFilterToll, setRouteFilterToll] = useState('')

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }, [])

  const fetchFare = useCallback(async () => {
    try {
      setLoading(true)
      const { data } = await api.get('/admin/fare')
      setFareData(data.data)
      setOriginalData(JSON.parse(JSON.stringify(data.data)))
    } catch {
      showToast('Failed to load fare configuration', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  const fetchTollRoutes = useCallback(async () => {
    setTollRoutesLoading(true)
    try {
      const params = new URLSearchParams()
      if (routeSearch) params.append('search', routeSearch)
      if (routeFilterToll !== '') params.append('tollEnabled', routeFilterToll)
      const { data } = await api.get(`/admin/fare/toll-routes?${params.toString()}`)
      setTollRoutes(data.data)
    } catch {
      showToast('Failed to load toll routes', 'error')
    } finally {
      setTollRoutesLoading(false)
    }
  }, [routeSearch, routeFilterToll, showToast])

  useEffect(() => { fetchFare() }, [fetchFare])
  useEffect(() => { fetchTollRoutes() }, [fetchTollRoutes])

  const canEdit = hasPermission('fare.update')

  const hasUnsaved = fareData && originalData && JSON.stringify(fareData) !== JSON.stringify(originalData)

  const validateEditFields = (v) => {
    const errors = {}
    if (v.baseFare < 0) errors.baseFare = 'Base fare cannot be negative'
    if (v.baseFare <= 0) errors.baseFare = 'Base fare must be greater than zero'
    if (v.perKm <= 0) errors.perKm = 'Per KM must be greater than zero'
    if (v.specialRuleEnabled) {
      if (!v.specialDistance || v.specialDistance <= 0) errors.specialDistance = 'Must be positive'
      if (v.specialBaseFare < 0) errors.specialBaseFare = 'Cannot be negative'
      if (v.specialBaseFare <= 0) errors.specialBaseFare = 'Must be greater than zero'
      if (!v.specialPerKm || v.specialPerKm <= 0) errors.specialPerKm = 'Must be greater than zero'
    }
    return errors
  }

  const handleEdit = (vf) => {
    const vehicle = {
      vehicleType: vf.vehicleType,
      baseFare: vf.baseFare,
      perKm: vf.perKm,
      specialRuleEnabled: vf.specialRuleEnabled,
      specialDistance: vf.specialDistance ?? '',
      specialBaseFare: vf.specialBaseFare ?? '',
      specialPerKm: vf.specialPerKm ?? '',
    }
    setEditingVehicle(vehicle)
    setEditingErrors(validateEditFields(vehicle))
    setEditModal(true)
  }

  const handleEditFieldChange = (field, value) => {
    const updated = { ...editingVehicle, [field]: value }
    setEditingVehicle(updated)
    setEditingErrors(validateEditFields(updated))
  }

  const handleSaveEdit = () => {
    if (!editingVehicle) return
    const errors = validateEditFields(editingVehicle)
    setEditingErrors(errors)
    if (Object.keys(errors).length > 0) { showToast('Fix validation errors before saving', 'error'); return }

    const v = editingVehicle
    const updatedFares = fareData.vehicleFares.map((vf) =>
      vf.vehicleType === v.vehicleType
        ? {
            ...vf,
            baseFare: Number(v.baseFare),
            perKm: Number(v.perKm),
            specialRuleEnabled: v.specialRuleEnabled,
            specialDistance: v.specialRuleEnabled ? Number(v.specialDistance) : null,
            specialBaseFare: v.specialRuleEnabled ? Number(v.specialBaseFare) : null,
            specialPerKm: v.specialRuleEnabled ? Number(v.specialPerKm) : null,
          }
        : vf
    )
    setFareData({ ...fareData, vehicleFares: updatedFares })
    setEditModal(false)
    showToast(`${v.vehicleType} fare updated locally`)
  }

  const handleGlobalChange = (field, value) => {
    setFareData({
      ...fareData,
      regionSettings: { ...fareData.regionSettings, [field]: value },
    })
  }

  const handleReset = () => {
    if (!originalData) return
    setFareData(JSON.parse(JSON.stringify(originalData)))
    showToast('Changes reset to last saved state')
  }

  const handleSave = async () => {
    const rs = fareData.regionSettings
    if (rs) {
      if (rs.nightPercentage !== undefined && (rs.nightPercentage < 0 || rs.nightPercentage > 11)) {
        showToast('Night percentage must be between 0 and 11', 'error'); return
      }
      if (rs.platformFeeMin !== undefined && rs.platformFeeMax !== undefined && Number(rs.platformFeeMin) > Number(rs.platformFeeMax)) {
        showToast('Platform fee min cannot exceed max', 'error'); return
      }
      if (rs.tollMode === 'fixed' && (rs.fixedTollAmount === '' || rs.fixedTollAmount === undefined || rs.fixedTollAmount === null)) {
        showToast('Fixed toll amount cannot be empty', 'error'); return
      }
      if (rs.tollMode === 'fixed' && Number(rs.fixedTollAmount) < 0) {
        showToast('Fixed toll amount cannot be negative', 'error'); return
      }
    }

    try {
      setSaving(true)
      const payload = {
        vehicleFares: fareData.vehicleFares.map((vf) => ({
          vehicleType: vf.vehicleType,
          baseFare: Number(vf.baseFare),
          perKm: Number(vf.perKm),
          specialRuleEnabled: vf.specialRuleEnabled,
          specialDistance: vf.specialRuleEnabled ? Number(vf.specialDistance) : null,
          specialBaseFare: vf.specialRuleEnabled ? Number(vf.specialBaseFare) : null,
          specialPerKm: vf.specialRuleEnabled ? Number(vf.specialPerKm) : null,
          isActive: vf.isActive,
        })),
        regionSettings: fareData.regionSettings ? {
          waitingCharge: Number(fareData.regionSettings.waitingCharge),
          freeWaitingMinutes: Number(fareData.regionSettings.freeWaitingMinutes),
          nightChargeEnabled: fareData.regionSettings.nightChargeEnabled,
          nightPercentage: Number(fareData.regionSettings.nightPercentage),
          nightStartTime: fareData.regionSettings.nightStartTime,
          nightEndTime: fareData.regionSettings.nightEndTime,
          platformFeeMin: Number(fareData.regionSettings.platformFeeMin),
          platformFeeMax: Number(fareData.regionSettings.platformFeeMax),
          mcdActual: fareData.regionSettings.mcdActual,
          tollMode: fareData.regionSettings.tollMode ?? 'fixed',
          fixedTollAmount: fareData.regionSettings.fixedTollAmount === '' ? '' : Number(fareData.regionSettings.fixedTollAmount),
          parkingActual: fareData.regionSettings.parkingActual,
        } : undefined,
      }
      await api.put('/admin/fare', payload)
      await fetchFare()
      showToast('Fare configuration saved successfully')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save fare configuration', 'error')
    } finally {
      setSaving(false)
      setConfirmSave(false)
    }
  }

  const fetchAuditLogs = useCallback(async (pageNum = 1) => {
    try {
      setAuditLoading(true)
      const { data } = await api.get(`/admin/fare/history?page=${pageNum}&limit=10`)
      setAuditLogs(data.data)
      setAuditPage(data.pagination.page)
      setAuditTotalPages(data.pagination.totalPages)
    } catch {
      showToast('Failed to load audit history', 'error')
    } finally {
      setAuditLoading(false)
    }
  }, [showToast])

  const openAudit = () => {
    setShowAudit(true)
    fetchAuditLogs(1)
  }

  const formatTime = (t) => {
    if (!t) return ''
    if (t.includes(':')) {
      const [h, m] = t.split(':')
      const hour = parseInt(h, 10)
      const ampm = hour >= 12 ? 'PM' : 'AM'
      const hour12 = hour % 12 || 12
      return `${hour12}:${m} ${ampm}`
    }
    return t
  }

  const formatDate = (d) => {
    if (!d) return 'N/A'
    return new Date(d).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // Toll route handlers
  const openAddRoute = () => {
    setEditingRoute(null)
    setRouteForm({ fromCity: '', toCity: '', tollAmount: 100, isTollApplicable: true })
    setRouteModal(true)
  }

  const openEditRoute = (route) => {
    setEditingRoute(route)
    setRouteForm({
      fromCity: route.fromCity,
      toCity: route.toCity,
      tollAmount: route.tollAmount,
      isTollApplicable: route.isTollApplicable,
    })
    setRouteModal(true)
  }

  const handleRouteSave = async () => {
    const { fromCity, toCity, tollAmount, isTollApplicable } = routeForm
    if (!fromCity || !toCity) { showToast('Both cities are required', 'error'); return }
    if (fromCity === toCity && isTollApplicable) { showToast('Cannot set toll for same-city route', 'error'); return }
    if (Number(tollAmount) < 0) { showToast('Toll amount cannot be negative', 'error'); return }

    try {
      if (editingRoute) {
        await api.put(`/admin/fare/toll-routes/${editingRoute.id}`, { ...routeForm, tollAmount: Number(tollAmount) })
        showToast('Toll route updated')
      } else {
        await api.post('/admin/fare/toll-routes', { ...routeForm, tollAmount: Number(tollAmount) })
        showToast('Toll route created')
      }
      setRouteModal(false)
      fetchTollRoutes()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save toll route', 'error')
    }
  }

  const handleRouteToggleActive = async (route) => {
    try {
      await api.put(`/admin/fare/toll-routes/${route.id}`, { isActive: !route.isActive })
      showToast(route.isActive ? 'Route disabled' : 'Route enabled')
      fetchTollRoutes()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to toggle route', 'error')
    }
  }

  const handleRouteDelete = async (id) => {
    try {
      await api.delete(`/admin/fare/toll-routes/${id}`)
      showToast('Toll route deleted')
      setRouteDeleteConfirm(null)
      fetchTollRoutes()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete route', 'error')
    }
  }

  // Fare calculator with route-based toll
  const calcFare = () => {
    const vf = fareData?.vehicleFares?.find((v) => v.vehicleType === calcVehicle)
    if (!vf) return null
    const rs = fareData.regionSettings
    const dist = Number(calcDistance) || 0
    const wait = Number(calcWaiting) || 0
    const isNight = calcNight

    let baseFare, perKm
    if (vf.specialRuleEnabled && dist <= (vf.specialDistance || 0)) {
      baseFare = vf.specialBaseFare
      perKm = vf.specialPerKm
    } else {
      baseFare = vf.baseFare
      perKm = vf.perKm
    }

    const rideFare = baseFare + (perKm * Math.max(0, dist))
    const freeWait = rs?.freeWaitingMinutes || 4
    const waitingCharge = Math.max(0, wait - freeWait) * (rs?.waitingCharge || 1)
    const nightCharge = isNight ? Math.round(rideFare * ((rs?.nightPercentage || 10) / 100)) : 0
    const platFee = Math.round(Math.min(Math.max(rideFare * 0.2, rs?.platformFeeMin || 21), rs?.platformFeeMax || 23))

    // Route-based toll: look up matching route
    let toll = 0
    let tollRouteInfo = null
    if (calcPickupCity && calcDropCity && calcPickupCity !== calcDropCity) {
      const matched = tollRoutes.find(
        (r) => r.isActive && r.isTollApplicable && r.fromCity === calcPickupCity && r.toCity === calcDropCity
      )
      if (matched) {
        toll = Number(matched.tollAmount)
        tollRouteInfo = matched
      }
    }

    const total = rideFare + waitingCharge + nightCharge + platFee + toll

    return { rideFare, waitingCharge, nightCharge, platFee, toll, total, baseFare, perKm, tollRouteInfo }
  }

  const fareCalc = calcFare()

  const inputClass = (error) =>
    `w-full px-4 py-2.5 rounded-xl border font-mono font-bold dark:bg-gray-700 outline-none transition-all ${
      error ? 'border-red-500 focus:ring-2 focus:ring-red-500/20' : 'border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary'
    }`

  if (loading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div className="animate-pulse space-y-2">
          <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-64" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-48" />
        </div>
        <SkeletonCard />
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-gray-100 dark:bg-gray-700 rounded" />
            ))}
          </div>
        </div>
        <SkeletonCard />
        <SkeletonCard />
      </div>
    )
  }

  if (!fareData) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <div className="text-center py-12 text-secondary">Failed to load fare data.</div>
      </div>
    )
  }

  const { vehicleFares, regionSettings, lastUpdated, updatedBy } = fareData
  const specialBike = vehicleFares?.find((vf) => vf.vehicleType === 'Bike')

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      {toast && (
        <div
          className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-50 px-5 py-3 rounded-xl shadow-lg text-body-sm font-bold transition-all ${
            toast.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-background">Fare Management</h2>
          <p className="text-body-md text-secondary mt-1">Manage ride pricing for Delhi NCR.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {canEdit && (
            <>
              {hasUnsaved && (
                <button
                  onClick={handleReset}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl border border-outline-variant font-bold text-body-sm bg-white card-shadow hover:bg-surface-container-low transition-all"
                >
                  <Icon name="undo" size={16} />
                  Reset
                </button>
              )}
              <button
                onClick={() => setConfirmSave(true)}
                disabled={saving || !hasUnsaved}
                className="flex items-center gap-2 px-5 py-2 bg-primary text-on-primary rounded-xl font-bold text-body-md hover:opacity-90 transition-all disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Icon name="save" size={18} />
                    Save Changes
                  </>
                )}
              </button>
            </>
          )}
          <button
            onClick={openAudit}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-outline-variant font-bold text-body-sm bg-white card-shadow hover:bg-surface-container-low transition-all"
          >
            <Icon name="history" size={16} />
            View History
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
        <div className="flex items-center gap-4 flex-wrap">
          <div>
            <p className="text-label-md text-secondary font-medium">Region</p>
            <p className="font-bold text-headline-sm">{fareData.region}</p>
          </div>
          <div className="w-px h-10 bg-outline-variant hidden sm:block" />
          <div>
            <p className="text-label-md text-secondary font-medium">Status</p>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-label-sm font-bold">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              {fareData.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <div className="w-px h-10 bg-outline-variant hidden sm:block" />
          <div>
            <p className="text-label-md text-secondary font-medium">Effective Pricing</p>
            <p className="font-bold">Current</p>
          </div>
          <div className="w-px h-10 bg-outline-variant hidden sm:block" />
          <div>
            <p className="text-label-md text-secondary font-medium">Last Updated</p>
            <p className="font-bold">{formatDate(lastUpdated)}</p>
          </div>
          <div className="w-px h-10 bg-outline-variant hidden sm:block" />
          <div>
            <p className="text-label-md text-secondary font-medium">Updated By</p>
            <p className="font-bold">{updatedBy?.name || 'N/A'}</p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant overflow-hidden">
        <div className="p-6 pb-4">
          <h2 className="font-headline-md font-bold">Vehicle Fare</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead>
              <tr className="bg-surface-container-low dark:bg-gray-700/50">
                <th className="text-left px-6 py-3.5 text-label-sm font-bold text-secondary">Vehicle</th>
                <th className="text-left px-6 py-3.5 text-label-sm font-bold text-secondary">Base Fare (₹)</th>
                <th className="text-left px-6 py-3.5 text-label-sm font-bold text-secondary">Per KM (₹)</th>
                <th className="text-left px-6 py-3.5 text-label-sm font-bold text-secondary">Special Rule</th>
                <th className="text-right px-6 py-3.5 text-label-sm font-bold text-secondary">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {vehicleFares?.map((vf) => (
                <tr key={vf.vehicleType} className="hover:bg-surface-container-low dark:hover:bg-gray-700/30 transition-colors">
                  <td className="px-6 py-4">
                    <span className="font-bold">{vf.vehicleType}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono font-bold text-lg">₹{vf.baseFare}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono font-bold text-lg">₹{vf.perKm}</span>
                  </td>
                  <td className="px-6 py-4">
                    {vf.specialRuleEnabled ? (
                      <div className="text-sm">
                        <span className="inline-block bg-primary-container dark:bg-primary/20 text-on-primary-container dark:text-primary-fixed px-2.5 py-1 rounded-lg font-bold text-label-sm mb-1">
                          First {vf.specialDistance} KM — Base ₹{vf.specialBaseFare} / KM ₹{vf.specialPerKm}
                        </span>
                      </div>
                    ) : (
                      <span className="text-secondary text-sm">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {canEdit && (
                      <button
                        onClick={() => handleEdit(vf)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-primary hover:bg-primary-container dark:hover:bg-primary/20 transition-all font-bold text-label-sm"
                      >
                        <Icon name="edit" size={16} />
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {specialBike?.specialRuleEnabled && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
          <h3 className="font-headline-md font-bold mb-3">Bike Special Pricing Rule</h3>
          <div className="bg-surface-container-low dark:bg-gray-700/50 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <Icon name="info" className="text-primary" size={20} />
              <span className="text-body-md">If distance <span className="font-bold">≤ {specialBike.specialDistance} KM</span></span>
            </div>
            <div className="ml-9 flex gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-lg px-4 py-2 border border-outline-variant">
                <p className="text-label-sm text-secondary">Base Fare</p>
                <p className="font-bold font-mono text-lg">₹{specialBike.specialBaseFare}</p>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg px-4 py-2 border border-outline-variant">
                <p className="text-label-sm text-secondary">Per KM</p>
                <p className="font-bold font-mono text-lg">₹{specialBike.specialPerKm}</p>
              </div>
            </div>
            <div className="border-t border-outline-variant pt-3">
              <div className="flex items-center gap-3">
                <Icon name="arrow_forward" className="text-secondary" size={20} />
                <span className="text-body-md">Else (distance <span className="font-bold">&gt; {specialBike.specialDistance} KM</span>)</span>
              </div>
              <div className="ml-9 mt-2 flex gap-6">
                <div className="bg-white dark:bg-gray-800 rounded-lg px-4 py-2 border border-outline-variant">
                  <p className="text-label-sm text-secondary">Base Fare</p>
                  <p className="font-bold font-mono text-lg">₹{specialBike.baseFare}</p>
                </div>
                <div className="bg-white dark:bg-gray-800 rounded-lg px-4 py-2 border border-outline-variant">
                  <p className="text-label-sm text-secondary">Per KM</p>
                  <p className="font-bold font-mono text-lg">₹{specialBike.perKm}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
        <h3 className="font-headline-md font-bold mb-4">Global Charges</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold">Waiting Charge</p>
                <p className="text-label-sm text-secondary">₹{regionSettings?.waitingCharge ?? 1} per minute</p>
              </div>
              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={regionSettings?.waitingCharge ?? 1}
                  onChange={(e) => handleGlobalChange('waitingCharge', Math.max(0, Number(e.target.value)))}
                  className="w-20 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold text-lg">₹{regionSettings?.waitingCharge ?? 1}</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold">Free Waiting Time</p>
                <p className="text-label-sm text-secondary">{regionSettings?.freeWaitingMinutes ?? 4} minutes</p>
              </div>
              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  value={regionSettings?.freeWaitingMinutes ?? 4}
                  onChange={(e) => handleGlobalChange('freeWaitingMinutes', Math.max(0, Number(e.target.value)))}
                  className="w-20 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold text-lg">{regionSettings?.freeWaitingMinutes ?? 4} min</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold">Night Charge</p>
                <p className="text-label-sm text-secondary">{regionSettings?.nightChargeEnabled ? 'Enabled' : 'Disabled'}</p>
              </div>
              {canEdit ? (
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regionSettings?.nightChargeEnabled ?? true}
                    onChange={(e) => handleGlobalChange('nightChargeEnabled', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary" />
                </label>
              ) : (
                <span className={`px-3 py-1 rounded-full text-label-sm font-bold ${regionSettings?.nightChargeEnabled ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
                  {regionSettings?.nightChargeEnabled ? 'Enabled' : 'Disabled'}
                </span>
              )}
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold">Night Percentage</p>
                <p className="text-label-sm text-secondary">{regionSettings?.nightPercentage ?? 10}% (0-11)</p>
              </div>
              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  max="11"
                  step="1"
                  value={regionSettings?.nightPercentage ?? 10}
                  onChange={(e) => handleGlobalChange('nightPercentage', Math.min(11, Math.max(0, Number(e.target.value))))}
                  className="w-20 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold text-lg">{regionSettings?.nightPercentage ?? 10}%</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold">Night Timing Start</p>
              </div>
              {canEdit ? (
                <input
                  type="time"
                  value={regionSettings?.nightStartTime ?? '23:00'}
                  onChange={(e) => handleGlobalChange('nightStartTime', e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold text-lg">{formatTime(regionSettings?.nightStartTime)}</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold">Night Timing End</p>
              </div>
              {canEdit ? (
                <input
                  type="time"
                  value={regionSettings?.nightEndTime ?? '05:00'}
                  onChange={(e) => handleGlobalChange('nightEndTime', e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface font-mono font-bold dark:bg-gray-700"
                />
              ) : (
                <span className="font-mono font-bold text-lg">{formatTime(regionSettings?.nightEndTime)}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold">Platform Fee</p>
                <p className="text-label-sm text-secondary">Min ₹{regionSettings?.platformFeeMin ?? 21} – Max ₹{regionSettings?.platformFeeMax ?? 23}</p>
              </div>
              <div className="flex items-center gap-2">
                {canEdit ? (
                  <>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={regionSettings?.platformFeeMin ?? 21}
                      onChange={(e) => handleGlobalChange('platformFeeMin', Math.max(0, Number(e.target.value)))}
                      className="w-20 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                      placeholder="Min"
                    />
                    <span className="text-secondary">—</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={regionSettings?.platformFeeMax ?? 23}
                      onChange={(e) => handleGlobalChange('platformFeeMax', Math.max(0, Number(e.target.value)))}
                      className="w-20 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                      placeholder="Max"
                    />
                  </>
                ) : (
                  <span className="font-mono font-bold text-lg">₹{regionSettings?.platformFeeMin ?? 21} – ₹{regionSettings?.platformFeeMax ?? 23}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
        <h3 className="font-headline-md font-bold mb-4">Delhi NCR Toll Charges</h3>
        <div className="space-y-5">
          <div>
            <p className="font-bold mb-3">Toll Mode</p>
            <div className="flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="tollMode"
                  value="fixed"
                  checked={(regionSettings?.tollMode ?? 'fixed') === 'fixed'}
                  onChange={() => handleGlobalChange('tollMode', 'fixed')}
                  className="w-4 h-4 text-primary focus:ring-primary"
                  disabled={!canEdit}
                />
                <span className="font-bold text-sm">Fixed</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="tollMode"
                  value="actual"
                  checked={(regionSettings?.tollMode ?? 'fixed') === 'actual'}
                  onChange={() => handleGlobalChange('tollMode', 'actual')}
                  className="w-4 h-4 text-primary focus:ring-primary"
                  disabled={!canEdit}
                />
                <span className="font-bold text-sm">Actual</span>
              </label>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold">Fixed Toll Amount</p>
              <p className="text-label-sm text-secondary">Applied when route crosses city boundaries (e.g. Gurgaon → Delhi)</p>
            </div>
            {canEdit ? (
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-secondary">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={regionSettings?.fixedTollAmount ?? 100}
                  onChange={(e) => handleGlobalChange('fixedTollAmount', e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                  className="w-24 pl-8 pr-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-right font-mono font-bold dark:bg-gray-700"
                  disabled={regionSettings?.tollMode !== 'fixed'}
                />
              </div>
            ) : (
              <span className="font-mono font-bold text-lg">₹{regionSettings?.fixedTollAmount ?? 100}</span>
            )}
          </div>
          <p className="text-label-sm text-secondary italic">Applied only when the route crosses city boundaries (e.g. Gurgaon ↔ Delhi). Rides within the same city are not charged.</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-headline-md font-bold">Delhi NCR Toll Rules</h3>
          {canEdit && (
            <button
              onClick={openAddRoute}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-on-primary rounded-xl font-bold text-body-sm hover:opacity-90 transition-all"
            >
              <Icon name="add" size={16} />
              Add Route
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <input
            type="text"
            placeholder="Search routes..."
            value={routeSearch}
            onChange={(e) => setRouteSearch(e.target.value)}
            className="px-4 py-2 rounded-lg border border-outline-variant bg-surface font-bold text-sm dark:bg-gray-700 w-full sm:w-56"
          />
          <select
            value={routeFilterToll}
            onChange={(e) => setRouteFilterToll(e.target.value)}
            className="px-4 py-2 rounded-lg border border-outline-variant bg-surface font-bold text-sm dark:bg-gray-700"
          >
            <option value="">All Toll Status</option>
            <option value="true">Toll Applicable</option>
            <option value="false">No Toll</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead>
              <tr className="bg-surface-container-low dark:bg-gray-700/50">
                <th className="text-left px-4 py-3 text-label-sm font-bold text-secondary">From</th>
                <th className="text-left px-4 py-3 text-label-sm font-bold text-secondary">To</th>
                <th className="text-left px-4 py-3 text-label-sm font-bold text-secondary">Toll Amount</th>
                <th className="text-left px-4 py-3 text-label-sm font-bold text-secondary">Status</th>
                <th className="text-right px-4 py-3 text-label-sm font-bold text-secondary">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {tollRoutesLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-4 py-3"><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-16" /></td>
                    <td className="px-4 py-3"><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-16" /></td>
                    <td className="px-4 py-3"><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-12" /></td>
                    <td className="px-4 py-3"><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-20" /></td>
                    <td className="px-4 py-3"><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-24 ml-auto" /></td>
                  </tr>
                ))
              ) : tollRoutes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-secondary text-body-sm">No toll routes configured. Click Add Route to create one.</td>
                </tr>
              ) : (
                tollRoutes.map((route) => (
                  <tr key={route.id} className="hover:bg-surface-container-low dark:hover:bg-gray-700/30 transition-colors">
                    <td className="px-4 py-3 font-bold">{route.fromCity}</td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <Icon name="arrow_forward" size={14} className="text-secondary" />
                        {route.toCity}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {route.isTollApplicable ? (
                        <span className="font-mono font-bold">₹{route.tollAmount}</span>
                      ) : (
                        <span className="text-secondary font-mono">₹0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-sm font-bold ${
                        route.isActive
                          ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-500'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${route.isActive ? 'bg-green-500' : 'bg-gray-400'}`} />
                        {route.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canEdit && (
                          <>
                            <button
                              onClick={() => handleRouteToggleActive(route)}
                              className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-primary-container dark:hover:bg-primary/20 transition-all"
                              title={route.isActive ? 'Disable' : 'Enable'}
                            >
                              <Icon name={route.isActive ? 'toggle_off' : 'toggle_on'} size={18} />
                            </button>
                            <button
                              onClick={() => openEditRoute(route)}
                              className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-primary-container dark:hover:bg-primary/20 transition-all"
                              title="Edit"
                            >
                              <Icon name="edit" size={16} />
                            </button>
                            <button
                              onClick={() => setRouteDeleteConfirm(route.id)}
                              className="p-1.5 rounded-lg text-secondary hover:text-error hover:bg-error-container dark:hover:bg-red-900/30 transition-all"
                              title="Delete"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
        <h3 className="font-headline-md font-bold mb-4">Parking Charges</h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-bold">Parking</p>
            <p className="text-label-sm text-secondary">Parking fee charges — added after ride completion</p>
          </div>
          <label className="flex items-center gap-3 cursor-pointer">
            {canEdit ? (
              <>
                <input
                  type="checkbox"
                  checked={regionSettings?.parkingActual ?? false}
                  onChange={(e) => handleGlobalChange('parkingActual', e.target.checked)}
                  className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="font-bold text-sm">Customer Pays Actual</span>
              </>
            ) : (
              <span className={`px-3 py-1 rounded-full text-label-sm font-bold ${regionSettings?.parkingActual ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
                {regionSettings?.parkingActual ? 'Customer Pays Actual' : 'Not Applied'}
              </span>
            )}
          </label>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-outline-variant p-6">
        <h3 className="font-headline-md font-bold mb-4">
          <Icon name="calculate" className="inline mr-2 align-text-bottom" size={20} />
          Fare Calculator
        </h3>
        <p className="text-body-sm text-secondary mb-4">Preview ride fares with current pricing configuration.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-label-sm font-bold text-secondary mb-1.5">Pickup City</label>
              <select
                value={calcPickupCity}
                onChange={(e) => setCalcPickupCity(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-bold dark:bg-gray-700"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-label-sm font-bold text-secondary mb-1.5">Drop City</label>
              <select
                value={calcDropCity}
                onChange={(e) => setCalcDropCity(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-bold dark:bg-gray-700"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-label-sm font-bold text-secondary mb-1.5">Vehicle</label>
              <select
                value={calcVehicle}
                onChange={(e) => setCalcVehicle(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-bold dark:bg-gray-700"
              >
                {VEHICLE_TYPES.map((vt) => (
                  <option key={vt} value={vt}>{vt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-label-sm font-bold text-secondary mb-1.5">Distance (KM)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={calcDistance}
                onChange={(e) => setCalcDistance(Math.max(0, Number(e.target.value)))}
                className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-mono font-bold dark:bg-gray-700"
              />
            </div>
            <div>
              <label className="block text-label-sm font-bold text-secondary mb-1.5">Waiting Time (mins)</label>
              <input
                type="number"
                min="0"
                value={calcWaiting}
                onChange={(e) => setCalcWaiting(Math.max(0, Number(e.target.value)))}
                className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-mono font-bold dark:bg-gray-700"
              />
            </div>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={calcNight}
                onChange={(e) => setCalcNight(e.target.checked)}
                className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <span className="font-bold">Night Ride (11 PM – 5 AM)</span>
            </label>
          </div>
          <div className="bg-surface-container-low dark:bg-gray-700/50 rounded-xl p-5 space-y-3">
            <p className="text-label-sm font-bold text-secondary uppercase tracking-wider">Fare Breakdown</p>
            {fareCalc ? (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-body-sm">Base Fare</span>
                  <span className="font-mono font-bold">₹{fareCalc.baseFare}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-body-sm">Distance ({calcDistance} KM × ₹{fareCalc.perKm})</span>
                  <span className="font-mono font-bold">₹{fareCalc.rideFare - fareCalc.baseFare}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-body-sm">Waiting ({Math.max(0, calcWaiting - (regionSettings?.freeWaitingMinutes || 4))} min × ₹{regionSettings?.waitingCharge || 1})</span>
                  <span className="font-mono font-bold">₹{fareCalc.waitingCharge}</span>
                </div>
                {fareCalc.nightCharge > 0 && (
                  <div className="flex justify-between items-center">
                    <span className="text-body-sm">Night Surcharge ({regionSettings?.nightPercentage || 10}%)</span>
                    <span className="font-mono font-bold">₹{fareCalc.nightCharge}</span>
                  </div>
                )}
                <div className="flex justify-between items-center">
                  <span className="text-body-sm">Platform Fee</span>
                  <span className="font-mono font-bold">₹{fareCalc.platFee}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-body-sm">Delhi NCR Toll</span>
                  <span className="font-mono font-bold">{
                    fareCalc.tollRouteInfo
                      ? `₹${fareCalc.toll}`
                      : (calcPickupCity === calcDropCity ? '₹0 (Same city)' : '₹0 (No toll route)')
                  }</span>
                </div>
                <hr className="border-outline-variant" />
                <div className="flex justify-between items-center text-lg">
                  <span className="font-bold">Total Fare</span>
                  <span className="font-mono font-bold text-primary">₹{fareCalc.total}</span>
                </div>
              </>
            ) : (
              <p className="text-body-sm text-secondary">Select a vehicle to see fare breakdown.</p>
            )}
          </div>
        </div>
      </div>

      {editModal && editingVehicle && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setEditModal(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <h3 className="font-headline-md font-bold">Edit {editingVehicle.vehicleType} Fare</h3>
                <button onClick={() => setEditModal(false)} className="p-2 hover:bg-surface-container rounded-full transition-colors">
                  <Icon name="close" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div>
                  <label className="block text-label-sm font-bold text-secondary mb-1.5">Vehicle Name</label>
                  <input
                    type="text"
                    value={editingVehicle.vehicleType}
                    disabled
                    className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-container-low text-secondary font-bold dark:bg-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-label-sm font-bold text-secondary mb-1.5">Base Fare (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editingVehicle.baseFare}
                    onChange={(e) => handleEditFieldChange('baseFare', Number(e.target.value))}
                    className={inputClass(editingErrors.baseFare)}
                  />
                  {editingErrors.baseFare && (
                    <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                      <Icon name="error" size={12} />
                      {editingErrors.baseFare}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-label-sm font-bold text-secondary mb-1.5">Per KM (₹)</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.5"
                    value={editingVehicle.perKm}
                    onChange={(e) => handleEditFieldChange('perKm', Number(e.target.value))}
                    className={inputClass(editingErrors.perKm)}
                  />
                  {editingErrors.perKm && (
                    <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                      <Icon name="error" size={12} />
                      {editingErrors.perKm}
                    </p>
                  )}
                </div>
                <div className="border-t border-outline-variant pt-4">
                  <label className="flex items-center gap-3 cursor-pointer mb-4">
                    <input
                      type="checkbox"
                      checked={editingVehicle.specialRuleEnabled}
                      onChange={(e) => setEditingVehicle({ ...editingVehicle, specialRuleEnabled: e.target.checked })}
                      className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="font-bold">Enable Special Rule</span>
                  </label>
                  {editingVehicle.specialRuleEnabled && (
                    <div className="space-y-4 pl-7 border-l-2 border-primary-container ml-2.5">
                      <div>
                        <label className="block text-label-sm font-bold text-secondary mb-1.5">Distance (KM)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={editingVehicle.specialDistance}
                          onChange={(e) => handleEditFieldChange('specialDistance', Number(e.target.value))}
                          className={inputClass(editingErrors.specialDistance)}
                        />
                        {editingErrors.specialDistance && (
                          <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                            <Icon name="error" size={12} />
                            {editingErrors.specialDistance}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-label-sm font-bold text-secondary mb-1.5">Special Base Fare (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={editingVehicle.specialBaseFare}
                          onChange={(e) => handleEditFieldChange('specialBaseFare', Number(e.target.value))}
                          className={inputClass(editingErrors.specialBaseFare)}
                        />
                        {editingErrors.specialBaseFare && (
                          <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                            <Icon name="error" size={12} />
                            {editingErrors.specialBaseFare}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-label-sm font-bold text-secondary mb-1.5">Special Per KM (₹)</label>
                        <input
                          type="number"
                          min="0.1"
                          step="0.5"
                          value={editingVehicle.specialPerKm}
                          onChange={(e) => handleEditFieldChange('specialPerKm', Number(e.target.value))}
                          className={inputClass(editingErrors.specialPerKm)}
                        />
                        {editingErrors.specialPerKm && (
                          <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
                            <Icon name="error" size={12} />
                            {editingErrors.specialPerKm}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-6 border-t border-outline-variant flex gap-3 flex-shrink-0">
                <button
                  onClick={() => setEditModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-outline-variant font-bold hover:bg-surface-container-low transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary font-bold hover:opacity-90 transition-all"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {confirmSave && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setConfirmSave(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md border border-outline-variant max-h-[90dvh] overflow-y-auto p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-warning-container flex items-center justify-center">
                  <Icon name="warning" className="text-warning" size={24} />
                </div>
                <div>
                  <h3 className="font-headline-md font-bold">Update Fare Configuration?</h3>
                  <p className="text-secondary text-body-sm">These changes will immediately affect all new rides in Delhi NCR.</p>
                </div>
              </div>
              <div className="space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="effectiveMode"
                    value="now"
                    checked={effectiveMode === 'now'}
                    onChange={() => setEffectiveMode('now')}
                    className="w-4 h-4 text-primary focus:ring-primary"
                  />
                  <span className="font-bold text-sm">Effective Immediately</span>
                </label>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="effectiveMode"
                    value="schedule"
                    checked={effectiveMode === 'schedule'}
                    onChange={() => setEffectiveMode('schedule')}
                    className="w-4 h-4 text-primary focus:ring-primary"
                  />
                  <span className="font-bold text-sm">Schedule</span>
                </label>
                {effectiveMode === 'schedule' && (
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-outline-variant bg-surface font-bold dark:bg-gray-700"
                  />
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmSave(false)}
                  className="flex-1 py-2.5 rounded-xl border border-outline-variant font-bold hover:bg-surface-container-low transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || (effectiveMode === 'schedule' && !scheduledAt)}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary font-bold hover:opacity-90 transition-all disabled:opacity-50"
                >
                  {saving ? 'Saving...' : effectiveMode === 'schedule' ? 'Schedule Update' : 'Update Pricing'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {showAudit && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setShowAudit(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl border border-outline-variant max-h-[90dvh] overflow-y-auto flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-outline-variant flex items-center justify-between flex-shrink-0">
                <h3 className="font-headline-md font-bold">Fare Change History</h3>
                <button onClick={() => setShowAudit(false)} className="p-2 hover:bg-surface-container rounded-full transition-colors">
                  <Icon name="close" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {auditLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="animate-pulse h-20 bg-gray-100 dark:bg-gray-700 rounded-xl" />
                    ))}
                  </div>
                ) : auditLogs.length === 0 ? (
                  <div className="text-center py-8 text-secondary">No change history available.</div>
                ) : (
                  auditLogs.map((log) => {
                    const oldV = log.oldValues ? (typeof log.oldValues === 'string' ? JSON.parse(log.oldValues) : log.oldValues) : null
                    const newV = log.newValues ? (typeof log.newValues === 'string' ? JSON.parse(log.newValues) : log.newValues) : null
                    const changes = []
                    if (oldV?.vehicleFares && newV?.vehicleFares) {
                      oldV.vehicleFares.forEach((ovf) => {
                        const nvf = newV.vehicleFares.find((n) => n.vehicleType === ovf.vehicleType)
                        if (nvf && (ovf.baseFare !== nvf.baseFare || ovf.perKm !== nvf.perKm)) {
                          changes.push({ vehicleType: ovf.vehicleType, from: `₹${ovf.baseFare}/${ovf.perKm}`, to: `₹${nvf.baseFare}/${nvf.perKm}` })
                        }
                      })
                    }
                    return (
                      <div key={log.id} className="bg-surface-container-low dark:bg-gray-700/30 rounded-xl p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-label-sm font-bold text-secondary uppercase tracking-wider">Version</span>
                          <span className="text-xs text-secondary">{formatDate(log.createdAt)}</span>
                        </div>
                        {changes.length > 0 ? (
                          <div className="space-y-1">
                            {changes.map((c, i) => (
                              <div key={i} className="flex items-center gap-2 text-body-sm">
                                <span className="font-bold w-20">{c.vehicleType}</span>
                                <span className="text-red-500 line-through">{c.from}</span>
                                <Icon name="arrow_forward" size={14} className="text-secondary" />
                                <span className="text-green-500 font-bold">{c.to}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-body-sm text-secondary">Fare configuration updated</p>
                        )}
                        <div className="flex items-center gap-2 text-xs text-secondary pt-1 border-t border-outline-variant">
                          <Icon name="person" size={12} />
                          <span>By {log.admin?.name || 'Unknown'}</span>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
              {auditTotalPages > 1 && (
                <div className="p-4 border-t border-outline-variant flex items-center justify-between flex-shrink-0">
                  <button
                    onClick={() => fetchAuditLogs(Math.max(1, auditPage - 1))}
                    disabled={auditPage <= 1}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-secondary">Page {auditPage} of {auditTotalPages}</span>
                  <button
                    onClick={() => fetchAuditLogs(Math.min(auditTotalPages, auditPage + 1))}
                    disabled={auditPage >= auditTotalPages}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant font-bold text-sm hover:bg-surface-container-low disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {routeModal && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setRouteModal(false)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md border border-outline-variant max-h-[90dvh] overflow-y-auto p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="font-headline-md font-bold">{editingRoute ? 'Edit Toll Route' : 'Add Toll Route'}</h3>
                <button onClick={() => setRouteModal(false)} className="p-2 hover:bg-surface-container rounded-full transition-colors">
                  <Icon name="close" />
                </button>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-label-sm font-bold text-secondary mb-1">From City</label>
                    <select
                      value={routeForm.fromCity}
                      onChange={(e) => setRouteForm({ ...routeForm, fromCity: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-bold dark:bg-gray-700"
                      disabled={!!editingRoute}
                    >
                      <option value="">Select...</option>
                      {CITIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-label-sm font-bold text-secondary mb-1">To City</label>
                    <select
                      value={routeForm.toCity}
                      onChange={(e) => setRouteForm({ ...routeForm, toCity: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-bold dark:bg-gray-700"
                      disabled={!!editingRoute}
                    >
                      <option value="">Select...</option>
                      {CITIES.map((c) => (
                        <option key={c} value={c} disabled={c === routeForm.fromCity}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-label-sm font-bold text-secondary mb-1">Toll Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={routeForm.tollAmount}
                    onChange={(e) => setRouteForm({ ...routeForm, tollAmount: Number(e.target.value) })}
                    className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface font-mono font-bold dark:bg-gray-700"
                    disabled={!routeForm.isTollApplicable}
                  />
                </div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={routeForm.isTollApplicable}
                    onChange={(e) => setRouteForm({ ...routeForm, isTollApplicable: e.target.checked })}
                    className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <span className="font-bold text-sm">Toll Applicable</span>
                </label>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setRouteModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-outline-variant font-bold hover:bg-surface-container-low transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRouteSave}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary font-bold hover:opacity-90 transition-all"
                >
                  {editingRoute ? 'Update' : 'Add Route'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {routeDeleteConfirm && (
        <>
          <div className="fixed inset-0 bg-on-background/30 backdrop-blur-sm z-[80]" onClick={() => setRouteDeleteConfirm(null)} />
          <div className="fixed inset-0 flex items-end sm:items-center justify-center z-[90] p-0 sm:p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm border border-outline-variant max-h-[90dvh] overflow-y-auto p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-error-container flex items-center justify-center">
                  <Icon name="delete" className="text-error" size={24} />
                </div>
                <div>
                  <h3 className="font-headline-md font-bold">Delete Toll Route?</h3>
                  <p className="text-secondary text-body-sm">This action cannot be undone.</p>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setRouteDeleteConfirm(null)}
                  className="flex-1 py-2.5 rounded-xl border border-outline-variant font-bold hover:bg-surface-container-low transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleRouteDelete(routeDeleteConfirm)}
                  className="flex-1 py-2.5 rounded-xl bg-error text-on-error font-bold hover:opacity-90 transition-all"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
