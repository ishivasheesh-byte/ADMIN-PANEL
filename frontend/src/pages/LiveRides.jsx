import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Icon from '../components/Icon'
import MapView from '../components/MapView'
import PlacesAutocomplete from '../components/PlacesAutocomplete'
import { useSocket } from '../contexts/SocketContext'
import { useTracking } from '../hooks/useTracking'
import api from '../lib/api'

const STATUS_COLORS = {
  in_progress: 'bg-green-100 text-green-700 border-green-200',
  driver_assigned: 'bg-amber-100 text-amber-700 border-amber-200',
  driver_arriving: 'bg-orange-100 text-orange-700 border-orange-200',
  arrived_pickup: 'bg-cyan-100 text-cyan-700 border-cyan-200',
  waiting_for_otp: 'bg-blue-100 text-blue-700 border-blue-200',
  searching: 'bg-purple-100 text-purple-700 border-purple-200',
  requested: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  completed: 'bg-gray-100 text-gray-600 border-gray-200',
  cancelled: 'bg-red-100 text-red-700 border-red-200',
}

const CARD_BORDER = {
  in_progress: 'border-l-green-500',
  driver_assigned: 'border-l-amber-500',
  driver_arriving: 'border-l-orange-500',
  arrived_pickup: 'border-l-cyan-500',
  waiting_for_otp: 'border-l-blue-500',
  searching: 'border-l-purple-500',
  requested: 'border-l-indigo-500',
  completed: 'border-l-gray-400',
  cancelled: 'border-l-red-400',
}

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'longest', label: 'Longest Ride' },
  { value: 'highest_fare', label: 'Highest Fare' },
  { value: 'sos_first', label: 'SOS First' },
  { value: 'speed', label: 'Highest Speed' },
]

const HEADING_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

function getHeadingLabel(h) { return HEADING_LABELS[Math.round((h || 0) / 45) % 8] }
function getNetworkIcon(n) { if (!n) return 'signal_wifi_off'; const l = n.toLowerCase(); if (l.includes('5g') || l.includes('4g') || l.includes('lte')) return 'signal_wifi_4_bar'; if (l.includes('3g')) return 'signal_wifi_3_bar'; return 'signal_wifi_2_bar' }
function getNetworkColor(n) { if (!n) return 'text-red-400'; const l = n.toLowerCase(); if (l.includes('5g') || l.includes('4g') || l.includes('lte')) return 'text-green-400'; if (l.includes('3g')) return 'text-yellow-400'; return 'text-orange-400' }

function timeAgo(ts) {
  if (!ts) return '—'
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}

function formatDuration(seconds) {
  if (!seconds) return '—'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return m > 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : m > 0 ? `${m}m ${s}s` : `${s}s`
}

function genderBadge(gender, small = false) {
  if (!gender) return null
  const g = gender.toLowerCase()
  const sz = small ? 'text-[8px] px-1 py-0' : 'text-[9px] px-1.5 py-0.5'
  return g === 'female'
    ? <span className={`${sz} font-bold rounded bg-pink-100 text-pink-600`}>♀ F</span>
    : g === 'male'
    ? <span className={`${sz} font-bold rounded bg-blue-100 text-blue-600`}>♂ M</span>
    : <span className={`${sz} font-bold rounded bg-gray-100 text-gray-600`}>{g}</span>
}

function checkGenderViolation(driver, customer) {
  if (!driver || !customer) return false
  const dg = (driver.gender || '').toLowerCase()
  const cg = (customer.gender || '').toLowerCase()
  return dg === 'female' && cg !== 'female'
}

function getStopDuration(ride) {
  if (!ride.location?.timestamp || (ride.status !== 'in_progress')) return null
  const elapsed = (Date.now() - new Date(ride.location.timestamp).getTime()) / 1000
  if (ride.location.speed > 2) return null
  return elapsed
}

