import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import MapView from '../components/MapView'
import { useSocket } from '../contexts/SocketContext'
import { useTracking } from '../hooks/useTracking'
import api from '../lib/api'
import { formatTime } from '../lib/formatDate'
import { DEFAULT_OPERATIONAL_REGION, isWithinOperationalRegion } from '../constants/region'
import { SORT_OPTIONS, formatDuration, genderBadge, haversineKm } from './LiveRidesUtils'
import LiveRideDetails from './LiveRideDetails'
import LiveRideFleetCard from './LiveRideFleetCard'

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
    if (filterCity === 'all' || !filterCity) {
      queryParams.all = 'true'
    } else {
      queryParams.city = filterCity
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
      if (filterCity === 'all' || !filterCity) {
        queryParams.all = 'true'
      } else {
        queryParams.city = filterCity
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

    if (filterCity === 'all' || !filterCity) {
      return list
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
      if (filterCity === 'all' || !filterCity) return true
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
    if (filterStatus) {
      if (filterStatus === 'driver_assigned' || filterStatus === 'accepted') {
        result = result.filter(d => d.status === 'driver_assigned' || d.status === 'accepted')
      } else {
        result = result.filter(d => d.status === filterStatus)
      }
    }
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
              }}
              className="px-2.5 py-1 bg-black/25 hover:bg-black/40 text-white rounded-lg text-xs font-semibold transition-colors border border-white/20"
            >
              Dismiss
            </button>
          </div>
        </aside>
      )}

      {/* ── 2. Shared Operations Page Header ────────────────────────────── */}
      <header className="shrink-0 z-30 border-b border-outline-variant/60 bg-surface/95 px-4 py-4 backdrop-blur-md dark:bg-gray-900/95 sm:px-6">
        <PageHeader
          title="Live Rides"
          description="Monitor active rides, drivers and routes in real time."
          icon="location_on"
          badge={
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              connected
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            }`}>
              <span className={`h-2 w-2 rounded-full ${connected ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`} />
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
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
          }
        />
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
                      <option value="driver_assigned">Driver Assigned / Accepted</option>
                      <option value="accepted">Accepted</option>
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
                  filteredDrivers.map((ride) => (
                    <LiveRideFleetCard
                      key={ride.rideId || ride.id}
                      ride={ride}
                      isSelected={selectedDriverId === ride.id}
                      onSelect={() => handleSelectRide(ride)}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {/* ────────── TAB CONTENT 2: SELECTED RIDE DETAILS ────────── */}
          {sideTab === 'details' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4" style={{ scrollbarWidth: 'thin' }}>
              {selectedRide ? (
                <LiveRideDetails selectedRide={selectedRide} selectedRideDetail={selectedRideDetail} selectedTimeline={selectedTimeline} routeSummary={routeSummary} routeProgress={routeProgress} triggeringSos={triggeringSos} setOrigin={setOrigin} setDestination={setDestination} setRouteData={setRouteData} setSelectedDriverId={setSelectedDriverId} setSelectedRide={setSelectedRide} setSideTab={setSideTab} handleAcknowledgeAlert={handleAcknowledgeAlert} handleCancelRide={handleCancelRide} handleResolveAlert={handleResolveAlert} handleResolveSos={handleResolveSos} handleTriggerSos={handleTriggerSos} />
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
