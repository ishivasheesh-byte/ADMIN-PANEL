import { useCallback, useRef, useState, useEffect } from 'react';
import { GoogleMap, useJsApiLoader, Marker, InfoWindow, Polyline } from '@react-google-maps/api';
import { DEFAULT_OPERATIONAL_REGION } from '../constants/region';
import { formatTime } from '../lib/formatDate';

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY || '';
const MAP_STYLES = { width: '100%', height: '100%' };
const LIBRARIES = ['places'];

const mapOptions = {
  disableDefaultUI: false,
  zoomControl: true,
  streetViewControl: false,
  fullscreenControl: false,
  mapTypeControl: false,
  styles: [
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  ],
};

export function isValidCoordinate(lat, lng) {
  if (lat == null || lng == null || lat === '' || lng === '') return false;
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return false;
  if (numLat < -90 || numLat > 90) return false;
  if (numLng < -180 || numLng > 180) return false;
  return true;
}

function getMarkerColor(driver) {
  if (driver.hasActiveSos) return { fill: '#dc2626', glow: '#ef4444' };
  if (!driver.location) return { fill: '#6b7280', glow: '#9ca3af' };
  if (driver.status === 'requested' || driver.status === 'searching' || !driver.driverId) {
    return { fill: '#4f46e5', glow: '#6366f1' }; // Indigo for pickup/searching requests
  }
  if (driver.status === 'available') {
    const gender = (driver.gender || '').toLowerCase();
    if (gender === 'female') return { fill: '#db2777', glow: '#f472b6' };
    if (gender === 'male') return { fill: '#2563eb', glow: '#60a5fa' };
    return { fill: '#16a34a', glow: '#22c55e' };
  }
  if (driver.status !== 'in_progress' && driver.status !== 'driver_assigned') {
    return { fill: '#16a34a', glow: '#22c55e' }; // Green for assigned/accepted drivers en route
  }
  const dg = (driver.gender || '').toLowerCase();
  const cg = (driver.customer?.gender || '').toLowerCase();
  if (dg === 'female' && cg === 'female') return { fill: '#7c3aed', glow: '#8b5cf6' };
  if (dg === 'male' && cg === 'male') return { fill: '#2563eb', glow: '#3b82f6' };
  if (dg === 'male' && cg === 'female') return { fill: '#d97706', glow: '#f59e0b' };
  if (dg === 'female' && cg === 'male') return { fill: '#0d9488', glow: '#14b8a6' };
  return { fill: '#7c3aed', glow: '#8b5cf6' };
}

function getMarkerSymbol(driver) {
  if (driver.hasActiveSos) return '!';
  if (driver.status === 'requested' || driver.status === 'searching' || !driver.driverId) return 'P';
  if (driver.gender?.toLowerCase() === 'female') return '\u2640';
  if (driver.gender?.toLowerCase() === 'male') return '\u2642';
  return 'D';
}

function getHeadingLabel(heading) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((heading || 0) / 45) % 8];
}

function getNetworkLabel(network) {
  if (!network) return 'Offline';
  return network.toUpperCase();
}

function getStatusLabel(status) {
  const map = {
    in_progress: 'In Progress',
    driver_assigned: 'Driver Assigned',
    driver_arriving: 'Driver Arriving',
    arrived_pickup: 'Arrived at Pickup',
    waiting_for_otp: 'Waiting for OTP',
    searching: 'Searching',
    requested: 'Requested',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };
  return map[status] || status;
}

