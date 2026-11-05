import Icon from '../components/Icon'
import { HEALTH_CONFIG, getGpsFreshness, STATUS_COLORS, timeAgo, checkGenderViolation, getStopDuration } from './LiveRidesUtils'

export default function LiveRideFleetCard({ ride, isSelected, onSelect }) {
  const genderViolation = checkGenderViolation(ride, ride.customer)
  const stopDuration = getStopDuration(ride)
  const isSearching = !ride.driverId || ride.status === 'searching' || ride.status === 'requested'

  return (
    <div
      onClick={onSelect}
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
}