export default function LiveRides() {
  const { driverLocations, connected, telemetryUpdates, subscribeToRide, sendEmergency, socket } = useSocket()
  const {
    liveRides, loading, fetchLiveRides, fetchRideById, fetchRideTimeline,
    fetchDriverTelemetry, fetchLiveData, getRoute, respondToSos,
  } = useTracking()

  const [selectedRide, setSelectedRide] = useState(null)
  const [selectedRideDetail, setSelectedRideDetail] = useState(null)
  const [selectedTimeline, setSelectedTimeline] = useState(null)
  const [selectedDriverId, setSelectedDriverId] = useState(null)
  const [routeData, setRouteData] = useState(null)
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)

  const [filterCity, setFilterCity] = useState('')
  const [filterPayment, setFilterPayment] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterVehicle, setFilterVehicle] = useState('')
  const [filterDriverGender, setFilterDriverGender] = useState('')
  const [filterCustomerGender, setFilterCustomerGender] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [sortBy, setSortBy] = useState('sos_first')

  const [mapType, setMapType] = useState('roadmap')
  const [showTraffic, setShowTraffic] = useState(false)

  const [triggeringSos, setTriggeringSos] = useState(false)
  const [toast, setToast] = useState(null)
  const [showDrawer, setShowDrawer] = useState(false)
  const [sosPanelRide, setSosPanelRide] = useState(null)
  const [liveData, setLiveData] = useState(null)
  const [routeProgress, setRouteProgress] = useState({ completed: null, remaining: null })
  const [expandedCard, setExpandedCard] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)
  const [dismissedSos, setDismissedSos] = useState(new Set())
  const [offlineDrivers, setOfflineDrivers] = useState([])
  const sosAlarmRef = useRef(null)
  const sosAlarmIntervalRef = useRef(null)
  const contextMenuRef = useRef(null)

  const sosActiveRides = useMemo(() => liveRides.filter(r => r.hasActiveSos && !dismissedSos.has(r.id)), [liveRides, dismissedSos])

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    const fetch = async () => {
      const data = await fetchLiveData()
      if (data) setLiveData(data)
      try { const { data: od } = await api.get('/rides/offline-drivers'); if (od?.success) setOfflineDrivers(od.data) } catch {}
    }
    fetch()
    const iv = setInterval(fetch, 15000)
    return () => clearInterval(iv)
  }, [fetchLiveData])

  useEffect(() => {
    if (sosActiveRides.length > 0) {
      playSosAlarm()
      sosAlarmIntervalRef.current = setInterval(() => playSosAlarm(), 1200)
    }
    return () => { stopSosAlarm(); clearInterval(sosAlarmIntervalRef.current); sosAlarmIntervalRef.current = null }
  }, [sosActiveRides.length])

  const prevSosRideIds = useRef(new Set())
  const driversWithLocationRef = useRef([])
  useEffect(() => {
    driversWithLocationRef.current = driversWithLocation
  })

  useEffect(() => {
    const newSosRide = sosActiveRides.find(r => !prevSosRideIds.current.has(r.id))
    if (newSosRide && newSosRide.location) {
      const driver = driversWithLocationRef.current.find(d => d.rideId === newSosRide.id)
      if (driver) {
        setSelectedDriverId(driver.id)
        setSelectedRide(driver)
      }
    }
    prevSosRideIds.current = new Set(sosActiveRides.map(r => r.id))
  }, [sosActiveRides])

  function playSosAlarm() {
    try {
      if (sosAlarmRef.current) return
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.setValueAtTime(800, ctx.currentTime)
      osc.frequency.setValueAtTime(600, ctx.currentTime + 0.3)
      gain.gain.setValueAtTime(0.3, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.6)
      sosAlarmRef.current = { ctx, osc }
      setTimeout(() => { sosAlarmRef.current = null }, 700)
    } catch {}
  }

  function stopSosAlarm() {
    try { if (sosAlarmRef.current) { sosAlarmRef.current.osc.stop(); sosAlarmRef.current.ctx.close(); sosAlarmRef.current = null } } catch {}
    clearInterval(sosAlarmIntervalRef.current)
    sosAlarmIntervalRef.current = null
  }

  useEffect(() => {
    const interval = setInterval(() => {
      fetchLiveRides({ city: filterCity, paymentMethod: filterPayment, status: filterStatus, vehicleType: filterVehicle, search: searchQuery || undefined })
    }, 8000)
    return () => clearInterval(interval)
  }, [fetchLiveRides, filterCity, filterPayment, filterStatus, filterVehicle, searchQuery])

  useEffect(() => {
    if (!socket) return
    const refetch = () => fetchLiveRides({ city: filterCity, paymentMethod: filterPayment, status: filterStatus, vehicleType: filterVehicle, search: searchQuery || undefined })
    socket.on('ride:update', refetch)
    socket.on('db:change', refetch)
    return () => {
      socket.off('ride:update', refetch)
      socket.off('db:change', refetch)
    }
  }, [socket, fetchLiveRides, filterCity, filterPayment, filterStatus, filterVehicle, searchQuery])

  useEffect(() => {
    const handler = (e) => { if (contextMenuRef.current && !contextMenuRef.current.contains(e.target)) setContextMenu(null) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const driversWithLocation = useMemo(() => liveRides
    .filter((r) => r.driver)
    .map((ride) => {
      const loc = driverLocations.get(ride.driverId)
      const tele = telemetryUpdates.get(ride.driverId)
      const durationSec = ride.startedAt ? (Date.now() - new Date(ride.startedAt).getTime()) / 1000 : ride.duration
      return {
        id: ride.driverId,
        rideId: ride.id,
        rideNumber: ride.rideNumber,
        name: ride.driver.name,
        phone: ride.driver.phone,
        avgRating: ride.driver.avgRating,
        gender: ride.driver.gender,
        city: ride.driver.city,
        totalRides: ride.driver.totalRides,
        vehicle: ride.driver.vehicle,
        customer: ride.customer,
        location: loc || (ride.locations?.[0] ? { lat: ride.locations[0].lat, lng: ride.locations[0].lng, speed: ride.locations[0].speed, heading: ride.locations[0].heading, timestamp: ride.locations[0].recordedAt } : null),
        origin: { lat: ride.originLat, lng: ride.originLng, address: ride.originAddress },
        destination: { lat: ride.destLat, lng: ride.destLng, address: ride.destAddress },
        status: ride.status,
        fareEstimate: ride.fareEstimate,
        fareFinal: ride.fareFinal,
        duration: durationSec,
        distance: ride.distance,
        distanceCovered: ride.distanceCovered,
        distanceRemaining: ride.distanceRemaining,
        paymentMethod: ride.paymentMethod,
        hasActiveSos: ride.hasActiveSos,
        sosEvents: ride.sosEvents,
        rideType: ride.rideType,
        etaMinutes: ride.etaMinutes,
        cancelReason: ride.cancelReason,
        cancelledBy: ride.cancelledBy,
        lastLocationAt: ride.lastLocationAt,
        requestedAt: ride.requestedAt,
        startedAt: ride.startedAt,
        telemetry: tele || { battery: null, network: null, accuracy: null, heading: loc?.heading },
      }
    }), [liveRides, driverLocations, telemetryUpdates])

  const filteredDrivers = useMemo(() => {
    let result = driversWithLocation

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(d =>
        d.rideNumber?.toLowerCase().includes(q) || d.name?.toLowerCase().includes(q) ||
        d.customer?.name?.toLowerCase().includes(q) || d.customer?.phone?.includes(q) ||
        d.vehicle?.plateNumber?.toLowerCase().includes(q) || d.id?.toLowerCase().includes(q) ||
        d.customer?.id?.toLowerCase().includes(q)
      )
    }

    if (filterDriverGender) result = result.filter(d => (d.gender || '').toLowerCase() === filterDriverGender)
    if (filterCustomerGender) result = result.filter(d => (d.customer?.gender || '').toLowerCase() === filterCustomerGender)
    if (filterStatus) result = result.filter(d => d.status === filterStatus)
    if (filterPayment) result = result.filter(d => d.paymentMethod === filterPayment)
    if (filterVehicle) result = result.filter(d => d.vehicle?.vehicleType === filterVehicle)

    result.sort((a, b) => {
      switch (sortBy) {
        case 'oldest': return (a.requestedAt || '').localeCompare(b.requestedAt || '')
        case 'longest': return (b.duration || 0) - (a.duration || 0)
        case 'highest_fare': return (b.fareFinal || b.fareEstimate || 0) - (a.fareFinal || a.fareEstimate || 0)
        case 'sos_first': return (b.hasActiveSos ? 1 : 0) - (a.hasActiveSos ? 1 : 0) || (b.requestedAt || '').localeCompare(a.requestedAt || '')
        case 'speed': return ((b.location?.speed || 0)) - (a.location?.speed || 0)
        default: return (b.requestedAt || '').localeCompare(a.requestedAt || '')
      }
    })

    return result
  }, [driversWithLocation, searchQuery, filterDriverGender, filterCustomerGender, filterStatus, filterPayment, filterVehicle, sortBy])

  const handleSelectRide = useCallback(async (ride) => {
    setSelectedRide(ride)
    setSelectedDriverId(ride.id)
    subscribeToRide(ride.rideId)
    setShowDrawer(true)
    setContextMenu(null)

    if (ride.origin?.lat && ride.destination?.lat) {
      setOrigin(ride.origin)
      setDestination(ride.destination)
      const r = await getRoute(ride.origin.lat, ride.origin.lng, ride.destination.lat, ride.destination.lng)
      setRouteData(r?.routes || null)
    }

    const [detail, timeline] = await Promise.all([
      fetchRideById(ride.rideId),
      fetchRideTimeline(ride.rideId),
    ])
    setSelectedRideDetail(detail)
    setSelectedTimeline(timeline?.timeline || [])

    if (!telemetryUpdates.get(ride.id)) {
      try {
        const tele = await fetchDriverTelemetry(ride.id)
        if (tele) {
          setSelectedRide(prev => prev ? { ...prev, telemetry: tele } : prev)
        }
      } catch {}
    }
  }, [subscribeToRide, getRoute, fetchRideById, fetchRideTimeline, fetchDriverTelemetry, telemetryUpdates])

  const handleTriggerSos = useCallback(async (ride) => {
    setTriggeringSos(true)
    try {
      await api.post(`/rides/${ride.rideId}/sos`, {
        reason: 'Emergency triggered from admin panel',
        lat: ride.location?.lat || ride.origin?.lat,
        lng: ride.location?.lng || ride.origin?.lng,
        address: ride.origin?.address,
      })
      showToast('SOS emergency triggered', 'success')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed', 'error')
    } finally { setTriggeringSos(false) }
  }, [])

  const handleSosRespond = useCallback(async (sosId, action) => {
    const result = await respondToSos(sosId, action, { notes: `Action: ${action}` })
    if (result?.success) showToast(`SOS '${action}' recorded`, 'success')
    else showToast(result?.message || 'Failed', 'error')
  }, [respondToSos])

  const handleResolveSos = useCallback(async (sosId, notes) => {
    try {
      const { data } = await api.post(`/sos/${sosId}/resolve`, { resolution: 'Resolved by admin', notes: notes || 'Admin resolved SOS from Live Rides' })
      if (data?.success) { showToast('SOS resolved', 'success'); fetchLiveRides() }
      else showToast(data?.message || 'Failed', 'error')
    } catch (err) { showToast(err.response?.data?.message || 'Failed to resolve SOS', 'error') }
  }, [fetchLiveRides])

  const handleNotifySafetyTeam = useCallback(async (ride) => {
    try {
      await api.post(`/rides/${ride.rideId}/sos`, { reason: 'Safety team notified by admin', lat: ride.location?.lat, lng: ride.location?.lng, address: ride.origin?.address })
      showToast('Safety team notified', 'success')
    } catch (err) { showToast(err.response?.data?.message || 'Failed', 'error') }
  }, [])

  const handleNotifyPolice = useCallback(async (ride) => {
    try {
      await api.post(`/rides/${ride.rideId}/sos`, { reason: 'Police notified by admin', lat: ride.location?.lat, lng: ride.location?.lng, address: ride.origin?.address })
      showToast('Police notified', 'success')
    } catch (err) { showToast(err.response?.data?.message || 'Failed', 'error') }
  }, [])

  const handleCancelRide = useCallback(async (rideId, reason) => {
    try {
      await api.post(`/rides/${rideId}/cancel`, { reason: reason || 'Admin cancelled', cancelledBy: 'admin' })
      showToast('Ride cancelled', 'success')
      fetchLiveRides()
    } catch (err) { showToast(err.response?.data?.message || 'Failed', 'error') }
  }, [fetchLiveRides])

  const handlePauseDriver = useCallback(async (driverId) => {
    try {
      await api.post(`/drivers/${driverId}/pause`)
      showToast('Driver paused', 'success')
    } catch (err) { showToast(err.response?.data?.message || 'Failed', 'error') }
  }, [])

  const handleDeactivateDriver = useCallback(async (driverId) => {
    try {
      await api.post(`/drivers/${driverId}/deactivate`)
      showToast('Driver deactivated', 'success')
    } catch (err) { showToast(err.response?.data?.message || 'Failed', 'error') }
  }, [])

  useEffect(() => {
    if (selectedDriverId && selectedRide) {
      const loc = driverLocations.get(selectedDriverId)
      const tele = telemetryUpdates.get(selectedDriverId)
      if (loc || tele) {
        setSelectedRide(prev => prev ? { ...prev, location: loc || prev.location, telemetry: tele || prev.telemetry } : prev)
      }
    }
  }, [selectedDriverId, driverLocations, telemetryUpdates])

  useEffect(() => {
    if (selectedRide && origin && destination && routeData?.[0]) {
      const loc = driverLocations.get(selectedRide.id)
      if (loc) {
        const distFromOrigin = haversineKm(origin.lat, origin.lng, loc.lat, loc.lng)
        const totalDist = routeData[0].distance?.value ? routeData[0].distance.value / 1000 : null
        if (totalDist) {
          const pct = Math.min(distFromOrigin / totalDist, 1)
          setRouteProgress({ completed: pct, remaining: 1 - pct })
        }
      }
    }
  }, [selectedRide, driverLocations, origin, destination, routeData])

  const mapCenter = origin || { lat: 28.6139, lng: 77.2090 }

  const genderStats = useMemo(() => {
    const driversOnline = { female: 0, male: 0 }
    const driversBusy = { female: 0, male: 0 }
    const customersRiding = { female: 0, male: 0 }
    driversWithLocation.forEach(d => {
      const dg = (d.gender || '').toLowerCase()
      if (dg === 'female') driversOnline.female++
      else if (dg === 'male') driversOnline.male++
      if (['in_progress', 'driver_assigned'].includes(d.status)) {
        if (dg === 'female') driversBusy.female++
        else if (dg === 'male') driversBusy.male++
      }
      const cg = (d.customer?.gender || '').toLowerCase()
      if (d.status === 'in_progress') {
        if (cg === 'female') customersRiding.female++
        else if (cg === 'male') customersRiding.male++
      }
    })
    return { driversOnline, driversBusy, customersRiding }
  }, [driversWithLocation])

  return (
    <main className="h-full flex flex-col relative overflow-hidden">
      {toast && (
        <div className={`fixed top-6 right-6 left-6 sm:left-auto max-w-[calc(100vw-3rem)] z-[60] px-5 py-3 rounded-xl shadow-lg text-sm font-bold transition-all ${
          toast.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'
        }`}>{toast.msg}</div>
      )}

      {/* ── SOS Banner ─────────────────────────────────────── */}
      {sosActiveRides.length > 0 && (
        <div className="absolute top-0 left-0 right-0 z-50 bg-red-600 text-white px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 animate-pulse">
          <div className="flex items-center gap-3 min-w-0">
            <Icon name="warning" className="text-[20px] shrink-0" />
            <span className="font-bold text-xs sm:text-sm">SOS EMERGENCY — {sosActiveRides.length} Active Alert{sosActiveRides.length > 1 ? 's' : ''}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sosActiveRides.map(r => (
              <button key={r.id} onClick={() => { setSosPanelRide(r); handleSelectRide(driversWithLocation.find(d => d.rideId === r.id) || { rideId: r.id, id: r.driverId, rideNumber: r.rideNumber, origin: { lat: r.originLat, lng: r.originLng, address: r.originAddress }, destination: { lat: r.destLat, lng: r.destLng, address: r.destAddress }, name: r.driver?.name, customer: r.customer }) }}
                className="px-3 py-1 bg-white/20 rounded text-xs font-bold hover:bg-white/30">
                #{r.rideNumber}
              </button>
            ))}
            <button onClick={() => { setDismissedSos(prev => new Set([...prev, ...sosActiveRides.map(r => r.id)])); setSosPanelRide(null); stopSosAlarm() }} className="px-3 py-1 bg-white/20 rounded text-xs font-bold hover:bg-white/30">Dismiss</button>
          </div>
        </div>
      )}

      {/* ── Top Bar KPIs ───────────────────────────────────── */}
      <div className="absolute top-0 left-0 right-0 z-30 bg-white/80 backdrop-blur-xl border-b border-gray-200">
        <div className="flex items-center gap-2 px-2 sm:px-4 py-2 overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0">
            {[
              { label: 'Live Rides', value: driversWithLocation.length, color: 'text-green-600', icon: 'directions_car' },
              { label: 'Drivers Online', value: `${genderStats.driversOnline.female + genderStats.driversOnline.male}`, color: 'text-blue-600', icon: 'person' },
              { label: 'Available', value: `${(genderStats.driversOnline.female + genderStats.driversOnline.male) - (genderStats.driversBusy.female + genderStats.driversBusy.male)}`, color: 'text-emerald-600', icon: 'check_circle' },
              { label: 'SOS', value: sosActiveRides.length, color: sosActiveRides.length > 0 ? 'text-red-600 font-black' : 'text-gray-600', icon: 'emergency' },
              { label: 'Customers', value: `${(genderStats.customersRiding.female + genderStats.customersRiding.male)}`, color: 'text-purple-600', icon: 'group' },
            ].map((kpi, i) => (
              <div key={i} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors shrink-0">
                <Icon name={kpi.icon} className={`text-[14px] ${kpi.color}`} />
                <div className="flex flex-col">
                  <span className={`text-[13px] font-black leading-none ${kpi.color}`}>{kpi.value}</span>
                  <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider leading-none mt-0.5">{kpi.label}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            {liveData?.services && (
              <div className="flex items-center gap-3 text-[10px] font-bold mr-3">
                <span className={liveData.services.database ? 'text-green-600' : 'text-red-600'}>DB</span>
                <span className={liveData.services.redis ? 'text-green-600' : 'text-amber-600'}>Redis</span>
                <span className={liveData.services.mapsApi ? 'text-green-600' : 'text-red-600'}>Maps</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg">
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
              <span className="text-[10px] font-bold text-gray-500">{connected ? 'LIVE' : 'OFFLINE'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Content ───────────────────────────────────── */}
      <div className="flex-1 pt-[44px] relative">
        <MapView
          center={mapCenter}
          zoom={13}
          drivers={driversWithLocation}
          selectedDriverId={selectedDriverId}
          route={routeData}
          origin={origin}
          destination={destination}
          mapType={mapType}
          showTraffic={showTraffic}
          onDriverClick={(d) => handleSelectRide(d)}
          style={{ position: 'absolute', inset: 0 }}
        />

        {/* ── Left Panel: Active Rides ─────────────────────── */}
        <div className="absolute left-2 right-2 bottom-2 h-[40vh] md:left-4 md:right-auto md:top-4 md:bottom-4 md:h-auto md:w-80 bg-white/95 backdrop-blur-xl border border-gray-200 rounded-xl shadow-2xl flex flex-col overflow-hidden z-20">
          <div className="p-3 border-b border-gray-200">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-sm font-black text-gray-900">Active Rides</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">{filteredDrivers.length} Live</span>
            </div>
            <input
              type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ride, driver, customer, phone, plate..."
              className="w-full text-[11px] border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 focus:ring-2 focus:ring-primary/20 outline-none placeholder:text-gray-400"
            />
            <div className="flex items-center justify-between mt-2">
              <button onClick={() => setShowFilters(!showFilters)} className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-primary transition-colors">
                <Icon name="tune" className="text-[14px]" /> {showFilters ? 'Hide' : 'Filters'}
              </button>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                className="text-[10px] font-bold border border-gray-200 rounded px-2 py-1 bg-white text-gray-600 outline-none cursor-pointer">
                {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>

          {showFilters && (
            <div className="p-2 border-b border-gray-200 space-y-1.5 bg-gray-50/50">
              <div className="grid grid-cols-3 gap-1.5">
                <select value={filterCity} onChange={(e) => setFilterCity(e.target.value)} className="text-[10px] font-bold border border-gray-200 rounded px-1.5 py-1 bg-white outline-none">
                  <option value="">City</option>
                  <option value="mumbai">Mumbai</option><option value="bangalore">Bangalore</option><option value="delhi">Delhi</option>
                  <option value="hyderabad">Hyderabad</option><option value="chennai">Chennai</option><option value="pune">Pune</option>
                </select>
                <select value={filterPayment} onChange={(e) => setFilterPayment(e.target.value)} className="text-[10px] font-bold border border-gray-200 rounded px-1.5 py-1 bg-white outline-none">
                  <option value="">Payment</option>
                  <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="wallet">Wallet</option>
                </select>
                <select value={filterVehicle} onChange={(e) => setFilterVehicle(e.target.value)} className="text-[10px] font-bold border border-gray-200 rounded px-1.5 py-1 bg-white outline-none">
                  <option value="">Vehicle</option>
                  <option value="bike">Bike</option><option value="scooter">Scooter</option><option value="cab">Cab</option><option value="auto">Auto</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <select value={filterDriverGender} onChange={(e) => setFilterDriverGender(e.target.value)} className="text-[10px] font-bold border border-gray-200 rounded px-1.5 py-1 bg-white outline-none">
                  <option value="">Driver Gender</option>
                  <option value="female">♀ Female</option><option value="male">♂ Male</option>
                </select>
                <select value={filterCustomerGender} onChange={(e) => setFilterCustomerGender(e.target.value)} className="text-[10px] font-bold border border-gray-200 rounded px-1.5 py-1 bg-white outline-none">
                  <option value="">Customer</option>
                  <option value="female">♀ Female</option><option value="male">♂ Male</option>
                </select>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="text-[10px] font-bold border border-gray-200 rounded px-1.5 py-1 bg-white outline-none">
                  <option value="">Status</option>
                  <option value="in_progress">In Progress</option><option value="driver_assigned">Assigned</option>
                  <option value="driver_arriving">Arriving</option><option value="arrived_pickup">At Pickup</option>
                  <option value="waiting_for_otp">Waiting OTP</option><option value="searching">Searching</option>
                  <option value="requested">Requested</option>
                </select>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5" style={{ scrollbarWidth: 'thin' }}>
            {loading ? (
              <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
            ) : filteredDrivers.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm">No active rides</div>
            ) : (
              filteredDrivers.map((ride) => {
                const isSelected = selectedDriverId === ride.id
                const isExpanded = expandedCard === ride.id
                const genderViolation = checkGenderViolation(ride, ride.customer)
                const stopDuration = getStopDuration(ride)
                const progress = routeProgress.completed != null && isSelected ? routeProgress.completed : null

                return (
                  <div key={ride.id} className="relative">
                    <div
                      onClick={() => handleSelectRide(ride)}
                      className={`p-2.5 rounded-lg border-l-4 flex flex-col gap-1.5 cursor-pointer transition-all ${
                        isSelected ? 'border-l-purple-600 bg-purple-50 ring-1 ring-purple-200 shadow-md' :
                        ride.hasActiveSos ? 'border-l-red-500 bg-red-50 ring-1 ring-red-200 animate-pulse' :
                        `border-l-gray-300 hover:bg-gray-50 ${CARD_BORDER[ride.status] || 'border-l-gray-300'}`
                      }`}
                    >
                      {/* Row 1: Ride ID + Status + Speed */}
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-mono text-[11px] font-bold ${isSelected ? 'text-purple-700' : 'text-gray-700'}`}>#{ride.rideNumber}</span>
                          {ride.rideType === 'female_safe' && <span className="text-[7px] font-bold px-1 py-0.5 rounded bg-purple-100 text-purple-700 border border-purple-200">FEMALE SAFE</span>}
                          {ride.hasActiveSos && (() => {
                            const activeSos = ride.sosEvents?.find(e => e.status === 'active' || e.status === 'acknowledged')
                            const triggeredBy = activeSos?.triggeredBy
                            return <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-red-500 text-white animate-pulse">SOS {triggeredBy ? `(${triggeredBy})` : ''}</span>
                          })()}
                          {genderViolation && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white animate-pulse">GENDER VIOLATION</span>}
                          {stopDuration && stopDuration > 600 && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white">STOPPED {Math.floor(stopDuration / 60)}m</span>}
                          {ride.lastLocationAt && (Date.now() - new Date(ride.lastLocationAt).getTime()) > 30000 && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-gray-500 text-white">GPS LOST · {Math.round((Date.now() - new Date(ride.lastLocationAt).getTime()) / 1000)}s ago</span>}
                          {ride.cancelReason && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">Cancelled: {ride.cancelReason}</span>}
                        </div>
                        <div className="flex items-center gap-1">
                          {ride.location && <span className="text-[10px] font-bold text-green-600 font-mono">{Math.round(ride.location.speed || 0)}km/h</span>}
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${STATUS_COLORS[ride.status] || 'bg-gray-100 text-gray-600'}`}>
                            {ride.status?.replace(/_/g, ' ').toUpperCase()}
                          </span>
                        </div>
                      </div>

                      {/* Row 2: Driver + Customer */}
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-purple-100 flex items-center justify-center text-[10px] font-bold text-purple-700 border border-purple-200 shrink-0">
                          {ride.name?.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="text-[11px] font-bold leading-tight truncate">{ride.name}</p>
                            {genderBadge(ride.gender, true)}
                          </div>
                          <p className="text-[9px] text-gray-500 truncate">→ {ride.destination?.address || 'No destination'}</p>
                          <div className="flex items-center gap-1">
                            <p className="text-[9px] text-gray-500 truncate">{ride.customer?.name || 'Unknown'}</p>
                            {genderBadge(ride.customer?.gender, true)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] font-bold text-gray-800">₹{Number(ride.fareFinal || ride.fareEstimate || 0).toFixed(0)}</p>
                          {ride.etaMinutes != null && <p className="text-[9px] text-blue-600 font-bold">ETA {ride.etaMinutes}m</p>}
                          {ride.duration && <p className="text-[9px] text-gray-500">{formatDuration(ride.duration)}</p>}
                        </div>
                      </div>

                      {/* Row 3: Meta + Telemetry */}
                      <div className="flex items-center justify-between text-[9px] text-gray-500">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold">★ {ride.avgRating ? Number(ride.avgRating).toFixed(1) : '—'}</span>
                          <span className="bg-gray-100 px-1 py-0 rounded">{ride.vehicle?.vehicleType || '—'}</span>
                          <span className="uppercase font-bold">{ride.paymentMethod || '—'}</span>
                          {ride.rideType === 'female_safe' && (
                            <span className="px-1 py-0 rounded bg-purple-100 text-purple-700 font-bold">Female Safe</span>
                          )}
                          <span>{ride.vehicle?.plateNumber || ''}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {ride.etaMinutes != null && (
                            <span className="text-blue-600 font-bold">ETA {ride.etaMinutes}m</span>
                          )}
                          {ride.telemetry.battery != null && (
                            <span className={`font-bold ${ride.telemetry.battery < 20 ? 'text-red-500' : 'text-green-600'}`}>
                              {ride.telemetry.battery}%
                            </span>
                          )}
                          {ride.location && <span className="text-green-600 font-bold">●</span>}
                        </div>
                      </div>

                      {/* Progress bar */}
                      {isSelected && progress != null && (
                        <div className="mt-1">
                          <div className="flex justify-between text-[8px] text-gray-500 mb-0.5">
                            <span>Pickup</span><span>{Math.round(progress * 100)}%</span><span>Destination</span>
                          </div>
                          <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden">
                            <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3-dot context menu */}
                    <button onClick={(e) => { e.stopPropagation(); setContextMenu(contextMenu === ride.id ? null : ride.id) }}
                      className="absolute top-2 right-2 p-1 rounded hover:bg-gray-200 transition-colors z-10">
                      <Icon name="more_vert" className="text-[14px] text-gray-400" />
                    </button>

                    {contextMenu === ride.id && (
                      <div ref={contextMenuRef} className="absolute top-7 right-2 bg-white border border-gray-200 rounded-xl shadow-xl p-1.5 min-w-[160px] z-50">
                        {[
                          { icon: 'visibility', label: 'View Details', action: () => handleSelectRide(ride) },
                          { icon: 'my_location', label: 'Track Ride', action: () => handleSelectRide(ride) },
                          { icon: 'phone', label: 'Call Driver', action: () => window.open(`tel:${ride.phone}`) },
                          { icon: 'phone', label: 'Call Customer', action: () => window.open(`tel:${ride.customer?.phone}`) },
                          ...ride.hasActiveSos ? [
                            { icon: 'groups', label: 'Notify Safety Team', action: () => handleNotifySafetyTeam(ride), cls: 'text-amber-600' },
                            { icon: 'local_police', label: 'Notify Police', action: () => handleNotifyPolice(ride), cls: 'text-indigo-600' },
                          ] : [],
                          { icon: 'cancel', label: 'Cancel Ride', action: () => handleCancelRide(ride.rideId, 'Admin cancelled') },
                          { icon: 'person_remove', label: 'Pause Driver', action: () => handlePauseDriver(ride.id) },
                          { icon: 'content_copy', label: 'Copy Ride ID', action: () => { navigator.clipboard.writeText(ride.rideId); showToast('Copied!') } },
                        ].map((item, i) => (
                          <button key={i} onClick={(e) => { e.stopPropagation(); item.action(); setContextMenu(null) }}
                            className={`w-full flex items-center gap-2 px-3 py-1.5 text-[11px] font-bold hover:bg-gray-100 rounded-lg transition-colors ${item.cls || 'text-gray-700'}`}>
                            <Icon name={item.icon} className={`text-[14px] ${item.cls || 'text-gray-400'}`} /> {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          {/* Offline Drivers Section */}
          {offlineDrivers.length > 0 && (
            <div className="mx-2 mb-2 border-t border-gray-200 pt-2">
              <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-1.5 px-1">Offline Drivers ({offlineDrivers.length})</p>
              <div className="space-y-1 max-h-32 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
                {offlineDrivers.slice(0, 10).map(d => (
                  <div key={d.id} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-50">
                    <span className="w-2 h-2 rounded-full bg-gray-400 shrink-0"></span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-bold text-gray-600 truncate">{d.name}</p>
                      <p className="text-[8px] text-gray-400">{d.vehicle?.plateNumber || '—'}</p>
                    </div>
                    <span className="text-[8px] text-gray-400">{d.city || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Right Panel: Safety + Telemetry ────────────────── */}
        <div className="hidden lg:flex absolute right-4 top-4 bottom-4 w-[260px] flex-col gap-3 z-20">
          {/* Safety Status */}
          <div className="bg-white/95 backdrop-blur-xl border border-gray-200 rounded-xl p-4 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[11px] font-black text-gray-500 uppercase tracking-wider">Safety</h4>
              {sosActiveRides.length > 0 ? (
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-red-100 text-red-700 rounded-full">
                  <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></div>
                  <span className="text-[9px] font-bold">ALERT</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-green-100 text-green-700 rounded-full">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                  <span className="text-[9px] font-bold">SAFE</span>
                </div>
              )}
            </div>
            <div className="space-y-2 text-[11px]">
              {[
                { label: 'SOS Alerts', value: `${sosActiveRides.length} Active`, color: sosActiveRides.length > 0 ? 'text-red-600 font-black' : 'text-green-600' },
                { label: 'GPS', value: liveData?.services?.gps ? 'Healthy' : driversWithLocation.some(d => d.location) ? 'Healthy' : 'No Data', color: driversWithLocation.some(d => d.location) ? 'text-green-600' : 'text-amber-600' },
                { label: 'WebSocket', value: connected ? 'Connected' : 'Disconnected', color: connected ? 'text-green-600' : 'text-red-600' },
                { label: 'Database', value: liveData?.services?.database ? 'Healthy' : '—', color: liveData?.services?.database ? 'text-green-600' : 'text-red-600' },
                { label: 'Redis', value: liveData?.services?.redis ? 'Connected' : 'In-Memory', color: liveData?.services?.redis ? 'text-green-600' : 'text-amber-600' },
                { label: 'Maps API', value: liveData?.services?.mapsApi ? 'Healthy' : '—', color: liveData?.services?.mapsApi ? 'text-green-600' : 'text-red-600' },
              ].map((item, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="text-gray-500">{item.label}</span>
                  <span className={`font-bold text-[10px] ${item.color}`}>{item.value}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-gray-100">
              <h5 className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-2">Drivers Online</h5>
              <div className="grid grid-cols-2 gap-2">
                <div className="text-center p-2 bg-pink-50 rounded-lg">
                  <p className="text-[16px] font-black text-pink-600 leading-none">{genderStats.driversOnline.female}</p>
                  <p className="text-[8px] font-bold text-pink-500 mt-1">♀ Female</p>
                  <p className="text-[8px] text-gray-500">{genderStats.driversBusy.female} busy</p>
                </div>
                <div className="text-center p-2 bg-blue-50 rounded-lg">
                  <p className="text-[16px] font-black text-blue-600 leading-none">{genderStats.driversOnline.male}</p>
                  <p className="text-[8px] font-bold text-blue-500 mt-1">♂ Male</p>
                  <p className="text-[8px] text-gray-500">{genderStats.driversBusy.male} busy</p>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-gray-100">
              <h5 className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-2">Customers Riding</h5>
              <div className="grid grid-cols-2 gap-2">
                <div className="text-center p-2 bg-pink-50 rounded-lg">
                  <p className="text-[16px] font-black text-pink-600 leading-none">{genderStats.customersRiding.female}</p>
                  <p className="text-[8px] font-bold text-pink-500">♀ Female</p>
                </div>
                <div className="text-center p-2 bg-blue-50 rounded-lg">
                  <p className="text-[16px] font-black text-blue-600 leading-none">{genderStats.customersRiding.male}</p>
                  <p className="text-[8px] font-bold text-blue-500">♂ Male</p>
                </div>
              </div>
            </div>
          </div>

          {/* Vehicle Telemetry */}
          <div className="bg-gray-900 text-white rounded-xl p-4 shadow-lg flex-1 flex flex-col gap-3 overflow-hidden">
            <h4 className="text-[11px] font-black text-gray-400 uppercase tracking-wider border-b border-gray-700 pb-2">Vehicle Telemetry</h4>
            <div className="flex-1 flex flex-col justify-around">
              <div className="flex flex-col items-center">
                <p className="text-[10px] text-gray-500">Speed</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-[36px] font-black leading-tight text-white">
                    {selectedRide?.telemetry?.speed != null ? Math.round(selectedRide.telemetry.speed) :
                     selectedRide?.location?.speed != null ? Math.round(selectedRide.location.speed) : '—'}
                  </span>
                  <span className="text-[11px] text-gray-400 font-bold">km/h</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col items-center">
                  <p className="text-[9px] text-gray-500">Battery</p>
                  <div className="w-full h-1.5 bg-gray-700 rounded-full mt-1 overflow-hidden">
                    <div className="h-full bg-white rounded-full transition-all" style={{ width: `${selectedRide?.telemetry?.battery || 0}%` }} />
                  </div>
                  <p className="text-[11px] font-bold mt-0.5">{selectedRide?.telemetry?.battery ?? '—'}%</p>
                </div>
                <div className="flex flex-col items-center">
                  <p className="text-[9px] text-gray-500">GPS</p>
                  <p className="text-[11px] font-bold mt-2">
                    {selectedRide?.telemetry?.accuracy != null ? `±${Math.round(selectedRide.telemetry.accuracy)}m` : '—'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col items-center">
                  <p className="text-[9px] text-gray-500">Heading</p>
                  <p className="text-[11px] font-bold mt-1">{getHeadingLabel(selectedRide?.telemetry?.heading || selectedRide?.location?.heading)}</p>
                </div>
                <div className="flex flex-col items-center">
                  <p className="text-[9px] text-gray-500">Network</p>
                  <p className="text-[11px] font-bold mt-1 capitalize">{selectedRide?.telemetry?.network || '—'}</p>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-gray-700">
              <div className="flex justify-between text-[10px]">
                <span className="text-gray-500">Last GPS</span>
                <span className="text-green-400">{timeAgo(selectedRide?.location?.timestamp)}</span>
              </div>
              <div className="flex justify-between text-[10px] mt-1">
                <span className="text-gray-500">Tracking</span>
                <span className={connected ? 'text-green-400' : 'text-red-400'}>{connected ? 'Active' : 'Inactive'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Ride Detail Drawer (Right) ────────────────────── */}
        {selectedRide && showDrawer && (
          <div className="absolute top-0 right-0 bottom-0 w-full sm:w-[360px] max-w-[100vw] bg-white shadow-2xl z-30 flex flex-col border-l border-gray-200 animate-slide-in-right">
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-black text-gray-900">#{selectedRide.rideNumber}</h4>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${STATUS_COLORS[selectedRide.status] || 'bg-gray-100 text-gray-600'}`}>
                  {selectedRide.status?.replace(/_/g, ' ').toUpperCase()}
                </span>
                {selectedRide.hasActiveSos && (() => {
                  const activeSos = selectedRide.sosEvents?.find(e => e.status === 'active' || e.status === 'acknowledged')
                  const triggeredBy = activeSos?.triggeredBy || 'admin'
                  return <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-red-500 text-white animate-pulse">SOS ({triggeredBy})</span>
                })()}
              </div>
              <button onClick={() => setShowDrawer(false)} className="p-1.5 rounded-lg hover:bg-gray-200 transition-colors">
                <Icon name="close" className="text-[18px] text-gray-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
              {/* SOS Emergency Panel */}
              {selectedRide.hasActiveSos && (() => {
                const activeSos = selectedRide.sosEvents?.find(e => e.status === 'active' || e.status === 'acknowledged')
                const sosTimestamp = activeSos?.createdAt || selectedRide.requestedAt
                const sosDuration = sosTimestamp ? Math.floor((Date.now() - new Date(sosTimestamp).getTime()) / 1000) : null
                const triggeredBy = activeSos?.triggeredBy || 'unknown'
                const triggeredLabel = triggeredBy === 'customer' ? 'Customer' : triggeredBy === 'driver' ? 'Driver' : triggeredBy === 'admin' ? 'Admin' : triggeredBy
                const customerGender = selectedRide.customer?.gender?.toLowerCase()
                const driverGender = selectedRide.gender?.toLowerCase()
                const isFemaleSafe = selectedRide.rideType === 'female_safe'
                return (
                  <div className="px-4 py-3 border-b-2 border-red-300 bg-red-50">
                    <div className="flex items-center gap-2 mb-3">
                      <Icon name="warning" className="text-red-600 text-[18px]" />
                      <h5 className="text-[11px] font-black text-red-700 uppercase tracking-wider">SOS EMERGENCY</h5>
                      {isFemaleSafe && (
                        <span className="ml-auto text-[9px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-700 border border-purple-200">FEMALE SAFE RIDE</span>
                      )}
                    </div>
                    <div className="space-y-1.5 text-[10px]">
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Triggered By</span>
                        <span className={`font-black ${triggeredBy === 'customer' ? 'text-pink-600' : triggeredBy === 'driver' ? 'text-blue-600' : 'text-amber-600'}`}>
                          {triggeredLabel}
                        </span>
                      </div>
                      {sosDuration != null && (
                        <div className="flex justify-between">
                          <span className="text-red-600 font-bold">SOS Active For</span>
                          <span className="font-black text-red-700">{formatDuration(sosDuration)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Current Address</span>
                        <span className="font-bold text-right max-w-[200px] truncate">{selectedRide.location ? (selectedRide.origin?.address || `${selectedRide.location.lat?.toFixed(4)}, ${selectedRide.location.lng?.toFixed(4)}`) : 'No GPS data'}</span>
                      </div>
                      {selectedRide.location && (
                        <div className="flex justify-between">
                          <span className="text-red-600 font-bold">GPS Coordinates</span>
                          <span className="font-mono font-bold text-[9px]">{selectedRide.location.lat?.toFixed(6)}, {selectedRide.location.lng?.toFixed(6)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Ride Duration</span>
                        <span className="font-black text-red-700">{formatDuration(selectedRide.duration)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Customer</span>
                        <span className="font-bold">{selectedRide.customer?.name || '—'} {customerGender && `(${customerGender === 'female' ? '♀ F' : '♂ M'})`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Driver</span>
                        <span className="font-bold">{selectedRide.name || '—'} {driverGender && `(${driverGender === 'female' ? '♀ F' : '♂ M'})`}</span>
                      </div>
                    </div>

                    {/* Emergency / Nearby */}
                    <div className="mt-3 pt-2 border-t border-red-200 space-y-1.5 text-[10px]">
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Emergency Contact</span>
                        <span className="font-bold">{selectedRide.customer?.emergencyContact || selectedRide.customer?.phone || '—'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Police Station</span>
                        <span className="font-bold text-blue-600 cursor-pointer hover:underline" onClick={() => window.open(`https://www.google.com/maps/search/police+station+near+${selectedRide.location?.lat || ''},${selectedRide.location?.lng || ''}`, '_blank')}>
                          Nearby <Icon name="open_in_new" className="text-[10px] inline" />
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-red-600 font-bold">Hospital</span>
                        <span className="font-bold text-blue-600 cursor-pointer hover:underline" onClick={() => window.open(`https://www.google.com/maps/search/hospital+near+${selectedRide.location?.lat || ''},${selectedRide.location?.lng || ''}`, '_blank')}>
                          Nearby <Icon name="open_in_new" className="text-[10px] inline" />
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })()}
              {/* Driver Card */}
              <div className="px-4 py-3 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-sm font-bold text-purple-700 border border-purple-200">
                    {selectedRide.name?.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold truncate">{selectedRide.name}</p>
                      {genderBadge(selectedRide.gender)}
                    </div>
                    <p className="text-[10px] text-gray-500">★ {selectedRide.avgRating?.toFixed(1) || 'N/A'} • {selectedRide.totalRides || 0} trips</p>
                  </div>
                </div>
                {selectedRide.vehicle && (
                  <div className="mt-2 p-2 bg-gray-50 rounded-lg text-[10px] text-gray-600">
                    {selectedRide.vehicle.vehicleType?.toUpperCase()} • {selectedRide.vehicle.make} {selectedRide.vehicle.model} • {selectedRide.vehicle.plateNumber}
                  </div>
                )}
              </div>

              {/* Customer Card */}
              <div className="px-4 py-3 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-sm font-bold text-blue-700 border border-blue-200">
                    {selectedRide.customer?.name?.split(' ').map(n => n[0]).join('') || 'CU'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold truncate">{selectedRide.customer?.name || 'Unknown'}</p>
                      {genderBadge(selectedRide.customer?.gender)}
                    </div>
                    <p className="text-[10px] text-gray-500">{selectedRide.customer?.phone || '—'}</p>
                  </div>
                </div>
              </div>

              {/* Trip Details */}
              <div className="px-4 py-3 border-b border-gray-100 space-y-2">
                <h5 className="text-[9px] font-black text-gray-400 uppercase tracking-wider">Trip Details</h5>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between"><span className="text-gray-500">Pickup</span><span className="font-bold text-right max-w-[200px] truncate">{selectedRide.origin?.address || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Destination</span><span className="font-bold text-right max-w-[200px] truncate">{selectedRide.destination?.address || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Distance</span><span className="font-bold">{selectedRide.distance ? `${Number(selectedRide.distance).toFixed(1)} km` : '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Fare</span><span className="font-bold">₹{Number(selectedRide.fareFinal || selectedRide.fareEstimate || 0).toFixed(0)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Payment</span><span className="font-bold uppercase">{selectedRide.paymentMethod || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Duration</span><span className="font-bold">{formatDuration(selectedRide.duration)}</span></div>
                  {selectedRide.etaMinutes != null && (
                    <div className="flex justify-between"><span className="text-gray-500">ETA</span><span className="font-bold text-blue-600">{selectedRide.etaMinutes} min</span></div>
                  )}
                  {selectedRide.rideType === 'female_safe' && (
                    <div className="flex justify-between"><span className="text-gray-500">Ride Type</span><span className="font-bold text-purple-600">Female Safe Ride</span></div>
                  )}
                  {selectedRide.distanceCovered != null && (
                    <>
                      <div className="flex justify-between"><span className="text-gray-500">Covered</span><span className="font-bold text-green-600">{(Number(selectedRide.distanceCovered) || 0).toFixed(1)} km</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Remaining</span><span className="font-bold text-blue-600">{(Number(selectedRide.distanceRemaining) || 0).toFixed(1)} km</span></div>
                    </>
                  )}
                </div>

                {/* Progress */}
                {routeProgress.completed != null && (
                  <div className="mt-2">
                    <div className="flex justify-between text-[9px] text-gray-500 mb-0.5">
                      <span>Pickup</span><span>{Math.round(routeProgress.completed * 100)}%</span><span>Destination</span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${routeProgress.completed * 100}%` }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Timeline */}
              {selectedTimeline?.length > 0 && (
                <div className="px-4 py-3 border-b border-gray-100">
                  <h5 className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-2">Timeline</h5>
                  <div className="space-y-1.5">
                    {selectedTimeline.map((event, i) => (
                      <div key={i} className="flex items-center gap-2 text-[10px]">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center ${i === selectedTimeline.length - 1 ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                          <Icon name={event.icon || 'circle'} className="text-[10px]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="font-bold">{event.status?.replace(/_/g, ' ')}</span>
                          {event.triggeredBy && <span className="text-gray-400 ml-1">by {event.triggeredBy}</span>}
                        </div>
                        <span className="text-[9px] text-gray-400 font-mono shrink-0">{new Date(event.timestamp).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SOS Events */}
              {selectedRide.sosEvents?.length > 0 && (
                <div className="px-4 py-3 border-b border-gray-100">
                  <h5 className="text-[9px] font-black text-red-500 uppercase tracking-wider mb-2">SOS Events</h5>
                  {selectedRide.sosEvents.map((sos, i) => (
                    <div key={i} className={`p-2 rounded-lg text-[10px] mb-1 ${sos.status === 'active' ? 'bg-red-50 border border-red-200' : sos.status === 'acknowledged' ? 'bg-amber-50 border border-amber-200' : 'bg-gray-50 border border-gray-200'}`}>
                      <div className="flex justify-between">
                        <span className={`font-bold ${sos.status === 'active' ? 'text-red-700' : sos.status === 'acknowledged' ? 'text-amber-700' : 'text-gray-600'}`}>{sos.status?.toUpperCase()}</span>
                        <span className="text-gray-400">{sos.priority}</span>
                      </div>
                      {sos.triggeredBy && (
                        <div className="flex justify-between mt-1">
                          <span className="text-gray-500">Triggered By</span>
                          <span className={`font-bold ${sos.triggeredBy === 'customer' ? 'text-pink-600' : sos.triggeredBy === 'driver' ? 'text-blue-600' : 'text-amber-600'}`}>{sos.triggeredBy}</span>
                        </div>
                      )}
                      {sos.reason && <p className="text-gray-500 mt-1">{sos.reason}</p>}
                      {sos.address && <p className="text-gray-400 mt-0.5">{sos.address}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Drawer Action Bar */}
            {selectedRide.hasActiveSos ? (
              <div className="border-t-2 border-red-300 bg-red-50 p-3 space-y-2">
                <div className="flex gap-2">
                  <button onClick={() => window.open(`tel:${selectedRide.phone}`)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-blue-600 text-white rounded-lg text-[11px] font-bold hover:bg-blue-700 transition-colors">
                    <Icon name="phone" className="text-[14px]" /> Call Driver
                  </button>
                  <button onClick={() => window.open(`tel:${selectedRide.customer?.phone}`)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-green-600 text-white rounded-lg text-[11px] font-bold hover:bg-green-700 transition-colors">
                    <Icon name="phone" className="text-[14px]" /> Call Customer
                  </button>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleNotifySafetyTeam(selectedRide)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-amber-600 text-white rounded-lg text-[11px] font-bold hover:bg-amber-700 transition-colors">
                    <Icon name="groups" className="text-[14px]" /> Safety Team
                  </button>
                  <button onClick={() => handleNotifyPolice(selectedRide)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-indigo-600 text-white rounded-lg text-[11px] font-bold hover:bg-indigo-700 transition-colors">
                    <Icon name="local_police" className="text-[14px]" /> Police
                  </button>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleSelectRide(selectedRide)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-green-700 text-white rounded-lg text-[11px] font-bold hover:bg-green-800 transition-colors">
                    <Icon name="my_location" className="text-[14px]" /> Track Live
                  </button>
                  {selectedRide.sosEvents?.find(e => e.status === 'active') && (
                    <button onClick={() => {
                      const activeSos = selectedRide.sosEvents.find(e => e.status === 'active')
                      if (activeSos) handleResolveSos(activeSos.id, 'Admin resolved from Live Rides')
                    }}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-red-700 text-white rounded-lg text-[11px] font-bold hover:bg-red-800 transition-colors">
                      <Icon name="check_circle" className="text-[14px]" /> Resolve SOS
                    </button>
                  )}
                </div>
              </div>
            ) : (
            <div className="px-4 py-3 border-t border-gray-200 bg-gray-50 flex flex-wrap gap-2">
              <button onClick={() => window.open(`tel:${selectedRide.phone}`)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-blue-600 text-white rounded-lg text-[11px] font-bold hover:bg-blue-700 transition-colors">
                <Icon name="phone" className="text-[14px]" /> Driver
              </button>
              <button onClick={() => window.open(`tel:${selectedRide.customer?.phone}`)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-green-600 text-white rounded-lg text-[11px] font-bold hover:bg-green-700 transition-colors">
                <Icon name="phone" className="text-[14px]" /> Customer
              </button>
              <button onClick={() => handleCancelRide(selectedRide.rideId, 'Admin cancelled')}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-red-600 text-white rounded-lg text-[11px] font-bold hover:bg-red-700 transition-colors">
                <Icon name="cancel" className="text-[14px]" /> Cancel
              </button>
              <button onClick={() => handleTriggerSos(selectedRide)} disabled={triggeringSos}
                className="flex items-center justify-center gap-1.5 px-3 py-2 bg-red-700 text-white rounded-lg text-[11px] font-bold hover:bg-red-800 transition-colors disabled:opacity-50">
                <Icon name="emergency" className="text-[14px]" />
              </button>
            </div>
            )}
          </div>
        )}

        {/* ── Map Legend ─────────────────────────────────────── */}
        <div className="hidden md:block absolute md:left-[340px] bottom-6 bg-white/95 backdrop-blur-xl border border-gray-200 rounded-xl shadow-lg px-3 py-2.5 z-20">
          <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-1.5">Marker Legend</p>
          <div className="space-y-1">
            {[
              { color: 'bg-purple-600', label: 'Female Driver + Female Customer' },
              { color: 'bg-blue-600', label: 'Male Driver + Male Customer' },
              { color: 'bg-amber-500', label: 'Male Driver + Female Customer' },
              { color: 'bg-teal-500', label: 'Female Driver + Male Customer' },
              { color: 'bg-green-500', label: 'Waiting for Request' },
              { color: 'bg-gray-400', label: 'Offline' },
              { color: 'bg-red-600 animate-pulse', label: 'SOS Active' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className={`w-3 h-3 rounded-full ${item.color} border border-white shadow-sm shrink-0`}></span>
                <span className="text-[10px] font-bold text-gray-600">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Map Controls ──────────────────────────────────── */}
        <div className="absolute top-14 right-2 md:top-16 md:right-4 lg:right-[280px] flex flex-col gap-2 z-20">
          <button onClick={() => setMapType(mapType === 'roadmap' ? 'satellite' : 'roadmap')}
            className="w-10 h-10 bg-white rounded-lg shadow-lg flex items-center justify-center hover:bg-gray-100 transition-colors border border-gray-200"
            title={mapType === 'roadmap' ? 'Satellite' : 'Normal'}>
            <Icon name={mapType === 'roadmap' ? 'satellite' : 'map'} className="text-[18px]" />
          </button>
          <button onClick={() => setShowTraffic(!showTraffic)}
            className={`w-10 h-10 bg-white rounded-lg shadow-lg flex items-center justify-center hover:bg-gray-100 transition-colors border border-gray-200 ${showTraffic ? 'text-primary ring-2 ring-primary/30' : ''}`}
            title="Traffic">
            <Icon name="traffic" className="text-[18px]" />
          </button>
          <button onClick={() => { setOrigin(null); setDestination(null); setRouteData(null) }}
            className="w-10 h-10 bg-white rounded-lg shadow-lg flex items-center justify-center hover:bg-gray-100 transition-colors border border-gray-200"
            title="Clear Route">
            <Icon name="clear_all" className="text-[18px] text-gray-600" />
          </button>
        </div>
      </div>
    </main>
  )
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
