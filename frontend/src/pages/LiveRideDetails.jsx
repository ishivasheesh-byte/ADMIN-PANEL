import Icon from '../components/Icon'
import { HEALTH_CONFIG, STATUS_COLORS, formatDuration, genderBadge, timeAgo } from './LiveRidesUtils'
import { formatTime } from '../lib/formatDate'

export default function LiveRideDetails({
  selectedRide,
  selectedRideDetail,
  selectedTimeline,
  routeSummary,
  routeProgress,
  triggeringSos,
  setOrigin,
  setDestination,
  setRouteData,
  setSelectedDriverId,
  setSelectedRide,
  setSideTab,
  handleAcknowledgeAlert,
  handleCancelRide,
  handleResolveAlert,
  handleResolveSos,
  handleTriggerSos,
}) {
  return (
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
                    {item.timestamp ? formatTime(new Date(item.timestamp)) : ''}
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
                    {log.timestamp ? formatTime(new Date(log.timestamp)) : ''}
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
  )
}