function decodePolyline(encoded) {
  const points = [];
  let index = 0, lat = 0, lng = 0;
  while (index < encoded.length) {
    let b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);
    shift = 0; result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

export default function MapView({
  center = null,
  zoom = 12,
  drivers = [],
  selectedDriverId = null,
  route = null,
  completedRoutePath = null,
  origin = null,
  destination = null,
  operationalLocation = null,
  showOperationalMarker = true,
  fitToMarkers = true,
  onDriverClick = null,
  onSosClick = null,
  mapType = 'roadmap',
  showTraffic = false,
  className = '',
  style = {},
}) {
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: MAPS_KEY,
    libraries: LIBRARIES,
  });

  const mapRef = useRef(null);
  const trafficRef = useRef(null);
  const [selectedInfo, setSelectedInfo] = useState(null);

  // Operational Location Hierarchy:
  // 1. Actual configured operational location
  // 2. Delhi NCR default operational location
  // 3. Safe Delhi NCR fallback coordinates
  const SAFE_DELHI_COORDS = {
    city: 'Delhi NCR',
    address: 'Connaught Place, New Delhi, Delhi NCR, India',
    latitude: 28.6139,
    longitude: 77.2090,
  };

  const rawOpLat = operationalLocation?.latitude ?? operationalLocation?.lat ?? DEFAULT_OPERATIONAL_REGION?.latitude ?? SAFE_DELHI_COORDS.latitude;
  const rawOpLng = operationalLocation?.longitude ?? operationalLocation?.lng ?? DEFAULT_OPERATIONAL_REGION?.longitude ?? SAFE_DELHI_COORDS.longitude;
  const parsedOpLat = Number(rawOpLat);
  const parsedOpLng = Number(rawOpLng);
  const hasOpLocation = Number.isFinite(parsedOpLat) && Number.isFinite(parsedOpLng);
  const opLat = hasOpLocation ? parsedOpLat : SAFE_DELHI_COORDS.latitude;
  const opLng = hasOpLocation ? parsedOpLng : SAFE_DELHI_COORDS.longitude;
  const operationalCenter = { lat: opLat, lng: opLng };

  const rawResolvedCity = operationalLocation?.city || DEFAULT_OPERATIONAL_REGION?.city || SAFE_DELHI_COORDS.city;
  const isNearDelhi = Math.abs(opLat - 28.6139) < 0.6 && Math.abs(opLng - 77.2090) < 0.6;
  const resolvedCity = (isNearDelhi && (!rawResolvedCity || rawResolvedCity.toLowerCase().includes('bengaluru') || rawResolvedCity.toLowerCase().includes('bangalore')))
    ? 'Delhi NCR'
    : rawResolvedCity;

  const rawResolvedAddress = operationalLocation?.address || DEFAULT_OPERATIONAL_REGION?.address || SAFE_DELHI_COORDS.address;
  const resolvedAddress = (isNearDelhi && (!rawResolvedAddress || rawResolvedAddress.toLowerCase().includes('bengaluru') || rawResolvedAddress.toLowerCase().includes('karnataka')))
    ? SAFE_DELHI_COORDS.address
    : rawResolvedAddress;

  const effectiveCenter = (center?.lat != null && center?.lng != null && Number.isFinite(Number(center.lat)) && Number.isFinite(Number(center.lng)))
    ? { lat: Number(center.lat), lng: Number(center.lng) }
    : operationalCenter;

  const onLoad = useCallback((map) => {
    mapRef.current = map;
  }, []);

  const hasFittedBoundsRef = useRef(false);
  const prevOriginDestKeyRef = useRef('');
  const prevSelectedDriverRef = useRef(null);

  useEffect(() => {
    if (!isLoaded || !mapRef.current) return;
    const originDestKey = `${origin?.lat},${origin?.lng}-${destination?.lat},${destination?.lng}`;
    const originDestChanged = prevOriginDestKeyRef.current !== originDestKey;
    if (originDestChanged) {
      prevOriginDestKeyRef.current = originDestKey;
      hasFittedBoundsRef.current = false;
    }

    // An explicit center (such as the operational hub configured in Settings)
    // is authoritative when fitToMarkers is false or when no markers are present.
    if (!fitToMarkers || (drivers.length === 0 && !origin && !destination)) {
      if (!hasFittedBoundsRef.current && effectiveCenter?.lat != null && effectiveCenter?.lng != null) {
        mapRef.current.panTo({ lat: Number(effectiveCenter.lat), lng: Number(effectiveCenter.lng) });
        mapRef.current.setZoom(zoom || 13);
        hasFittedBoundsRef.current = true;
      }
      return;
    }

    // Only fit bounds initially or when route origin/dest changes, avoiding resets on every heartbeat
    if (!hasFittedBoundsRef.current) {
      const bounds = new window.google.maps.LatLngBounds();
      let hasValidPoints = false;
      drivers.forEach((d) => {
        if (d.location?.lat != null && d.location?.lng != null && Number.isFinite(Number(d.location.lat)) && Number.isFinite(Number(d.location.lng))) {
          bounds.extend({ lat: Number(d.location.lat), lng: Number(d.location.lng) });
          hasValidPoints = true;
        }
      });
      if (origin?.lat != null && origin?.lng != null) {
        bounds.extend({ lat: Number(origin.lat), lng: Number(origin.lng) });
        hasValidPoints = true;
      }
      if (destination?.lat != null && destination?.lng != null) {
        bounds.extend({ lat: Number(destination.lat), lng: Number(destination.lng) });
        hasValidPoints = true;
      }
      if (hasValidPoints && !bounds.isEmpty?.()) {
        mapRef.current.fitBounds(bounds, 60);
        hasFittedBoundsRef.current = true;
      }
    }
  }, [isLoaded, drivers, origin, destination, effectiveCenter, zoom, fitToMarkers]);

  useEffect(() => {
    if (!isLoaded || !mapRef.current) return;
    if (selectedDriverId) {
      const driver = drivers.find((d) => d.id === selectedDriverId);
      if (driver?.location?.lat && driver?.location?.lng) {
        const isNewSelection = prevSelectedDriverRef.current !== selectedDriverId;
        prevSelectedDriverRef.current = selectedDriverId;
        mapRef.current.panTo({ lat: Number(driver.location.lat), lng: Number(driver.location.lng) });
        if (isNewSelection) {
          mapRef.current.setZoom(15);
        }
      }
    } else {
      prevSelectedDriverRef.current = null;
    }
  }, [isLoaded, selectedDriverId, drivers]);

  useEffect(() => {
    if (!isLoaded || !mapRef.current || !window.google) return;
    if (showTraffic) {
      if (!trafficRef.current) {
        trafficRef.current = new window.google.maps.TrafficLayer();
        trafficRef.current.setMap(mapRef.current);
      }
    } else if (trafficRef.current) {
      trafficRef.current.setMap(null);
      trafficRef.current = null;
    }
    return () => {
      if (trafficRef.current && mapRef.current) {
        trafficRef.current.setMap(null);
        trafficRef.current = null;
      }
    };
  }, [isLoaded, showTraffic]);

  if (loadError) {
    return (
      <div className="flex items-center justify-center bg-slate-900 text-white/60" style={style}>
        <div className="text-center p-4">
          <p className="text-sm font-bold mb-1">Map unavailable</p>
          <p className="text-xs">Check the Google Maps API key, billing, and Maps JavaScript API access</p>
        </div>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center bg-slate-900" style={style}>
        <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  const routePath = route?.[0]?.polyline ? decodePolyline(route[0].polyline) : [];
  const halfIdx = Math.floor(routePath.length / 2);
  const completedPath = completedRoutePath || routePath.slice(0, halfIdx);
  const remainingPath = routePath.slice(halfIdx);

  return (
    <div className={className} style={style}>
      <GoogleMap
        mapContainerStyle={MAP_STYLES}
        center={effectiveCenter}
        zoom={zoom}
        onLoad={onLoad}
        options={{
          ...mapOptions,
          mapTypeId: mapType,
          styles: mapType === 'roadmap' ? mapOptions.styles : undefined,
        }}
      >
        {completedPath.length > 0 && (
          <Polyline
            path={completedPath}
            options={{ strokeColor: '#16a34a', strokeOpacity: 0.9, strokeWeight: 5 }}
          />
        )}

        {remainingPath.length > 0 && (
          <Polyline
            path={remainingPath}
            options={{
              strokeColor: '#2563eb',
              strokeOpacity: 0.9,
              strokeWeight: 5,
              icons: [{
                offset: '0',
                repeat: '30px',
                icon: {
                  path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                  scale: 3,
                  strokeColor: '#2563eb',
                  fillColor: '#2563eb',
                  fillOpacity: 1,
                },
              }],
            }}
          />
        )}

        {routePath.length > 0 && completedPath.length === 0 && (
          <Polyline
            path={routePath}
            options={{
              strokeColor: '#170338',
              strokeOpacity: 0.8,
              strokeWeight: 4,
              icons: [{
                offset: '0',
                repeat: '20px',
                icon: {
                  path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                  scale: 3,
                  strokeColor: '#170338',
                  fillColor: '#170338',
                  fillOpacity: 1,
                },
              }],
            }}
          />
        )}

        {/* Operational HQ / Region Center Marker */}
        {showOperationalMarker && (
          <Marker
            key="marker-operational-hq"
            position={{ lat: opLat, lng: opLng }}
            title={`Operational Base: ${resolvedCity}`}
            icon={{
              url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
                `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 34 34">
                  <circle cx="17" cy="17" r="15" fill="#0f3fbf" stroke="#ffffff" stroke-width="2.5" opacity="0.95"/>
                  <path d="M11 23V11h8l1 2h4v8h-6l-1-2H13v4z" fill="#ffffff"/>
                </svg>`
              ),
              scaledSize: new window.google.maps.Size(34, 34),
              anchor: new window.google.maps.Point(17, 17),
            }}
            onClick={() => {
              setSelectedInfo({
                isOperationalHq: true,
                name: `Operational Base: ${resolvedCity}`,
                address: resolvedAddress,
                location: { lat: opLat, lng: opLng },
              });
            }}
          />
        )}

        {isValidCoordinate(origin?.lat, origin?.lng) && (
          <Marker
            key="marker-origin"
            position={{ lat: Number(origin.lat), lng: Number(origin.lng) }}
            icon={{
              url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="12" fill="#16a34a" stroke="white" stroke-width="3"/><text x="14" y="18" text-anchor="middle" fill="white" font-size="11" font-weight="bold" font-family="sans-serif">P</text></svg>'),
              scaledSize: new window.google.maps.Size(28, 28),
              anchor: new window.google.maps.Point(14, 14),
            }}
          />
        )}

        {isValidCoordinate(destination?.lat, destination?.lng) && (
          <Marker
            key="marker-destination"
            position={{ lat: Number(destination.lat), lng: Number(destination.lng) }}
            icon={{
              url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="12" fill="#dc2626" stroke="white" stroke-width="3"/><text x="14" y="18" text-anchor="middle" fill="white" font-size="11" font-weight="bold" font-family="sans-serif">D</text></svg>'),
              scaledSize: new window.google.maps.Size(28, 28),
              anchor: new window.google.maps.Point(14, 14),
            }}
          />
        )}

        {drivers.map((driver, idx) => {
          // 1. Must have valid coordinates
          if (!isValidCoordinate(driver.location?.lat, driver.location?.lng)) return null;

          // 2. Reject stale, very stale, suspicious, or unavailable driver GPS locations
          if (
            driver.isStale ||
            driver.location?.isStale ||
            driver.locationStatus === 'stale' ||
            driver.locationStatus === 'very_stale' ||
            driver.locationStatus === 'suspicious' ||
            driver.locationStatus === 'unavailable'
          ) {
            return null;
          }

          const isSearching = driver.status === 'requested' || driver.status === 'searching' || !driver.driverId;

          // 3. Reject if timestamp is older than 120 seconds for active drivers (2 minutes freshness threshold)
          if (!isSearching && driver.location?.timestamp) {
            const ageSec = (Date.now() - new Date(driver.location.timestamp).getTime()) / 1000;
            if (Number.isFinite(ageSec) && ageSec > 120) return null;
          }

          const markerKey = driver.rideId ? `ride-${driver.rideId}` : (driver.id != null ? `driver-${driver.id}` : `marker-${idx}`);
          const isSelected = selectedDriverId != null && (
            driver.id === selectedDriverId ||
            driver.rideId === selectedDriverId ||
            markerKey === selectedDriverId
          );
          const rotation = driver.location.heading || 0;
          const colors = getMarkerColor(driver);
          const markerSymbol = getMarkerSymbol(driver);

          const markerSize = isSelected ? 44 : 36;
          const fontSize = isSelected ? 14 : 12;

          return (
            <Marker
              key={markerKey}
              position={{ lat: Number(driver.location.lat), lng: Number(driver.location.lng) }}
              icon={{
                url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
                  `<svg xmlns="http://www.w3.org/2000/svg" width="${markerSize}" height="${markerSize}" viewBox="0 0 ${markerSize} ${markerSize}">
                    <defs>
                      <filter id="glow-${markerKey}" x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="3" result="blur"/>
                        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                      </filter>
                    </defs>
                    ${isSelected ? `<circle cx="${markerSize/2}" cy="${markerSize/2}" r="${markerSize/2-2}" fill="${colors.fill}" opacity="0.3" filter="url(#glow-${markerKey})"/>` : ''}
                    <g transform="rotate(${rotation}, ${markerSize/2}, ${markerSize/2})">
                      <circle cx="${markerSize/2}" cy="${markerSize/2}" r="${markerSize/2-4}" fill="${colors.fill}" stroke="white" stroke-width="3"/>
                      <text x="${markerSize/2}" y="${markerSize/2+5}" text-anchor="middle" fill="white" font-size="${fontSize}" font-family="sans-serif" font-weight="bold">${markerSymbol}</text>
                    </g>
                    ${driver.hasActiveSos ? `<circle cx="${markerSize/2}" cy="${markerSize/2}" r="${markerSize/2-2}" fill="none" stroke="#ef4444" stroke-width="2" opacity="0.7"><animate attributeName="r" from="${markerSize/2-4}" to="${markerSize/2+4}" dur="1s" repeatCount="indefinite"/><animate attributeName="opacity" from="0.7" to="0" dur="1s" repeatCount="indefinite"/></circle>` : ''}
                  </svg>`
                ),
                scaledSize: new window.google.maps.Size(markerSize, markerSize),
                anchor: new window.google.maps.Point(markerSize / 2, markerSize / 2),
              }}
              onClick={() => {
                setSelectedInfo(driver);
                onDriverClick?.(driver);
              }}
            />
          );
        })}

        {isValidCoordinate(selectedInfo?.location?.lat, selectedInfo?.location?.lng) && (
          <InfoWindow
            position={{ lat: Number(selectedInfo.location.lat), lng: Number(selectedInfo.location.lng) }}
            onCloseClick={() => setSelectedInfo(null)}
            options={{ pixelOffset: { width: 0, height: -24 } }}
          >
            <div style={{ fontFamily: "'Lora', Georgia, serif", padding: '6px', minWidth: '240px', maxWidth: '280px' }}>
              {selectedInfo.isOperationalHq ? (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '13px' }}>🏢</span>
                    <div style={{ fontWeight: 700, fontSize: '13px', color: '#0f3fbf' }}>
                      Operational Base Center
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#1e293b' }}>
                    {selectedInfo.name}
                  </div>
                  {selectedInfo.address && (
                    <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px', lineHeight: 1.4 }}>
                      {selectedInfo.address}
                    </div>
                  )}
                  <div style={{ marginTop: '6px', fontSize: '10px', color: '#047857', fontWeight: 600 }}>
                    Configured in Settings (Default Viewport)
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '14px', color: '#170338', margin: 0 }}>
                        {selectedInfo.rideNumber ? `#${selectedInfo.rideNumber}` : selectedInfo.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#6b7280', margin: '2px 0 0' }}>
                        {selectedInfo.driverId ? `Driver: ${selectedInfo.name}` : 'Searching for Driver'}
                      </div>
                    </div>
                    <div style={{
                      padding: '2px 8px', borderRadius: '12px', fontSize: '10px', fontWeight: 700,
                      background: !selectedInfo.driverId ? '#ede9fe' : selectedInfo.gender === 'female' ? '#faf5ff' : '#eff6ff',
                      color: !selectedInfo.driverId ? '#4f46e5' : selectedInfo.gender === 'female' ? '#7c3aed' : '#2563eb',
                    }}>
                      {!selectedInfo.driverId ? 'Pickup Request' : selectedInfo.gender === 'female' ? '♀ Female' : '♂ Male'}
                    </div>
                  </div>

              {selectedInfo.customer && (
                <div style={{ fontSize: '12px', color: '#374151', marginBottom: '6px', padding: '6px', background: '#f9fafb', borderRadius: '6px' }}>
                  <div><strong>Customer:</strong> {selectedInfo.customer?.name || 'Customer'}</div>
                  {selectedInfo.origin?.address && <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '2px' }}><strong>Pickup:</strong> {selectedInfo.origin.address}</div>}
                  {selectedInfo.destination?.address && <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '2px' }}><strong>Drop:</strong> {selectedInfo.destination.address}</div>}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '11px', color: '#6b7280', marginBottom: '6px' }}>
                {selectedInfo.driverId ? (
                  <>
                    <div><strong>Speed:</strong> {Math.round(selectedInfo.location?.speed || 0)} km/h</div>
                    <div><strong>Heading:</strong> {getHeadingLabel(selectedInfo.location?.heading)}</div>
                    <div><strong>Status:</strong> {getStatusLabel(selectedInfo.status)}</div>
                    <div><strong>Rating:</strong> ★ {selectedInfo.avgRating ? Number(selectedInfo.avgRating).toFixed(1) : 'N/A'}</div>
                  </>
                ) : (
                  <>
                    <div style={{ gridColumn: 'span 2', color: '#4f46e5', fontWeight: 600 }}>Awaiting Driver Assignment</div>
                    <div><strong>Status:</strong> {getStatusLabel(selectedInfo.status)}</div>
                    <div><strong>Fare:</strong> ₹{selectedInfo.fareEstimate || 0}</div>
                  </>
                )}
              </div>

              {selectedInfo.vehicle && (
                <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '6px', padding: '4px 6px', background: '#f9fafb', borderRadius: '4px' }}>
                  {selectedInfo.vehicle.vehicleType ? selectedInfo.vehicle.vehicleType.toUpperCase() : ''} {selectedInfo.vehicle.make || ''} {selectedInfo.vehicle.model || ''} • {selectedInfo.vehicle.plateNumber || ''}
                </div>
              )}

              <div style={{ display: 'flex', gap: '4px', fontSize: '10px', color: '#6b7280', marginBottom: '6px' }}>
                {selectedInfo.telemetry?.battery != null && (
                  <span style={{ padding: '2px 6px', borderRadius: '4px', background: selectedInfo.telemetry.battery < 20 ? '#fef2f2' : '#f0fdf4', color: selectedInfo.telemetry.battery < 20 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                    🔋 {selectedInfo.telemetry.battery}%
                  </span>
                )}
                {selectedInfo.telemetry?.network && (
                  <span style={{ padding: '2px 6px', borderRadius: '4px', background: '#f0f9ff', color: '#0284c7', fontWeight: 600 }}>
                    📶 {getNetworkLabel(selectedInfo.telemetry.network)}
                  </span>
                )}
                {selectedInfo.telemetry?.accuracy != null && (
                  <span style={{ padding: '2px 6px', borderRadius: '4px', background: '#f0f9ff', color: '#0284c7', fontWeight: 600 }}>
                    📍 ±{Math.round(selectedInfo.telemetry.accuracy)}m
                  </span>
                )}
              </div>

              {selectedInfo.location?.timestamp && (
                <div style={{ fontSize: '10px', color: '#9ca3af', marginBottom: '8px' }}>
                  Last update: {formatTime(new Date(selectedInfo.location.timestamp))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '4px', borderTop: '1px solid #e5e7eb', paddingTop: '6px' }}>
                <button
                  onClick={() => { if (selectedInfo.customer?.phone) window.open(`tel:${selectedInfo.customer.phone}`); }}
                  disabled={!selectedInfo.customer?.phone}
                  style={{
                    flex: 1, padding: '6px 4px', fontSize: '10px', fontWeight: 700,
                    background: selectedInfo.customer?.phone ? '#f0fdf4' : '#f1f5f9',
                    color: selectedInfo.customer?.phone ? '#16a34a' : '#94a3b8',
                    border: `1px solid ${selectedInfo.customer?.phone ? '#bbf7d0' : '#e2e8f0'}`,
                    borderRadius: '6px', cursor: selectedInfo.customer?.phone ? 'pointer' : 'not-allowed',
                  }}
                >
                  📞 Customer
                </button>
                <button
                  onClick={() => { if (selectedInfo.phone) window.open(`tel:${selectedInfo.phone}`); }}
                  disabled={!selectedInfo.phone}
                  style={{
                    flex: 1, padding: '6px 4px', fontSize: '10px', fontWeight: 700,
                    background: selectedInfo.phone ? '#eff6ff' : '#f1f5f9',
                    color: selectedInfo.phone ? '#2563eb' : '#94a3b8',
                    border: `1px solid ${selectedInfo.phone ? '#bfdbfe' : '#e2e8f0'}`,
                    borderRadius: '6px', cursor: selectedInfo.phone ? 'pointer' : 'not-allowed',
                  }}
                >
                  📞 Driver
                </button>
                <button
                  onClick={() => onSosClick?.(selectedInfo)}
                  style={{ flex: 1, padding: '6px 4px', fontSize: '10px', fontWeight: 700, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '6px', cursor: 'pointer' }}
                >
                  🚨 SOS
                </button>
              </div>
            </>
          )}
        </div>
      </InfoWindow>
    )}
      </GoogleMap>
    </div>
  );
}
