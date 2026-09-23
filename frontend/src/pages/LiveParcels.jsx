import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';
import MapView, { isValidCoordinate } from '../components/MapView';
import { TableSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import parcelService from '../lib/parcelService';
import { useSocket } from '../contexts/SocketContext';
import { formatTime } from '../lib/formatDate';
import { DEFAULT_OPERATIONAL_REGION } from '../constants/region';

const ACTIVE_PARCEL_STATUSES = 'BOOKED,SEARCHING_DRIVER,DRIVER_ASSIGNED,DRIVER_ARRIVING,PICKUP_VERIFICATION,PICKED_UP,IN_TRANSIT,ARRIVED_AT_DESTINATION,DELIVERY_VERIFICATION';

function timeSince(dateString) {
  if (!dateString) return 'Never';
  const sec = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (sec < 5) return 'Just now';
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  return `${Math.floor(sec / 3600)}h ago`;
}

export default function LiveParcels() {
  const navigate = useNavigate();
  const { socket, connected, driverLocations } = useSocket();

  const [parcels, setParcels] = useState([]);
  const [selectedParcelId, setSelectedParcelId] = useState(null);
  const [selectedTracking, setSelectedTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch all active in-flight parcels
  const fetchActiveParcels = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await parcelService.listParcels({
        status: ACTIVE_PARCEL_STATUSES,
        limit: 50,
        sortBy: 'created_at',
        sortOrder: 'desc',
      });
      if (res.success) {
        const list = res.data || [];
        setParcels(list);
        if (list.length > 0 && !selectedParcelId) {
          setSelectedParcelId(list[0].id);
        }
      } else {
        setError('Failed to fetch active in-flight parcels.');
      }
    } catch (err) {
      console.error('Failed to load active parcels:', err);
      setError(err.response?.data?.message || 'Error communicating with parcel telemetry server.');
    } finally {
      setLoading(false);
    }
  }, [selectedParcelId]);

  useEffect(() => {
    fetchActiveParcels();
  }, [fetchActiveParcels]);

  // Fetch detailed tracking for selected parcel
  useEffect(() => {
    if (!selectedParcelId) {
      setSelectedTracking(null);
      return;
    }

    let isMounted = true;
    async function loadTracking() {
      try {
        setTrackingLoading(true);
        const res = await parcelService.getTracking(selectedParcelId);
        if (isMounted && res.success) {
          setSelectedTracking(res.data);
        }
      } catch (err) {
        console.error('Failed to load parcel tracking details:', err);
      } finally {
        if (isMounted) setTrackingLoading(false);
      }
    }

    loadTracking();
    const trackingInterval = setInterval(loadTracking, 10000);
    return () => {
      isMounted = false;
      clearInterval(trackingInterval);
    };
  }, [selectedParcelId]);

  // Socket.IO real-time listener for parcel events
  useEffect(() => {
    if (!socket) return;

    const handleParcelUpdate = (data) => {
      if (!data?.parcelId && !data?.id) return;
      const id = data.parcelId || data.id;

      // Update parcel in list
      setParcels((prev) =>
        prev.map((p) => {
          if (p.id === id) {
            return {
              ...p,
              status: data.toStatus || data.status || p.status,
              driverName: data.driverName || p.driverName,
              driverId: data.driverId || p.driverId,
            };
          }
          return p;
        })
      );

      // If this is the currently viewed parcel, refresh its tracking record
      if (id === selectedParcelId) {
        parcelService.getTracking(id).then((res) => {
          if (res.success) setSelectedTracking(res.data);
        }).catch(() => {});
      }
    };

    const handleDriverAssigned = (data) => {
      handleParcelUpdate(data);
    };

    socket.on('parcel:update', handleParcelUpdate);
    socket.on('parcel:driver_assigned', handleDriverAssigned);
    socket.on('parcel:driver_accepted', handleParcelUpdate);

    return () => {
      socket.off('parcel:update', handleParcelUpdate);
      socket.off('parcel:driver_assigned', handleDriverAssigned);
      socket.off('parcel:driver_accepted', handleParcelUpdate);
    };
  }, [socket, selectedParcelId]);

  // Evaluate selected parcel's driver GPS location
  const selectedParcel = useMemo(
    () => parcels.find((p) => p.id === selectedParcelId) || null,
    [parcels, selectedParcelId]
  );

  // Determine active driver location for the selected parcel
  const activeDriverInfo = useMemo(() => {
    if (!selectedTracking?.driverId) return null;

    const driverId = selectedTracking.driverId;
    // 1. Check live Socket driverLocations cache
    const liveSocketLoc = driverLocations?.get(driverId);
    if (liveSocketLoc && isValidCoordinate(liveSocketLoc.lat, liveSocketLoc.lng)) {
      const ageSec = (Date.now() - (liveSocketLoc.timestamp || Date.now())) / 1000;
      return {
        lat: liveSocketLoc.lat,
        lng: liveSocketLoc.lng,
        heading: liveSocketLoc.heading || 0,
        speed: liveSocketLoc.speed || 0,
        timestamp: liveSocketLoc.timestamp,
        isFresh: ageSec <= 120,
        ageLabel: timeSince(liveSocketLoc.timestamp),
        source: 'Live Socket Telemetry',
      };
    }

    // 2. Check tracking DB record
    if (isValidCoordinate(selectedTracking.currentLat, selectedTracking.currentLng)) {
      const ageSec = (Date.now() - new Date(selectedTracking.locationUpdatedAt).getTime()) / 1000;
      return {
        lat: selectedTracking.currentLat,
        lng: selectedTracking.currentLng,
        heading: 0,
        speed: 0,
        timestamp: selectedTracking.locationUpdatedAt,
        isFresh: ageSec <= 120,
        ageLabel: timeSince(selectedTracking.locationUpdatedAt),
        source: 'Database Telemetry Record',
      };
    }

    return null;
  }, [selectedTracking, driverLocations]);

  // Map center calculation (defensively null-safe)
  const mapCenter = useMemo(() => {
    // If driver location is active and valid, center on driver
    if (activeDriverInfo?.lat != null && activeDriverInfo?.lng != null) {
      return { lat: Number(activeDriverInfo.lat), lng: Number(activeDriverInfo.lng) };
    }
    // Otherwise center on parcel pickup waypoint
    if (isValidCoordinate(selectedTracking?.pickupLat, selectedTracking?.pickupLng)) {
      return { lat: Number(selectedTracking.pickupLat), lng: Number(selectedTracking.pickupLng) };
    }
    // Fallback safely to default operational region
    return {
      lat: DEFAULT_OPERATIONAL_REGION.lat,
      lng: DEFAULT_OPERATIONAL_REGION.lng,
    };
  }, [activeDriverInfo, selectedTracking]);

  // Drivers array passed into MapView
  const mapDrivers = useMemo(() => {
    if (!activeDriverInfo || !activeDriverInfo.isFresh) return [];

    return [
      {
        id: selectedTracking.driverId,
        driverId: selectedTracking.driverId,
        name: selectedTracking.driverName,
        phone: selectedTracking.driverPhone,
        status: 'in_progress',
        location: {
          lat: activeDriverInfo.lat,
          lng: activeDriverInfo.lng,
          heading: activeDriverInfo.heading,
          speed: activeDriverInfo.speed,
          timestamp: activeDriverInfo.timestamp,
        },
      },
    ];
  }, [activeDriverInfo, selectedTracking]);

  // Pickup waypoint marker
  const pickupMarker = useMemo(() => {
    if (isValidCoordinate(selectedTracking?.pickupLat, selectedTracking?.pickupLng)) {
      return {
        lat: Number(selectedTracking.pickupLat),
        lng: Number(selectedTracking.pickupLng),
      };
    }
    return null;
  }, [selectedTracking]);

  // Drop waypoint marker
  const dropMarker = useMemo(() => {
    if (isValidCoordinate(selectedTracking?.dropLat, selectedTracking?.dropLng)) {
      return {
        lat: Number(selectedTracking.dropLat),
        lng: Number(selectedTracking.dropLng),
      };
    }
    return null;
  }, [selectedTracking]);

  const filteredParcels = parcels.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (p.trackingNumber && p.trackingNumber.toLowerCase().includes(q)) ||
      (p.senderName && p.senderName.toLowerCase().includes(q)) ||
      (p.receiverName && p.receiverName.toLowerCase().includes(q)) ||
      (p.driverName && p.driverName.toLowerCase().includes(q)) ||
      (p.pickupAddress && p.pickupAddress.toLowerCase().includes(q))
    );
  });

  return (
    <main className="px-6 sm:px-8 lg:px-10 xl:px-12 py-5 lg:py-6 max-w-[1700px] mx-auto space-y-6">
      <PageHeader
        eyebrow="Fleet Dispatch & GPS Radar"
        title="Live In-Flight Parcel Deliveries"
        subtitle="Real-time map tracking, driver partner route progression, GPS freshness audit, and waypoints."
        icon="share_location"
        badge={
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-surface-container-high rounded-full text-[11px] font-semibold text-secondary">
            <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
            <span>{connected ? 'GPS STREAM CONNECTED' : 'OFFLINE FEED'}</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={fetchActiveParcels}
              disabled={loading}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="refresh" size={16} className={loading ? 'animate-spin' : ''} />
              <span>Refresh Fleet</span>
            </button>
            <button
              onClick={() => navigate('/parcels/all')}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="inventory_2" size={16} />
              <span>All Parcels</span>
            </button>
          </div>
        }
      />

      {/* Main Split Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Side: In-Flight Delivery Queue */}
        <div className="lg:col-span-4 app-card overflow-hidden flex flex-col h-[750px]">
          {/* Header & Search */}
          <div className="p-4 border-b border-outline-variant/60 bg-surface-container-low/40 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-on-surface">Active Couriers ({parcels.length})</span>
              <span className="text-secondary text-[11px] tabular-nums">Auto-refresh via Socket.IO</span>
            </div>
            <div className="relative">
              <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter tracking ID, driver, address..."
                className="app-input w-full pl-9 pr-3 py-1.5 text-xs bg-surface border border-outline-variant/60 rounded-xl outline-none"
              />
            </div>
          </div>

          {/* Delivery Queue List */}
          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-outline-variant/40">
            {loading ? (
              <div className="p-4">
                <TableSkeleton rows={6} cols={2} />
              </div>
            ) : filteredParcels.length === 0 ? (
              <EmptyState
                icon="local_shipping"
                title="No active deliveries"
                description={
                  searchQuery
                    ? 'No in-flight parcels match your filter.'
                    : 'There are currently zero parcels in transit or awaiting pickup.'
                }
                compact
              />
            ) : (
              filteredParcels.map((parcel) => {
                const isSelected = parcel.id === selectedParcelId;

                return (
                  <div
                    key={parcel.id}
                    onClick={() => setSelectedParcelId(parcel.id)}
                    className={`p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-primary/10 border-l-4 border-primary pl-3'
                        : 'hover:bg-surface-container-low/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-data font-bold text-xs text-primary">
                        {parcel.trackingNumber || `#${parcel.id}`}
                      </span>
                      <StatusBadge status={parcel.status} />
                    </div>

                    <div className="text-xs text-on-surface font-medium truncate">
                      From: {parcel.senderName} → {parcel.receiverName}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-secondary">
                      <span>Driver: <strong className="text-on-surface">{parcel.driverName || 'Unassigned'}</strong></span>
                      <span className="tabular-nums">₹{Math.round(Number(parcel.totalFare || 0))}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side: Map & Telemetry Dashboard */}
        <div className="lg:col-span-8 space-y-4">
          {/* Map Container */}
          <div className="app-card overflow-hidden h-[520px] relative">
            <MapView
              zoom={13}
              center={mapCenter}
              pickupLocation={pickupMarker}
              destination={dropMarker}
              drivers={mapDrivers}
              style={{ width: '100%', height: '100%' }}
            />

            {/* Map Telemetry Overlay */}
            <div className="absolute top-3 left-3 z-10 bg-surface/90 backdrop-blur-sm border border-outline-variant/60 rounded-xl p-2.5 text-xs shadow-soft space-y-1 max-w-xs">
              <div className="flex items-center gap-2 font-bold text-on-surface">
                <Icon name="radar" size={16} className="text-primary animate-spin" />
                <span>Active Tracking Radar</span>
              </div>
              {selectedTracking ? (
                <div className="text-[11px] text-secondary space-y-0.5">
                  <div className="truncate">Tracking: <strong className="font-mono-data text-on-surface">{selectedTracking.trackingNumber}</strong></div>
                  <div>Status: <span className="font-semibold text-on-surface">{selectedTracking.status}</span></div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400">Select an active parcel to focus radar.</div>
              )}
            </div>
          </div>

          {/* Active Courier Telemetry Bar */}
          {selectedTracking && (
            <div className="app-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                    <Icon name="local_shipping" size={22} />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-on-surface">
                      Delivery Manifest: {selectedTracking.trackingNumber}
                    </h4>
                    <p className="text-xs text-secondary">
                      Driver: <strong>{selectedTracking.driverName || 'Unassigned'}</strong> ({selectedTracking.driverPhone || 'No contact'})
                    </p>
                  </div>
                </div>

                {/* GPS Freshness Indicator */}
                <div className="flex items-center gap-2">
                  {activeDriverInfo ? (
                    activeDriverInfo.isFresh ? (
                      <div className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Live GPS ({activeDriverInfo.ageLabel})</span>
                      </div>
                    ) : (
                      <div className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5">
                        <Icon name="warning" size={14} />
                        <span>GPS Stale ({activeDriverInfo.ageLabel})</span>
                      </div>
                    )
                  ) : (
                    <div className="px-3 py-1 rounded-full bg-surface-container border border-outline-variant/60 text-slate-500 text-xs font-semibold flex items-center gap-1.5">
                      <Icon name="location_off" size={14} />
                      <span>Driver Location Unavailable</span>
                    </div>
                  )}

                  <button
                    onClick={() => navigate(`/parcels/${selectedTracking.id}`)}
                    className="app-button app-button-secondary px-3 py-1 text-xs font-semibold rounded-lg flex items-center gap-1"
                  >
                    <span>Full Details</span>
                    <Icon name="chevron_right" size={14} />
                  </button>
                </div>
              </div>

              {/* Waypoints strip */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400 text-[11px] uppercase">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Pickup Address</span>
                  </div>
                  <p className="text-on-surface font-medium leading-snug">{selectedTracking.pickupAddress}</p>
                </div>

                <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/40 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-rose-600 dark:text-rose-400 text-[11px] uppercase">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Destination Address</span>
                  </div>
                  <p className="text-on-surface font-medium leading-snug">{selectedTracking.dropAddress}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
