import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import MapView from '../components/MapView'
import { useSocket } from '../contexts/SocketContext'
import { useTracking } from '../hooks/useTracking'
import api from '../lib/api'
import { formatTime } from '../lib/formatDate'
import { DEFAULT_OPERATIONAL_REGION, isWithinOperationalRegion } from '../constants/region'

const HEALTH_CONFIG = {
  Healthy: {
    label: 'Healthy',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-500',
    icon: 'check_circle',
  },
  Monitoring: {
    label: 'Monitoring',
    badge: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30',
    dot: 'bg-blue-500',
    icon: 'info',
  },
  'Attention Required': {
    label: 'Attention Required',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 font-semibold',
    dot: 'bg-amber-500',
    icon: 'report_problem',
  },
  Critical: {
    label: 'Critical',
    badge: 'bg-red-500/20 text-red-600 dark:text-red-300 border-red-500/40 font-bold animate-pulse',
    dot: 'bg-red-500',
    icon: 'warning',
  },
}

function getGpsFreshness(ts) {
  if (!ts) return { label: 'No GPS', class: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-300' }
  const s = (Date.now() - new Date(ts).getTime()) / 1000
  if (s < 15) return { label: 'Fresh (<15s)', class: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' }
  if (s < 30) return { label: 'Aging (15-30s)', class: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30' }
  if (s < 60) return { label: 'Stale (>30s)', class: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' }
  return { label: 'Critical (>60s)', class: 'bg-red-500/20 text-red-600 dark:text-red-300 border-red-500/40 font-bold' }
}

const STATUS_COLORS = {
  in_progress: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  driver_assigned: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  driver_arriving: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20',
  arrived_pickup: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20',
  waiting_for_otp: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  searching: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20',
  requested: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20',
  completed: 'bg-gray-500/10 text-gray-700 dark:text-gray-400 border-gray-500/20',
  cancelled: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
}

const SORT_OPTIONS = [
  { value: 'sos_first', label: 'SOS Alerts First' },
  { value: 'newest', label: 'Newest Request' },
  { value: 'oldest', label: 'Oldest Request' },
  { value: 'longest', label: 'Longest Duration' },
  { value: 'highest_fare', label: 'Highest Fare' },
  { value: 'speed', label: 'Highest Speed' },
]

const HEADING_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
function getHeadingLabel(h) { return HEADING_LABELS[Math.round((h || 0) / 45) % 8] }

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
    ? <span className={`${sz} font-bold rounded bg-pink-100 text-pink-700 dark:bg-pink-950/40 dark:text-pink-400 border border-pink-200 dark:border-pink-900`}>♀ F</span>
    : g === 'male'
    ? <span className={`${sz} font-bold rounded bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-900`}>♂ M</span>
    : <span className={`${sz} font-bold rounded bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border border-gray-200 dark:border-gray-700`}>{g}</span>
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

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export default function LiveRides() {
  const { driverLocations, connected, telemetryUpdates, subscribeToRide, socket } = useSocket()
  const {
    liveRides, loading, fetchLiveRides, fetchRideById, fetchRideTimeline,
    fetchDriverTelemetry, fetchLiveData, getRoute, respondToSos,
    fetchOperationalLocation, fetchNearbyDrivers,
  } = useTracking()

  // Selected State
  const [selectedRide, setSelectedRide] = useState(null)
  const [selectedRideDetail, setSelectedRideDetail] = useState(null)
  const [selectedTimeline, setSelectedTimeline] = useState(null)
  const [selectedDriverId, setSelectedDriverId] = useState(null)
  const [routeData, setRouteData] = useState(null)
  const [routeSummary, setRouteSummary] = useState(null)
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [routeProgress, setRouteProgress] = useState({ completed: null, remaining: null })

  // Operational Settings Location State
  const [operationalLocation, setOperationalLocation] = useState(null)
  const [operationalLoading, setOperationalLoading] = useState(true)
  const [nearbyDrivers, setNearbyDrivers] = useState([])
  const [nearbyLoading, setNearbyLoading] = useState(false)
  const opLat = operationalLocation?.latitude ?? operationalLocation?.lat ?? DEFAULT_OPERATIONAL_REGION.latitude
  const opLng = operationalLocation?.longitude ?? operationalLocation?.lng ?? DEFAULT_OPERATIONAL_REGION.longitude
  const opRadius = operationalLocation?.radiusKm ?? DEFAULT_OPERATIONAL_REGION.radiusKm
  const nearbyRadiusKm = opRadius

  // Reconcile display city: If coordinates are around 28.614, 77.209, city must be Delhi NCR
  const displayCity = useMemo(() => {
    const lat = Number(opLat)
    const lng = Number(opLng)
    if (Math.abs(lat - 28.6139) < 0.6 && Math.abs(lng - 77.2090) < 0.6) {
      if (!operationalLocation?.city || operationalLocation.city.toLowerCase().includes('bengaluru') || operationalLocation.city.toLowerCase().includes('bangalore')) {
        return 'Delhi NCR'
      }
    }
    return operationalLocation?.city || DEFAULT_OPERATIONAL_REGION.city
  }, [operationalLocation, opLat, opLng])

  const displayAddress = useMemo(() => {
    const lat = Number(opLat)
    const lng = Number(opLng)
    if (Math.abs(lat - 28.6139) < 0.6 && Math.abs(lng - 77.2090) < 0.6) {
      if (!operationalLocation?.address || operationalLocation.address.toLowerCase().includes('bengaluru') || operationalLocation.address.toLowerCase().includes('karnataka')) {
        return DEFAULT_OPERATIONAL_REGION.address
      }
    }
    return operationalLocation?.address || DEFAULT_OPERATIONAL_REGION.address
  }, [operationalLocation, opLat, opLng])

  // Filters & Control State
  const [searchParams] = useSearchParams()
  const [sideTab, setSideTab] = useState('fleet') // 'fleet' | 'details'
  const [presetFilter, setPresetFilter] = useState('all') // 'all' | 'active' | 'delayed' | 'deviation' | 'gps_issue' | 'sos' | 'critical'
  const [filterCity, setFilterCity] = useState('')
  const [filterPayment, setFilterPayment] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterVehicle, setFilterVehicle] = useState('')
  const [filterDriverGender, setFilterDriverGender] = useState('')
  const [filterCustomerGender, setFilterCustomerGender] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [sortBy, setSortBy] = useState('sos_first')
  const [showLegend, setShowLegend] = useState(false)
  const [showOfflineDrivers, setShowOfflineDrivers] = useState(false)
  const [mapType, setMapType] = useState('roadmap')
  const [showTraffic, setShowTraffic] = useState(false)

  // Emergency & UI State
  const [triggeringSos, setTriggeringSos] = useState(false)
  const [toast, setToast] = useState(null)
  const [dismissedSos, setDismissedSos] = useState(new Set())
  const [liveData, setLiveData] = useState(null)
  const [offlineDrivers, setOfflineDrivers] = useState([])
  const [lastRefreshedAt, setLastRefreshedAt] = useState(new Date())
  const [contextMenu, setContextMenu] = useState(null)
  const contextMenuRef = useRef(null)

  const stopSosAlarm = () => {}

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  // Load configured operational location from Settings
  const loadOperationalLocation = useCallback(async () => {
    try {
      setOperationalLoading(true)
      const loc = await fetchOperationalLocation()
      if (loc) setOperationalLocation(loc)
    } catch (err) {
      console.warn('Failed to load operational location from settings:', err)
    } finally {
      setOperationalLoading(false)
    }
  }, [fetchOperationalLocation])

  useEffect(() => {
    loadOperationalLocation()
  }, [loadOperationalLocation])

  // Available drivers are fetched around the configured operational hub.
  // Busy and out-of-area drivers are excluded so this is dispatch-ready data.
  const loadNearbyDrivers = useCallback(async () => {
    const lat = operationalLocation?.latitude ?? operationalLocation?.lat ?? DEFAULT_OPERATIONAL_REGION.latitude
    const lng = operationalLocation?.longitude ?? operationalLocation?.lng ?? DEFAULT_OPERATIONAL_REGION.longitude
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      setNearbyDrivers([])
      return
    }
    setNearbyLoading(true)
    try {
      setNearbyDrivers(await fetchNearbyDrivers(Number(lat), Number(lng), nearbyRadiusKm))
    } finally {
      setNearbyLoading(false)
    }
  }, [operationalLocation, fetchNearbyDrivers, nearbyRadiusKm])

  useEffect(() => {
    loadNearbyDrivers()
    const interval = setInterval(loadNearbyDrivers, 10000)
    return () => clearInterval(interval)
  }, [loadNearbyDrivers])

  // Periodic polling for fleet & system health
  const refreshAllData = useCallback(async () => {
    setLastRefreshedAt(new Date())
    const queryParams = {
      city: (filterCity && filterCity !== 'all') ? filterCity : undefined,
      paymentMethod: filterPayment || undefined,
      status: filterStatus || undefined,
      vehicleType: filterVehicle || undefined,
      search: searchQuery || undefined,
    }
    if (filterCity === 'all') {
      queryParams.all = 'true'
    } else if (!filterCity) {
      queryParams.lat = opLat
      queryParams.lng = opLng
      queryParams.radiusKm = opRadius
    }
    await fetchLiveRides(queryParams)
    const data = await fetchLiveData()
    if (data) setLiveData(data)
    try {
      const { data: od } = await api.get('/rides/offline-drivers')
      if (od?.success) setOfflineDrivers(od.data)
    } catch {}
  }, [fetchLiveRides, fetchLiveData, filterCity, filterPayment, filterStatus, filterVehicle, searchQuery, opLat, opLng, opRadius])

  useEffect(() => {
    refreshAllData()
    const iv = setInterval(refreshAllData, 10000)
    return () => clearInterval(iv)
  }, [refreshAllData])

  // Socket.IO live events
  useEffect(() => {
    if (!socket) return
    const refetch = () => {
      setLastRefreshedAt(new Date())
      const queryParams = {
        city: (filterCity && filterCity !== 'all') ? filterCity : undefined,
        paymentMethod: filterPayment || undefined,
        status: filterStatus || undefined,
        vehicleType: filterVehicle || undefined,
        search: searchQuery || undefined,
      }
      if (filterCity === 'all') {
        queryParams.all = 'true'
      } else if (!filterCity) {
        queryParams.lat = opLat
        queryParams.lng = opLng
        queryParams.radiusKm = opRadius
      }
      fetchLiveRides(queryParams)
    }
    socket.on('ride:update', refetch)
    socket.on('db:change', refetch)
    return () => {
      socket.off('ride:update', refetch)
      socket.off('db:change', refetch)
    }
  }, [socket, fetchLiveRides, filterCity, filterPayment, filterStatus, filterVehicle, searchQuery, opLat, opLng, opRadius])

  // Close context menu on outside click
  useEffect(() => {
    const handler = (e) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target)) setContextMenu(null)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Process live rides with real driver GPS telemetry
  const driversWithLocation = useMemo(() => {
    const list = liveRides.map((ride) => {
      const socketLoc = ride.driverId ? driverLocations.get(ride.driverId) : null
      const tele = ride.driverId ? telemetryUpdates.get(ride.driverId) : null
      const durationSec = ride.startedAt ? (Date.now() - new Date(ride.startedAt).getTime()) / 1000 : ride.duration
      const fallbackDriver = ride.driver || {
        id: `unassigned-${ride.id}`,
        name: ride.status === 'requested' || ride.status === 'searching' ? 'Searching for Driver' : 'Unassigned',
        phone: '—',
        avgRating: 0,
        gender: null,
        city: null,
        totalRides: 0,
        vehicle: { vehicleType: ride.vehicleType || 'Standard', plateNumber: '—' },
      }

      // Determine GPS freshness and active live driver position
      const rawCandidate = socketLoc || (ride.driver?.location ? {
        lat: ride.driver.location.latitude ?? ride.driver.location.lat,
        lng: ride.driver.location.longitude ?? ride.driver.location.lng,
        speed: ride.driver.location.speed || 0,
        heading: ride.driver.location.heading || 0,
        timestamp: ride.driver.location.timestamp || ride.driver.location.recordedAt,
      } : (ride.locations?.[0] && !ride.locations[0].isStale ? {
        lat: ride.locations[0].lat,
        lng: ride.locations[0].lng,
        speed: ride.locations[0].speed || 0,
        heading: ride.locations[0].heading || 0,
        timestamp: ride.locations[0].recordedAt || ride.locations[0].timestamp,
      } : null))

      let isDriverFresh = false
      let validLiveLocation = null

      if (rawCandidate?.lat != null && rawCandidate?.lng != null && !isNaN(Number(rawCandidate.lat)) && !isNaN(Number(rawCandidate.lng))) {
        const ageSec = rawCandidate.timestamp ? (Date.now() - new Date(rawCandidate.timestamp).getTime()) / 1000 : Infinity
        const distToPickup = ride.originLat && ride.originLng
          ? haversineKm(Number(ride.originLat), Number(ride.originLng), Number(rawCandidate.lat), Number(rawCandidate.lng))
          : 0
        const isGeographicallySuspicious = distToPickup > 65
        const isExplicitlyStale = rawCandidate.isStale || ride.driver?.isStale || ride.isLocationStale || ride.driver?.isSuspicious

        if (ageSec <= 120 && !isGeographicallySuspicious && !isExplicitlyStale) {
          isDriverFresh = true
          validLiveLocation = {
            lat: Number(rawCandidate.lat),
            lng: Number(rawCandidate.lng),
            speed: rawCandidate.speed || 0,
            heading: rawCandidate.heading || 0,
            timestamp: rawCandidate.timestamp,
          }
        }
      }

      // For unassigned/searching ride requests, display pickup location so pending rides show on map
      const isSearching = ride.status === 'requested' || ride.status === 'searching' || !ride.driverId
      if (isSearching && !validLiveLocation && ride.originLat != null && ride.originLng != null && !isNaN(Number(ride.originLat)) && !isNaN(Number(ride.originLng))) {
        isDriverFresh = true
        validLiveLocation = {
          lat: Number(ride.originLat),
          lng: Number(ride.originLng),
          speed: 0,
          heading: 0,
          timestamp: ride.requestedAt || new Date().toISOString(),
        }
      }

      const lastKnownLoc = ride.driver?.lastLocation || ride.lastLocation || (rawCandidate ? {
        lat: Number(rawCandidate.lat),
        lng: Number(rawCandidate.lng),
        latitude: Number(rawCandidate.lat),
        longitude: Number(rawCandidate.lng),
        timestamp: rawCandidate.timestamp,
      } : null)

      return {
        id: ride.id ? `ride-${ride.id}` : (ride.driverId ? `driver-${ride.driverId}` : `ride-${Math.random()}`),
        driverId: ride.driverId,
        rideId: ride.id,
        rideNumber: ride.rideNumber,
        name: fallbackDriver.name,
        phone: fallbackDriver.phone,
        avgRating: fallbackDriver.avgRating,
        gender: fallbackDriver.gender,
        city: fallbackDriver.city,
        totalRides: fallbackDriver.totalRides,
        vehicle: fallbackDriver.vehicle,
        customer: ride.customer,
        driver: ride.driver,
        location: validLiveLocation, // ONLY fresh, non-suspicious live GPS! Stale is null!
        isStale: !isDriverFresh,
        locationStatus: isDriverFresh ? 'fresh' : (ride.driver?.locationStatus || 'stale'),
        lastLocation: lastKnownLoc,
        origin: { lat: Number(ride.originLat), lng: Number(ride.originLng), address: ride.originAddress },
        destination: { lat: Number(ride.destLat), lng: Number(ride.destLng), address: ride.destAddress },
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
        etaMinutes: isDriverFresh ? ride.etaMinutes : null,
        driverEta: isDriverFresh ? (ride.driverEta || null) : { status: 'unavailable', reason: 'Driver location is stale or unavailable' },
        cancelReason: ride.cancelReason,
        cancelledBy: ride.cancelledBy,
        lastLocationAt: lastKnownLoc?.timestamp || ride.lastLocationAt,
        requestedAt: ride.requestedAt,
        startedAt: ride.startedAt,
        telemetry: tele || { battery: null, network: null, accuracy: null, heading: validLiveLocation?.heading || socketLoc?.heading },
        health: ride.health || { status: 'Healthy', signals: [] },
        activeAlertCount: ride.activeAlertCount || (ride.activeAlerts ? ride.activeAlerts.length : 0),
        activeAlerts: ride.activeAlerts || [],
        plannedRoute: ride.plannedRoute || (ride.planned_polyline ? { polyline: ride.planned_polyline } : null),
        riskScore: ride.risk_score || 0,
      }
    })

    if (filterCity === 'all') {
      return list
    }

    if (!filterCity) {
      return list.filter((driver) => {
        const hasLiveLoc = driver.location?.lat != null && driver.location?.lng != null &&
          isWithinOperationalRegion(driver.location.lat, driver.location.lng, opLat, opLng, opRadius)
        const hasOriginLoc = driver.origin?.lat != null && driver.origin?.lng != null &&
          isWithinOperationalRegion(driver.origin.lat, driver.origin.lng, opLat, opLng, opRadius)
        const hasDestLoc = driver.destination?.lat != null && driver.destination?.lng != null &&
          isWithinOperationalRegion(driver.destination.lat, driver.destination.lng, opLat, opLng, opRadius)
        return hasLiveLoc || hasOriginLoc || hasDestLoc
      })
    }

    const c = filterCity.toLowerCase()
    return list.filter((driver) => {
      return (
        (driver.city && driver.city.toLowerCase().includes(c)) ||
        (driver.origin?.address && driver.origin.address.toLowerCase().includes(c)) ||
        (driver.destination?.address && driver.destination.address.toLowerCase().includes(c))
      )
    })
  }, [liveRides, driverLocations, telemetryUpdates, filterCity, opLat, opLng, opRadius])

  const activeDriverIds = useMemo(
    () => new Set(driversWithLocation.map((driver) => String(driver.driverId)).filter(Boolean)),
    [driversWithLocation]
  )

  const nearbyDriverMarkers = useMemo(() => nearbyDrivers
    .filter((driver) => {
      if (driver?.id == null || activeDriverIds.has(String(driver.id))) return false
      const dLat = driver.location?.lat ?? driver.lat
      const dLng = driver.location?.lng ?? driver.lng
      if (filterCity === 'all') return true
      if (!filterCity && dLat != null && dLng != null) {
        return isWithinOperationalRegion(dLat, dLng, opLat, opLng, opRadius)
      }
      return true
    })
    .map((driver) => ({ ...driver, id: `nearby-${driver.id}`, driverId: driver.id, status: 'available' })),
    [nearbyDrivers, activeDriverIds, filterCity, opLat, opLng, opRadius]
  )

  const mapDrivers = useMemo(
    () => [...driversWithLocation, ...nearbyDriverMarkers],
    [driversWithLocation, nearbyDriverMarkers]
  )

  const nearbyGenderCounts = useMemo(() => ({
    male: nearbyDrivers.filter((driver) => driver.gender?.toLowerCase() === 'male').length,
    female: nearbyDrivers.filter((driver) => driver.gender?.toLowerCase() === 'female').length,
    other: nearbyDrivers.filter((driver) => !['male', 'female'].includes(driver.gender?.toLowerCase())).length,
  }), [nearbyDrivers])

  const sosActiveRides = useMemo(() =>
    liveRides.filter(r => r.hasActiveSos && !dismissedSos.has(r.id)),
    [liveRides, dismissedSos]
  )

  // Filter & Search
  const filteredDrivers = useMemo(() => {
    let result = [...driversWithLocation]
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(d =>
        d.rideNumber?.toLowerCase().includes(q) ||
        d.name?.toLowerCase().includes(q) ||
        d.customer?.name?.toLowerCase().includes(q) ||
        d.customer?.phone?.includes(q) ||
        d.vehicle?.plateNumber?.toLowerCase().includes(q) ||
        d.origin?.address?.toLowerCase().includes(q) ||
        d.destination?.address?.toLowerCase().includes(q)
      )
    }
    if (filterDriverGender) result = result.filter(d => (d.gender || '').toLowerCase() === filterDriverGender)
    if (filterCustomerGender) result = result.filter(d => (d.customer?.gender || '').toLowerCase() === filterCustomerGender)
    if (filterStatus) result = result.filter(d => d.status === filterStatus)
    if (filterPayment) result = result.filter(d => d.paymentMethod === filterPayment)
    if (filterVehicle) result = result.filter(d => d.vehicle?.vehicleType === filterVehicle)

    // Preset Operational Filters
    if (presetFilter === 'active') {
      result = result.filter(d => ['driver_assigned', 'driver_arriving', 'arrived_pickup', 'waiting_for_otp', 'accepted', 'in_progress'].includes(d.status))
    } else if (presetFilter === 'delayed') {
      result = result.filter(d => d.health?.signals?.some(s => s.type === 'eta_delay') || (d.driverEta?.minutes && d.driverEta.minutes > 20))
    } else if (presetFilter === 'deviation') {
      result = result.filter(d => d.health?.signals?.some(s => s.type === 'route_deviation'))
    } else if (presetFilter === 'gps_issue') {
      result = result.filter(d => d.isStale || d.health?.signals?.some(s => s.type === 'gps_issue'))
    } else if (presetFilter === 'sos') {
      result = result.filter(d => d.hasActiveSos)
    } else if (presetFilter === 'critical') {
      result = result.filter(d => d.health?.status === 'Critical' || d.hasActiveSos)
    }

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

  // Ride Selection handler
  const handleSelectRide = useCallback(async (ride) => {
    if (!ride.rideId) {
      setSelectedDriverId(ride.id)
      showToast(`${ride.name || 'Driver'} is available ${ride.distanceKm != null ? `${ride.distanceKm} km from the hub` : 'near the hub'}`, 'info')
      return
    }
    setSelectedRide(ride)
    setSelectedDriverId(ride.id)
    setSideTab('details')
    subscribeToRide(ride.rideId)
    setContextMenu(null)

    if (ride.origin?.lat && ride.destination?.lat) {
      setOrigin(ride.origin)
      setDestination(ride.destination)
      const r = await getRoute(ride.origin.lat, ride.origin.lng, ride.destination.lat, ride.destination.lng)
      setRouteData(r?.routes || null)
      if (r?.status === 'OK') {
        setRouteSummary({
          distanceKm: r.distanceKm,
          durationMinutes: r.durationMinutes,
          durationText: r.durationText,
          source: r.source,
        })
      } else {
        setRouteSummary(null)
      }
    } else {
      setRouteSummary(null)
    }

    // Fetch authoritative operational details from /v1/rides/:rideId
    try {
      const { data: v1Res } = await api.get(`/v1/rides/${ride.rideId}`)
      if (v1Res.success && v1Res.data) {
        setSelectedRideDetail(v1Res.data)
        if (v1Res.data.timeline) setSelectedTimeline(v1Res.data.timeline)
        if (v1Res.data.plannedRoute?.polyline && !routeData) {
          setRouteData([{ overview_polyline: { points: v1Res.data.plannedRoute.polyline } }])
        }
      } else {
        const [detail, timeline] = await Promise.all([
          fetchRideById(ride.rideId),
          fetchRideTimeline(ride.rideId),
        ])
        setSelectedRideDetail(detail)
        setSelectedTimeline(timeline?.timeline || [])
      }
    } catch {
      const [detail, timeline] = await Promise.all([
        fetchRideById(ride.rideId),
        fetchRideTimeline(ride.rideId),
      ])
      setSelectedRideDetail(detail)
      setSelectedTimeline(timeline?.timeline || [])
    }

    if (!telemetryUpdates.get(ride.id)) {
      try {
        const tele = await fetchDriverTelemetry(ride.id)
        if (tele) {
          setSelectedRide(prev => prev ? { ...prev, telemetry: tele } : prev)
        }
      } catch {}
    }
  }, [subscribeToRide, getRoute, fetchRideById, fetchRideTimeline, fetchDriverTelemetry, telemetryUpdates, routeData])

  // Auto-select ride if rideId query parameter is present in URL
  const initialRideId = searchParams.get('rideId')
  useEffect(() => {
    if (initialRideId && driversWithLocation.length > 0 && !selectedRide) {
      const matched = driversWithLocation.find(d => String(d.rideId) === String(initialRideId) || String(d.rideNumber) === String(initialRideId))
      if (matched) {
        handleSelectRide(matched)
      }
    }
  }, [initialRideId, driversWithLocation, selectedRide, handleSelectRide])

  // Real-time telemetry sync for selected driver
  useEffect(() => {
    const driverId = selectedRide?.driverId || (typeof selectedDriverId === 'number' ? selectedDriverId : null)
    if (driverId && selectedRide) {
      const loc = driverLocations.get(driverId)
      const tele = telemetryUpdates.get(driverId)
      if (loc || tele) {
        let freshLoc = null
        if (loc?.lat != null && loc?.lng != null) {
          const ageSec = loc.timestamp ? (Date.now() - new Date(loc.timestamp).getTime()) / 1000 : Infinity
          const distToPickup = selectedRide.origin?.lat && selectedRide.origin?.lng
            ? haversineKm(Number(selectedRide.origin.lat), Number(selectedRide.origin.lng), Number(loc.lat), Number(loc.lng))
            : 0
          if (ageSec <= 120 && distToPickup <= 65) {
            freshLoc = loc
          }
        }
        setSelectedRide(prev => prev ? {
          ...prev,
          location: freshLoc || (freshLoc === null ? null : prev.location),
          isStale: !freshLoc,
          lastLocation: loc ? { lat: Number(loc.lat), lng: Number(loc.lng), timestamp: loc.timestamp } : prev.lastLocation,
          telemetry: tele || prev.telemetry
        } : prev)
      }
    }
  }, [selectedDriverId, selectedRide?.driverId, driverLocations, telemetryUpdates])

  // Trip progress tracking
  useEffect(() => {
    if (selectedRide && origin && destination && routeData?.[0]) {
      const loc = selectedRide.location
      if (loc?.lat && loc?.lng && !selectedRide.isStale) {
        const distFromOrigin = haversineKm(origin.lat, origin.lng, loc.lat, loc.lng)
        const totalDist = routeData[0].distance?.value ? routeData[0].distance.value / 1000 : null
        if (totalDist) {
          const pct = Math.min(distFromOrigin / totalDist, 1)
          setRouteProgress({ completed: pct, remaining: 1 - pct })
        }
      } else {
        setRouteProgress({ completed: null, remaining: null })
      }
    }
  }, [selectedRide, origin, destination, routeData])

  // ─── Map Center Resolution Hierarchy ──────────────────────────────────────
  // 1. Selected ride pickup or driver location (only if not stale)
  // 2. Configured Operational Hub Location from Settings
  // 3. Active ride / live driver coordinates (only when no hub is configured)
  const mapCenter = useMemo(() => {
    if (selectedRide?.location?.lat != null && selectedRide?.location?.lng != null && !selectedRide.isStale) {
      return { lat: Number(selectedRide.location.lat), lng: Number(selectedRide.location.lng) };
    }
    if (origin?.lat != null && origin?.lng != null) {
      return { lat: Number(origin.lat), lng: Number(origin.lng) };
    }
    if (opLat != null && opLng != null && !isNaN(Number(opLat)) && !isNaN(Number(opLng))) {
      return { lat: Number(opLat), lng: Number(opLng) };
    }
    const firstWithLoc = driversWithLocation.find(d => d.location?.lat != null && d.location?.lng != null && !d.isStale);
    if (firstWithLoc?.location) {
      return { lat: Number(firstWithLoc.location.lat), lng: Number(firstWithLoc.location.lng) };
    }
    return { lat: DEFAULT_OPERATIONAL_REGION.latitude, lng: DEFAULT_OPERATIONAL_REGION.longitude };
  }, [selectedRide, origin, opLat, opLng, driversWithLocation]);

  // Action handlers
  const handleTriggerSos = useCallback(async (ride) => {
    setTriggeringSos(true)
    try {
      await api.post(`/rides/${ride.rideId}/sos`, {
        reason: 'Emergency triggered from operations control center',
        lat: ride.location?.lat || ride.origin?.lat,
        lng: ride.location?.lng || ride.origin?.lng,
        address: ride.origin?.address,
      })
      showToast('SOS emergency triggered', 'success')
      refreshAllData()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to trigger SOS', 'error')
    } finally { setTriggeringSos(false) }
  }, [refreshAllData])

  const handleResolveSos = useCallback(async (sosId, notes) => {
    try {
      const { data } = await api.post(`/sos/${sosId}/resolve`, {
        resolution: 'Resolved by operations supervisor',
        notes: notes || 'Admin resolved SOS from Live Rides control center',
      })
      if (data?.success) {
        showToast('SOS alert resolved', 'success')
        refreshAllData()
      } else {
        showToast(data?.message || 'Failed to resolve SOS', 'error')
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to resolve SOS', 'error')
    }
  }, [refreshAllData])

  const handleAcknowledgeAlert = useCallback(async (alertId) => {
    try {
      const { data } = await api.post(`/v1/alerts/${alertId}/acknowledge`)
      if (data?.success) {
        showToast('Alert acknowledged', 'success')
        if (selectedRide?.rideId) {
          const { data: v1Res } = await api.get(`/v1/rides/${selectedRide.rideId}`)
          if (v1Res?.success) setSelectedRideDetail(v1Res.data)
        }
        refreshAllData()
      } else {
        showToast(data?.message || 'Failed to acknowledge alert', 'error')
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to acknowledge alert', 'error')
    }
  }, [selectedRide, refreshAllData])

  const handleResolveAlert = useCallback(async (alertId, resolutionNote) => {
    try {
      const { data } = await api.post(`/v1/alerts/${alertId}/resolve`, {
        resolutionNote: resolutionNote || 'Resolved by operations supervisor from Live Rides control center',
      })
      if (data?.success) {
        showToast('Alert resolved and logged in audit history', 'success')
        if (selectedRide?.rideId) {
          const { data: v1Res } = await api.get(`/v1/rides/${selectedRide.rideId}`)
          if (v1Res?.success) setSelectedRideDetail(v1Res.data)
        }
        refreshAllData()
      } else {
        showToast(data?.message || 'Failed to resolve alert', 'error')
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to resolve alert', 'error')
    }
  }, [selectedRide, refreshAllData])

  const handleNotifySafetyTeam = useCallback(async (ride) => {
    try {
      await api.post(`/rides/${ride.rideId}/sos`, {
        reason: 'Safety emergency dispatched by operations supervisor',
        lat: ride.location?.lat,
        lng: ride.location?.lng,
        address: ride.origin?.address,
      })
      showToast('Incident response team notified', 'success')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed', 'error')
    }
  }, [])

  const handleNotifyPolice = useCallback(async (ride) => {
    try {
      await api.post(`/rides/${ride.rideId}/sos`, {
        reason: 'Police emergency escalated from control center',
        lat: ride.location?.lat,
        lng: ride.location?.lng,
        address: ride.origin?.address,
      })
      showToast('Police control dispatch recorded', 'success')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed', 'error')
    }
  }, [])

  const handleCancelRide = useCallback(async (rideId, reason) => {
    if (!window.confirm('Cancel this ride from operations control?')) return
    try {
      await api.post(`/rides/${rideId}/cancel`, { reason: reason || 'Admin cancelled from control center', cancelledBy: 'admin' })
      showToast('Ride cancelled', 'success')
      setSelectedRide(null)
      setSelectedDriverId(null)
      setOrigin(null)
      setDestination(null)
      setRouteData(null)
      setSideTab('fleet')
      refreshAllData()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed', 'error')
    }
  }, [refreshAllData])

  // Counts & Stats
  const assignedFleetCount = useMemo(() => driversWithLocation.filter(d => d.driverId).length, [driversWithLocation])
  const searchingRequestsCount = useMemo(() => driversWithLocation.filter(d => !d.driverId || d.status === 'searching' || d.status === 'requested').length, [driversWithLocation])
  const totalDriversOnline = useMemo(() => mapDrivers.filter(d => d.driverId).length, [mapDrivers])

  return (
    <main className="h-full flex flex-col overflow-hidden bg-surface-container-lowest dark:bg-gray-950 font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-[13.5px] font-semibold transition-all flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-error text-white' : 'bg-emerald-600 text-white'
        }`}>
          <Icon name={toast.type === 'error' ? 'error' : 'check_circle'} size={18} />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* ── 1. Critical SOS Emergency Bar (if any emergency active) ──────── */}
      {sosActiveRides.length > 0 && (
        <aside aria-label="Critical SOS Alerts" className="shrink-0 z-40 bg-gradient-to-r from-red-600 via-rose-600 to-red-600 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-3 shadow-md border-b border-red-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
            </span>
            <Icon name="warning" className="text-[20px] shrink-0 text-white" />
            <span className="font-bold text-xs uppercase tracking-wider">
              CRITICAL SOS INCIDENT: {sosActiveRides.length} Active Alert{sosActiveRides.length > 1 ? 's' : ''}
            </span>
            <div className="hidden md:flex items-center gap-1.5 ml-2">
              {sosActiveRides.map(r => (
                <button
                  key={r.id}
                  onClick={() => {
                    const d = driversWithLocation.find(d => d.rideId === r.id)
                    if (d) handleSelectRide(d)
                  }}
                  className="px-2 py-0.5 bg-black/25 hover:bg-black/40 text-white rounded text-[11px] font-mono font-bold transition-colors border border-white/30"
                >
                  #{r.rideNumber}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const firstSos = sosActiveRides[0]
                const d = driversWithLocation.find(d => d.rideId === firstSos.id)
                if (d) handleSelectRide(d)
              }}
              className="px-3 py-1 bg-white text-red-700 font-bold rounded-lg text-xs hover:bg-red-50 transition-colors shadow-xs flex items-center gap-1.5"
            >
              <Icon name="visibility" size={14} />
              Inspect Incident
            </button>
            <button
              onClick={() => {
                setDismissedSos(prev => new Set([...prev, ...sosActiveRides.map(r => r.id)]))
                stopSosAlarm()
              }}
              className="px-2.5 py-1 bg-black/25 hover:bg-black/40 text-white rounded-lg text-xs font-semibold transition-colors border border-white/20"
            >
              Dismiss
            </button>
          </div>
        </aside>
      )}

      {/* ── 2. Operations Control Center Header ──────────────────────────── */}
      <header className="shrink-0 z-30 bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-outline-variant/60 shadow-xs">
        <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Title & Subtitle */}
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base sm:text-lg font-bold text-on-surface tracking-tight">
                  Live Rides
                </h1>
                {/* LIVE Connection Badge */}
                <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  connected
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  <span>{connected ? 'LIVE' : 'OFFLINE'}</span>
                </div>
              </div>
              <p className="text-xs text-secondary mt-0.5">
                Monitor active rides, drivers and routes in real time
              </p>
            </div>
          </div>

          {/* Operational Region & Metrics Bar */}
          <div className="flex items-center flex-wrap gap-2.5">
            {/* Operational Region Badge */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/70 shrink-0">
              <Icon name="location_on" className="text-[17px] text-primary shrink-0" />
              <div className="flex flex-col">
                <span className="text-[9px] uppercase tracking-wider text-secondary font-semibold leading-tight">
                  Operational Region
                </span>
                <span className="text-xs font-bold text-on-surface leading-tight flex items-center gap-1">
                  {displayCity}
                  <span className="font-mono text-[10px] text-secondary font-normal">
                    ({Number(opLat).toFixed(2)}, {Number(opLng).toFixed(2)})
                  </span>
                </span>
              </div>
            </div>

            {/* KPI Chips */}
            <div className="hidden sm:flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface-container-low/60 border border-outline-variant/60" title="Active Rides">
                <Icon name="local_taxi" className="text-[15px] text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-on-surface tabular-nums">{driversWithLocation.length}</span>
                <span className="text-[10px] text-secondary uppercase font-semibold">Active</span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface-container-low/60 border border-outline-variant/60" title="Fleet on Duty">
                <Icon name="directions_car" className="text-[15px] text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold text-on-surface tabular-nums">{assignedFleetCount}</span>
                <span className="text-[10px] text-secondary uppercase font-semibold">On Duty</span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface-container-low/60 border border-outline-variant/60" title="Online Drivers">
                <Icon name="person" className="text-[15px] text-purple-600 dark:text-purple-400" />
                <span className="text-xs font-bold text-on-surface tabular-nums">{totalDriversOnline}</span>
                <span className="text-[10px] text-secondary uppercase font-semibold">Online</span>
              </div>
            </div>

            {/* Refresh Control */}
            <div className="flex items-center gap-1.5 pl-1">
              <span className="text-[11px] text-secondary tabular-nums hidden md:inline">
                {formatTime(lastRefreshedAt)}
              </span>
              <button
                type="button"
                onClick={refreshAllData}
                disabled={loading}
                className="p-1.5 rounded-xl border border-outline-variant hover:border-primary/40 bg-surface hover:bg-surface-container-low text-secondary hover:text-on-surface transition-all"
                title="Refresh live fleet telemetry"
              >
                <Icon name="refresh" className={`text-[17px] ${loading ? 'animate-spin text-primary' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ── 3. Main Split Content Area ───────────────────────────────────── */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 p-3 sm:p-4 gap-3 sm:gap-4 overflow-hidden">
        {/* ══════════ LEFT PANE: PRIMARY MAP VIEW ══════════ */}
        <section
          aria-label="Live Fleet Map"
          className="flex-1 min-w-0 h-[48vh] lg:h-full relative rounded-2xl overflow-hidden border border-outline-variant/80 shadow-sm bg-surface"
        >
          {/* Google Map Canvas */}
          <MapView
            center={mapCenter}
            zoom={selectedRide ? 14 : 12}
            drivers={mapDrivers}
            selectedDriverId={selectedDriverId}
            route={routeData}
            origin={origin}
            destination={destination}
            mapType={mapType}
            showTraffic={showTraffic}
            onDriverClick={(d) => handleSelectRide(d)}
            onSosClick={(ride) => handleTriggerSos(ride)}
            operationalLocation={operationalLocation}
            showOperationalMarker={true}
            fitToMarkers={Boolean(selectedRide || origin || destination)}
            style={{ width: '100%', height: '100%' }}
          />

          {/* Floating Operational Region Tag (Top-Left of Map) */}
          <div className="absolute top-3 left-3 z-10">
            <div className="px-3 py-1.5 rounded-xl bg-surface/90 dark:bg-gray-900/90 backdrop-blur-md border border-outline-variant/70 shadow-sm flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="font-semibold text-on-surface">
                Operational Region: {displayCity}
              </span>
              <span className="text-[10px] font-mono text-secondary">
                {Number(opLat).toFixed(3)}, {Number(opLng).toFixed(3)}
              </span>
            </div>
          </div>

          <div className="absolute top-14 left-3 z-10 max-w-[calc(100%-6rem)]">
            <div className="rounded-xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md border border-outline-variant/70 shadow-sm px-3 py-2">
              <div className="flex items-center gap-2 text-[11px]">
                <Icon name="near_me" className="text-[15px] text-emerald-600 shrink-0" />
                <span className="font-semibold text-on-surface">Available near hub</span>
                <span className="text-secondary">within {nearbyRadiusKm} km</span>
                {nearbyLoading ? <span className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" /> : <span className="font-bold text-emerald-700 dark:text-emerald-400">{nearbyDrivers.length}</span>}
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold">♂ {nearbyGenderCounts.male} male</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-pink-500/10 text-pink-700 dark:text-pink-300 font-semibold">♀ {nearbyGenderCounts.female} female</span>
                {nearbyGenderCounts.other > 0 && <span className="text-secondary">{nearbyGenderCounts.other} other</span>}
              </div>
            </div>
          </div>

          {/* Floating Map Controls (Top-Right of Map) */}
          <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setMapType(mapType === 'roadmap' ? 'satellite' : 'roadmap')}
              className="w-9 h-9 bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md rounded-xl shadow-md flex items-center justify-center hover:bg-surface-container text-secondary hover:text-on-surface transition-colors border border-outline-variant"
              title={mapType === 'roadmap' ? 'Switch to Satellite Map' : 'Switch to Roadmap'}
            >
              <Icon name={mapType === 'roadmap' ? 'satellite' : 'map'} className="text-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setShowTraffic(!showTraffic)}
              className={`w-9 h-9 bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md rounded-xl shadow-md flex items-center justify-center transition-colors border border-outline-variant ${
                showTraffic ? 'text-primary ring-2 ring-primary/30' : 'text-secondary hover:text-on-surface'
              }`}
              title="Toggle Live Traffic Layer"
            >
              <Icon name="traffic" className="text-[18px]" />
            </button>

            {/* Quick Center on Operational Hub */}
            <button
              type="button"
              onClick={() => {
                setSelectedRide(null)
                setSelectedDriverId(null)
                setOrigin(null)
                setDestination(null)
                setRouteData(null)
                showToast(`Centered on ${displayCity || 'Operational Hub'}`, 'info')
              }}
              className="w-9 h-9 bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md rounded-xl shadow-md flex items-center justify-center hover:bg-surface-container text-primary transition-colors border border-outline-variant"
              title="Center Map on Configured Operational Hub"
            >
              <Icon name="business" className="text-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setShowLegend(!showLegend)}
              className={`w-9 h-9 bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md rounded-xl shadow-md flex items-center justify-center transition-colors border border-outline-variant ${
                showLegend ? 'text-primary ring-2 ring-primary/30' : 'text-secondary hover:text-on-surface'
              }`}
              title="Toggle Map Legend"
            >
              <Icon name="info" className="text-[18px]" />
            </button>

            {(origin || destination || routeData) && (
              <button
                type="button"
                onClick={() => {
                  setOrigin(null)
                  setDestination(null)
                  setRouteData(null)
                }}
                className="w-9 h-9 bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md rounded-xl shadow-md flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 transition-colors border border-outline-variant"
                title="Clear Active Route Polyline"
              >
                <Icon name="clear_all" className="text-[18px]" />
              </button>
            )}
          </div>

          {/* Map Legend Overlay */}
          {showLegend && (
            <div className="absolute bottom-4 left-4 z-10 max-w-xs p-3 rounded-2xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md border border-outline-variant/80 shadow-lg text-xs space-y-2 animate-fade-in">
              <div className="flex items-center justify-between pb-1 border-b border-outline-variant/60">
                <span className="font-semibold text-on-surface text-[11px] uppercase tracking-wider">Fleet Legend</span>
                <button onClick={() => setShowLegend(false)} className="text-secondary hover:text-on-surface">
                  <Icon name="close" size={14} />
                </button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-secondary">Driver En Route / In Progress</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-blue-600 shrink-0" />
                  <span className="text-secondary">Available male driver near hub</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-pink-600 shrink-0" />
                  <span className="text-secondary">Available female driver near hub</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-secondary">Assigned / Searching Match</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-rose-500 shrink-0 animate-pulse" />
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">Active SOS Emergency Alert</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-primary shrink-0" />
                  <span className="text-secondary">🏢 Configured Operational Hub Base</span>
                </div>
              </div>
            </div>
          )}

          {/* Calm Empty State Overlay when no rides are active */}
          {mapDrivers.length === 0 && !loading && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 max-w-md w-[calc(100%-2rem)] p-4 rounded-2xl bg-surface/95 dark:bg-gray-900/95 backdrop-blur-md border border-outline-variant shadow-xl text-center">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2 border border-primary/20">
                <Icon name="explore" size={20} />
              </div>
              <h4 className="font-semibold text-on-surface text-body-sm">
                No active drivers in {displayCity}
              </h4>
              <p className="text-xs text-secondary mt-1 leading-relaxed">
                The operations map is centered on {displayAddress}. Drivers will appear here when active within {nearbyRadiusKm} km of the operational center.
              </p>
            </div>
          )}
        </section>

        {/* ══════════ RIGHT PANE: OPERATIONS CONTROL PANEL ══════════ */}
        <section
          aria-label="Active Operations Panel"
          className="w-full lg:w-[420px] xl:w-[460px] shrink-0 h-[48vh] lg:h-full flex flex-col rounded-2xl border border-outline-variant/80 shadow-sm bg-surface overflow-hidden"
        >
          {/* Tab Navigation: Fleet List vs Selected Ride */}
          <div className="p-3 border-b border-outline-variant/60 bg-surface-container-low/30 shrink-0 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-surface-container-low/80 rounded-xl border border-outline-variant/60 flex-1">
              <button
                type="button"
                onClick={() => setSideTab('fleet')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  sideTab === 'fleet'
                    ? 'bg-surface text-on-surface shadow-xs'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="local_taxi" size={16} />
                <span>Active Fleet ({filteredDrivers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('details')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  sideTab === 'details'
                    ? 'bg-surface text-on-surface shadow-xs'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <Icon name="info" size={16} />
                <span>Ride Details {selectedRide ? `(#${selectedRide.rideNumber})` : ''}</span>
              </button>
            </div>
          </div>

          {/* ────────── TAB CONTENT 1: ACTIVE FLEET LIST ────────── */}
          {sideTab === 'fleet' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Search & Filter Bar */}
              <div className="p-3 border-b border-outline-variant/60 space-y-2 shrink-0">
                <div className="relative">
                  <Icon name="search" className="absolute left-3 top-2.5 text-[16px] text-secondary" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ride #, driver, customer, plate..."
                    className="app-input w-full pl-9 pr-8 text-xs"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-secondary hover:text-on-surface text-sm font-bold"
                    >
                      ×
                    </button>
                  )}
                </div>

                {/* Operational Preset Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-semibold" style={{ scrollbarWidth: 'none' }}>
                  {[
                    { id: 'all', label: 'All', icon: 'apps' },
                    { id: 'active', label: 'Active Rides', icon: 'play_circle' },
                    { id: 'delayed', label: 'Delayed', icon: 'schedule' },
                    { id: 'deviation', label: 'Deviation', icon: 'alt_route' },
                    { id: 'gps_issue', label: 'GPS Issue', icon: 'gps_off' },
                    { id: 'sos', label: 'SOS', icon: 'emergency' },
                    { id: 'critical', label: 'Critical', icon: 'warning' },
                  ].map((preset) => {
                    const isSelected = presetFilter === preset.id
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setPresetFilter(preset.id)}
                        className={`px-2 py-1 rounded-lg shrink-0 inline-flex items-center gap-1 transition-all ${
                          isSelected
                            ? 'brand-gradient text-white shadow-soft font-bold'
                            : 'bg-surface-container-low hover:bg-surface-container text-secondary hover:text-on-surface border border-outline-variant/50'
                        }`}
                      >
                        <Icon name={preset.icon} size={13} />
                        <span>{preset.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Filter Actions */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowFilters(!showFilters)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                      showFilters
                        ? 'bg-primary/10 text-primary border-primary/30'
                        : 'text-secondary hover:text-on-surface border-outline-variant/70'
                    }`}
                  >
                    <Icon name="tune" size={14} />
                    <span>Filters</span>
                  </button>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="app-input text-xs py-1 px-2.5 font-medium"
                  >
                    {SORT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>

                {/* Expandable Filter Menu */}
                {showFilters && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-outline-variant/60 animate-fade-in">
                    <select
                      value={filterCity}
                      onChange={(e) => setFilterCity(e.target.value)}
                      className="app-input text-xs"
                    >
                      <option value="">Hub ({displayCity})</option>
                      <option value="all">All Regions (Pan-India)</option>
                      <option value="delhi">Delhi NCR</option>
                      <option value="mumbai">Mumbai</option>
                      <option value="bengaluru">Bengaluru</option>
                      <option value="hyderabad">Hyderabad</option>
                      <option value="pune">Pune</option>
                      <option value="kolkata">Kolkata</option>
                      <option value="chennai">Chennai</option>
                    </select>

                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="app-input text-xs"
                    >
                      <option value="">All Statuses</option>
                      <option value="in_progress">In Progress</option>
                      <option value="driver_assigned">Driver Assigned</option>
                      <option value="driver_arriving">Driver Arriving</option>
                      <option value="arrived_pickup">At Pickup</option>
                      <option value="searching">Searching Match</option>
                    </select>

                    <select
                      value={filterVehicle}
                      onChange={(e) => setFilterVehicle(e.target.value)}
                      className="app-input text-xs"
                    >
                      <option value="">All Vehicles</option>
                      <option value="cab">Cab</option>
                      <option value="auto">Auto</option>
                      <option value="bike">Bike</option>
                      <option value="cab_xl">XL (SUV)</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Rides List */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5" style={{ scrollbarWidth: 'thin' }}>
                {loading && filteredDrivers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-2 text-secondary">
                    <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-semibold">Loading live rides...</span>
                  </div>
                ) : filteredDrivers.length === 0 ? (
                  <div className="text-center py-12 text-secondary space-y-2">
                    <Icon name="search_off" size={32} className="mx-auto text-secondary/60" />
                    <p className="text-xs font-semibold text-on-surface">
                      {filterCity === 'all'
                        ? 'No active rides across all regions'
                        : filterCity
                        ? `No active rides in ${filterCity.toUpperCase()}`
                        : `No active drivers in ${displayCity}`}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {searchQuery || filterStatus || filterVehicle || filterDriverGender
                        ? 'Adjust your search or filter options.'
                        : filterCity === 'all'
                        ? 'There are currently no active or searching rides.'
                        : filterCity
                        ? `No active rides found for "${filterCity}". Try selecting "All Regions" or your Operational Hub.`
                        : `No active rides in the ${displayCity} operational region. Select "All Regions" in Filters to view other areas.`}
                    </p>
                  </div>
                ) : (
                  filteredDrivers.map((ride) => {
                    const isSelected = selectedDriverId === ride.id
                    const genderViolation = checkGenderViolation(ride, ride.customer)
                    const stopDuration = getStopDuration(ride)
                    const isSearching = !ride.driverId || ride.status === 'searching' || ride.status === 'requested'

                    return (
                      <div
                        key={ride.rideId || ride.id}
                        onClick={() => handleSelectRide(ride)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2.5 ${
                          isSelected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary/30 shadow-xs'
                            : ride.hasActiveSos
                            ? 'border-red-500 bg-red-500/10 ring-1 ring-red-500/30'
                            : 'border-outline-variant/70 bg-surface hover:bg-surface-container-low/60 hover:border-outline-variant'
                        }`}
                      >
                        {/* Row 1: Ride ID + Badges + Status */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-xs font-bold text-on-surface">
                              #{ride.rideNumber}
                            </span>
                            {ride.rideType === 'female_safe' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20 shrink-0">
                                FEMALE SAFE
                              </span>
                            )}
                            {ride.hasActiveSos && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white animate-pulse shrink-0">
                                SOS ALERT
                              </span>
                            )}
                            {genderViolation && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white shrink-0">
                                GENDER MISMATCH
                              </span>
                            )}
                            {stopDuration && stopDuration > 600 && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white shrink-0">
                                STOPPED {Math.floor(stopDuration / 60)}m
                              </span>
                            )}
                          </div>

                          {/* Status badge */}
                          <div className="shrink-0">
                            {isSearching ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                                Searching
                              </span>
                            ) : (
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border uppercase ${STATUS_COLORS[ride.status] || 'bg-gray-100 text-gray-700'}`}>
                                {ride.status?.replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Row 1.5: AI Health & GPS Telemetry Pills */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {(() => {
                            const healthStatus = ride.health?.status || 'Healthy'
                            const hConfig = HEALTH_CONFIG[healthStatus] || HEALTH_CONFIG.Healthy
                            const gpsHealth = getGpsFreshness(ride.location?.timestamp || ride.lastLocation?.timestamp)
                            return (
                              <>
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${hConfig.badge}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${hConfig.dot}`} />
                                  {hConfig.label}
                                </span>
                                <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${gpsHealth.class}`}>
                                  {gpsHealth.label}
                                </span>
                                {ride.activeAlertCount > 0 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white animate-pulse">
                                    {ride.activeAlertCount} {ride.activeAlertCount === 1 ? 'Anomaly' : 'Anomalies'}
                                  </span>
                                )}
                              </>
                            )
                          })()}
                        </div>

                        {/* Row 2: Route Origin → Destination */}
                        <div className="space-y-1 p-2 rounded-lg bg-surface-container-low/40 border border-outline-variant/40 text-xs">
                          <div className="flex items-start gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                            <span className="font-medium text-on-surface line-clamp-1" title={ride.origin?.address}>
                              {ride.origin?.address || 'Pickup origin'}
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            <span className="w-2 h-2 rounded-full bg-rose-500 mt-1 shrink-0" />
                            <span className="font-medium text-on-surface line-clamp-1" title={ride.destination?.address}>
                              {ride.destination?.address || 'Drop destination'}
                            </span>
                          </div>
                        </div>

                        {/* Row 3: Driver, Customer & Telemetry summary */}
                        <div className="flex items-center justify-between text-xs pt-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">
                              {ride.name?.charAt(0) || 'D'}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-on-surface truncate text-xs">{ride.name}</p>
                              <p className="text-[10px] text-secondary truncate">
                                {ride.vehicle?.vehicleType} • {ride.vehicle?.plateNumber}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-bold font-mono text-on-surface text-xs">
                              ₹{Number(ride.fareFinal || ride.fareEstimate || 0).toFixed(0)}
                            </p>
                            <p className="text-[10px] text-secondary font-mono">
                              {ride.location?.speed != null && ride.location.speed > 0
                                ? `${Math.round(ride.location.speed)} km/h`
                                : ride.etaMinutes != null
                                ? `ETA ${ride.etaMinutes}m`
                                : timeAgo(ride.requestedAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}

          {/* ────────── TAB CONTENT 2: SELECTED RIDE DETAILS ────────── */}
          {sideTab === 'details' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4" style={{ scrollbarWidth: 'thin' }}>
              {selectedRide ? (
                <>
                  {/* Selected Ride Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSideTab('fleet')}
                          className="p-1 rounded-lg hover:bg-surface-container text-secondary hover:text-on-surface transition-colors"
                          title="Back to fleet list"
                        >
                          <Icon name="arrow_back" size={16} />
                        </button>
                        <h3 className="font-bold text-base text-on-surface font-mono">
                          #{selectedRide.rideNumber}
                        </h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${STATUS_COLORS[selectedRide.status] || 'bg-gray-100 text-gray-700'}`}>
                          {selectedRide.status?.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-secondary mt-0.5 ml-7">
                        Requested {timeAgo(selectedRide.requestedAt)} • {selectedRide.paymentMethod?.toUpperCase() || 'CASH'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRide(null)
                        setSelectedDriverId(null)
                        setOrigin(null)
                        setDestination(null)
                        setRouteData(null)
                        setSideTab('fleet')
                      }}
                      className="p-1.5 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>

                  {/* ── AI Ride Health & Anomaly Diagnostics ── */}
                  {(() => {
                    const healthData = selectedRideDetail?.health || selectedRide.health || { status: 'Healthy', signals: [] }
                    const hConfig = HEALTH_CONFIG[healthData.status] || HEALTH_CONFIG.Healthy
                    const alertsList = selectedRideDetail?.activeAlerts || selectedRide.activeAlerts || []

                    return (
                      <div className="p-3.5 rounded-xl border border-outline-variant/70 bg-surface space-y-3 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-secondary uppercase tracking-wider flex items-center gap-1.5">
                            <Icon name="psychology" size={14} className="text-primary" />
                            AI Ride Health & Telemetry
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${hConfig.badge}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${hConfig.dot}`} />
                            {hConfig.label}
                          </span>
                        </div>

                        {/* Contributing Signals */}
                        {healthData.signals && healthData.signals.length > 0 ? (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-[10px] font-semibold text-secondary uppercase tracking-wider">Contributing Signals:</p>
                            <div className="space-y-1">
                              {healthData.signals.map((sig, idx) => (
                                <div key={idx} className="flex items-start gap-2 p-2 rounded-lg bg-surface-container-low/60 border border-outline-variant/40 text-xs">
                                  <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${sig.severity === 'critical' ? 'bg-red-500 animate-pulse' : sig.severity === 'high' ? 'bg-orange-500' : 'bg-amber-500'}`} />
                                  <div className="min-w-0 flex-1">
                                    <span className="font-semibold text-on-surface">{sig.type?.replace(/_/g, ' ').toUpperCase()}: </span>
                                    <span className="text-secondary">{sig.description}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-secondary italic">
                            All telemetry within normal bounds. GPS tracking fresh and on route.
                          </p>
                        )}

                        {/* Active AI Alerts on Ride */}
                        {alertsList.length > 0 && (
                          <div className="pt-2 border-t border-outline-variant/40 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-1">
                                <Icon name="warning" size={13} />
                                Active Anomaly Alerts ({alertsList.length})
                              </span>
                            </div>

                            {alertsList.map((al) => (
                              <div key={al.id} className="p-3 rounded-xl border border-red-500/30 bg-red-500/5 text-xs space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-on-surface">{al.title || al.type?.replace(/_/g, ' ')}</span>
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white uppercase">
                                    {al.severity}
                                  </span>
                                </div>

                                <p className="text-secondary text-[11px] leading-relaxed">
                                  {al.explanation || al.description}
                                </p>

                                {al.recommended_action && (
                                  <div className="p-2 rounded-lg bg-primary/5 border border-primary/20 text-[11px]">
                                    <span className="font-bold text-primary">Advisory Action: </span>
                                    <span className="text-on-surface">{al.recommended_action}</span>
                                  </div>
                                )}

                                <div className="flex items-center justify-end gap-2 pt-1 border-t border-red-500/20">
                                  {al.status === 'active' && (
                                    <button
                                      type="button"
                                      onClick={() => handleAcknowledgeAlert(al.id)}
                                      className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                                    >
                                      Acknowledge
                                    </button>
                                  )}
                                  {al.status !== 'resolved' && (
                                    <button
                                      type="button"
                                      onClick={() => handleResolveAlert(al.id)}
                                      className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                                    >
                                      Resolve Alert
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {/* ── Section 10: Route Stepper (Pickup ↓ Driver ↓ Destination) ── */}
                  <div className="p-3.5 rounded-xl border border-outline-variant/60 bg-surface-container-low/40 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-secondary uppercase tracking-wider">
                      <span>Trip Route Tracking</span>
                      {routeProgress.completed != null && (
                        <span className="text-primary font-mono font-bold">
                          {Math.round(routeProgress.completed * 100)}% Completed
                        </span>
                      )}
                    </div>

                    <div className="relative pl-6 space-y-3.5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gradient-to-b before:from-emerald-500 before:via-blue-500 before:to-rose-500">
                      {/* 1. Pickup Origin */}
                      <div className="relative">
                        <span className="absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
                        <div>
                          <div className="flex items-center justify-between">
                            <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Pickup</p>
                            <span className="text-[10px] text-secondary font-mono">{timeAgo(selectedRide.requestedAt)}</span>
                          </div>
                          <p className="text-xs font-semibold text-on-surface mt-0.5 leading-snug">
                            {selectedRide.origin?.address || 'Pickup origin location'}
                          </p>
                          {selectedRide.origin?.lat && (
                            <p className="text-[10px] font-mono text-secondary mt-0.5">
                              {Number(selectedRide.origin.lat).toFixed(4)}, {Number(selectedRide.origin.lng).toFixed(4)}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 2. Driver Position (Fresh vs Stale) */}
                      {(() => {
                        const isFresh = selectedRide.location?.lat != null &&
                          selectedRide.location?.lng != null &&
                          !selectedRide.isStale &&
                          !selectedRide.driver?.isStale &&
                          selectedRide.locationStatus === 'fresh';

                        const lastGps = selectedRide.lastLocation || selectedRide.driver?.lastLocation;
                        const lastGpsLat = lastGps?.latitude ?? lastGps?.lat;
                        const lastGpsLng = lastGps?.longitude ?? lastGps?.lng;
                        const lastGpsTs = lastGps?.timestamp;
                        const lastUpdateText = lastGpsTs ? timeAgo(lastGpsTs) : 'unavailable';

                        return (
                          <div className="relative">
                            <span className={`absolute -left-6 top-0.5 w-3 h-3 rounded-full ${isFresh ? 'bg-blue-500 ring-4 ring-blue-500/20 animate-pulse' : 'bg-amber-500 ring-4 ring-amber-500/20'}`} />
                            <div className={`p-2.5 rounded-lg bg-surface border ${isFresh ? 'border-blue-500/20 shadow-xs' : 'border-amber-500/30 bg-amber-500/5'}`}>
                              <div className="flex items-center justify-between">
                                <p className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${isFresh ? 'text-blue-700 dark:text-blue-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                  <Icon name={isFresh ? 'navigation' : 'warning'} className="text-[14px]" />
                                  {isFresh ? 'Current Driver Position' : 'Driver Position'}
                                </p>
                                {isFresh && selectedRide.location?.speed != null && (
                                  <span className="text-[10px] font-mono font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                                    {Math.round(selectedRide.location.speed)} km/h
                                  </span>
                                )}
                                {!isFresh && (
                                  <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 rounded flex items-center gap-1">
                                    <Icon name="history" size={12} />
                                    {lastUpdateText}
                                  </span>
                                )}
                              </div>

                              <div className="mt-1.5 space-y-1">
                                <p className="text-xs font-semibold text-on-surface">
                                  {selectedRide.name} ({selectedRide.vehicle?.plateNumber || 'Fleet Vehicle'})
                                </p>

                                {isFresh ? (
                                  <p className="text-[10px] font-mono text-secondary">
                                    GPS: {Number(selectedRide.location.lat).toFixed(6)}, {Number(selectedRide.location.lng).toFixed(6)}
                                    {selectedRide.location?.timestamp && ` • Updated: ${timeAgo(selectedRide.location.timestamp)}`}
                                  </p>
                                ) : (
                                  <div className="space-y-1 pt-0.5">
                                    <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                                      <Icon name="location_off" size={14} className="shrink-0" />
                                      <span>⚠ Driver location unavailable</span>
                                    </div>
                                    {lastGpsLat != null && lastGpsLng != null ? (
                                      <div className="text-[10px] font-mono text-secondary bg-surface-container-low/60 rounded p-1.5 border border-outline-variant/40 space-y-0.5">
                                        <div>Last GPS: {Number(lastGpsLat).toFixed(6)}, {Number(lastGpsLng).toFixed(6)}</div>
                                        <div>Last update: {lastUpdateText}</div>
                                        {selectedRide.driver?.suspiciousReason && (
                                          <div className="text-amber-600 dark:text-amber-400 text-[9px] font-sans font-medium mt-0.5">
                                            Notice: {selectedRide.driver.suspiciousReason}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-[10px] text-secondary">No telemetry data reported for this driver</p>
                                    )}
                                  </div>
                                )}

                                {/* Driver ETA (Driver → Pickup) */}
                                <div className="pt-1.5 border-t border-outline-variant/40 flex items-center justify-between text-[10px]">
                                  <span className="text-secondary font-medium">Driver ETA to Pickup:</span>
                                  <span className={`font-semibold font-mono ${isFresh ? 'text-primary' : 'text-amber-600 dark:text-amber-400'}`}>
                                    {isFresh && selectedRide.driverEta?.minutes != null
                                      ? `${selectedRide.driverEta.minutes} min`
                                      : 'Unavailable'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 3. Destination */}
                      <div className="relative">
                        <span className="absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-rose-500 ring-4 ring-rose-500/20" />
                        <div>
                          <div className="flex items-center justify-between">
                            <p className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider">Destination</p>
                            {selectedRide.etaMinutes != null && (
                              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded">
                                ETA {selectedRide.etaMinutes}m
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-on-surface mt-0.5 leading-snug">
                            {selectedRide.destination?.address || 'Destination drop-off location'}
                          </p>
                          {selectedRide.destination?.lat && (
                            <p className="text-[10px] font-mono text-secondary mt-0.5">
                              {Number(selectedRide.destination.lat).toFixed(4)}, {Number(selectedRide.destination.lng).toFixed(4)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Trip Commercials & Distance */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/60">
                      <span className="text-[10px] font-semibold text-secondary uppercase block">Est. Fare</span>
                      <span className="text-sm font-bold text-on-surface font-mono mt-0.5 block">
                        ₹{Number(selectedRide.fareFinal || selectedRide.fareEstimate || 0).toFixed(0)}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/60">
                      <span className="text-[10px] font-semibold text-secondary uppercase block">Distance</span>
                      <span className="text-sm font-bold text-on-surface font-mono mt-0.5 block">
                        {routeSummary?.distanceKm != null
                          ? `${routeSummary.distanceKm} km`
                          : selectedRide.distance
                          ? `${Number(selectedRide.distance).toFixed(1)} km`
                          : '—'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/60">
                      <span className="text-[10px] font-semibold text-secondary uppercase block">Duration</span>
                      <span className="text-sm font-bold text-on-surface font-mono mt-0.5 block">
                        {routeSummary?.durationText ||
                          (routeSummary?.durationMinutes ? `${routeSummary.durationMinutes} min` : null) ||
                          (selectedRide.duration ? formatDuration(selectedRide.duration) : 'Duration unavailable')}
                      </span>
                    </div>
                  </div>

                  {/* Driver Card */}
                  <div className="p-3.5 rounded-xl border border-outline-variant/60 bg-surface space-y-2">
                    <span className="text-[10px] font-bold text-secondary uppercase tracking-wider block">
                      Assigned Driver
                    </span>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary font-bold text-sm flex items-center justify-center border border-primary/20">
                          {selectedRide.name?.charAt(0) || 'D'}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-on-surface">{selectedRide.name}</p>
                            {genderBadge(selectedRide.gender, true)}
                          </div>
                          <p className="text-[11px] text-secondary">
                            ★ {selectedRide.avgRating ? Number(selectedRide.avgRating).toFixed(1) : '5.0'} • {selectedRide.vehicle?.vehicleType} ({selectedRide.vehicle?.plateNumber})
                          </p>
                        </div>
                      </div>
                      {selectedRide.phone && selectedRide.phone !== '—' && (
                        <button
                          onClick={() => window.open(`tel:${selectedRide.phone}`)}
                          className="p-2 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-white transition-colors"
                          title="Call Driver"
                        >
                          <Icon name="phone" size={16} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Customer Card */}
                  <div className="p-3.5 rounded-xl border border-outline-variant/60 bg-surface space-y-2">
                    <span className="text-[10px] font-bold text-secondary uppercase tracking-wider block">
                      Rider Customer
                    </span>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 font-bold text-sm flex items-center justify-center border border-blue-500/20">
                          {selectedRide.customer?.name?.charAt(0) || 'C'}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-on-surface">
                              {selectedRide.customer?.name || 'Customer'}
                            </p>
                            {genderBadge(selectedRide.customer?.gender, true)}
                          </div>
                          <p className="text-[11px] text-secondary font-mono">
                            {selectedRide.customer?.phone || 'No phone provided'}
                          </p>
                        </div>
                      </div>
                      {selectedRide.customer?.phone && (
                        <button
                          onClick={() => window.open(`tel:${selectedRide.customer.phone}`)}
                          className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-colors"
                          title="Call Customer"
                        >
                          <Icon name="phone" size={16} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* SOS Events (if any) */}
                  {selectedRide.hasActiveSos && (
                    <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-red-600 uppercase flex items-center gap-1.5">
                          <Icon name="warning" size={16} />
                          Active Emergency Alert
                        </span>
                        {selectedRide.sosEvents?.find(e => e.status === 'active') && (
                          <button
                            type="button"
                            onClick={() => {
                              const active = selectedRide.sosEvents.find(e => e.status === 'active')
                              if (active) handleResolveSos(active.id)
                            }}
                            className="text-xs font-bold px-2.5 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors shadow-xs"
                          >
                            Resolve SOS
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-secondary">
                        An emergency alert was broadcast for this ride. Immediate supervisor oversight is required.
                      </p>
                    </div>
                  )}

                  {/* ── Operational Timeline ── */}
                  <div className="p-3.5 rounded-xl border border-outline-variant/60 bg-surface space-y-2.5">
                    <span className="text-[10px] font-bold text-secondary uppercase tracking-wider block">
                      Operational Timeline
                    </span>
                    {selectedTimeline && selectedTimeline.length > 0 ? (
                      <div className="relative pl-5 space-y-2.5 before:absolute before:left-2 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-outline-variant">
                        {selectedTimeline.map((item, idx) => (
                          <div key={idx} className="relative text-xs">
                            <span className="absolute -left-5 top-1 w-2 h-2 rounded-full bg-primary ring-2 ring-surface" />
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-semibold text-on-surface">
                                {item.event?.replace(/_/g, ' ') || item.title || item.status}
                              </span>
                              <span className="text-[10px] font-mono text-secondary shrink-0">
                                {item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </div>
                            {item.description && (
                              <p className="text-[11px] text-secondary mt-0.5">{item.description}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-secondary italic">Timeline initializing...</p>
                    )}
                  </div>

                  {/* ── Operator Audit History ── */}
                  {selectedRideDetail?.auditHistory && selectedRideDetail.auditHistory.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-outline-variant/60 bg-surface space-y-2.5">
                      <span className="text-[10px] font-bold text-secondary uppercase tracking-wider flex items-center gap-1.5">
                        <Icon name="manage_search" size={14} className="text-primary" />
                        Operator Audit History
                      </span>
                      <div className="space-y-2 text-xs">
                        {selectedRideDetail.auditHistory.map((log, idx) => (
                          <div key={idx} className="p-2 rounded-lg bg-surface-container-low/60 border border-outline-variant/40 space-y-0.5">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-on-surface font-mono">{log.action?.toUpperCase()}</span>
                              <span className="text-[10px] text-secondary font-mono">
                                {log.timestamp ? new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </div>
                            <div className="text-[11px] text-secondary">
                              Operator: <span className="font-medium text-on-surface">{log.admin_name || log.admin_id || 'System'}</span>
                            </div>
                            {log.details && (
                              <p className="text-[10px] text-secondary font-mono">{typeof log.details === 'string' ? log.details : JSON.stringify(log.details)}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="pt-2 flex flex-wrap gap-2 border-t border-outline-variant/60">
                    <button
                      type="button"
                      onClick={() => handleCancelRide(selectedRide.rideId, 'Operations supervisor cancelled')}
                      className="flex-1 py-2 px-3 rounded-xl border border-rose-500/30 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Icon name="cancel" size={15} />
                      <span>Cancel Trip</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTriggerSos(selectedRide)}
                      disabled={triggeringSos}
                      className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Icon name="emergency" size={15} />
                      <span>Trigger SOS</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center py-16 text-secondary space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-surface-container-low text-secondary flex items-center justify-center mx-auto border border-outline-variant/60">
                    <Icon name="local_taxi" size={24} />
                  </div>
                  <div>
                    <h4 className="font-semibold text-on-surface text-sm">No Ride Selected</h4>
                    <p className="text-xs text-secondary mt-1 max-w-xs mx-auto">
                      Click any active driver marker on the map or choose a trip from the Active Fleet list to inspect real-time route progress and telemetry.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSideTab('fleet')}
                    className="app-btn-secondary text-xs px-4 py-1.5"
                  >
                    View Active Fleet
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
