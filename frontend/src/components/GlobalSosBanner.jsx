import { useNavigate, useLocation } from 'react-router-dom';
import { useSos } from '../contexts/SosContext';
import Icon from './Icon';

export default function GlobalSosBanner() {
  const { activeCount, lastAlert, alarmState, unlockAudio, toggleMute } = useSos();
  const navigate = useNavigate();
  const location = useLocation();

  if (activeCount <= 0) return null;

  const isAlreadyOnSos = location.pathname === '/sos-alerts';

  const rideDetail = lastAlert
    ? lastAlert.rideNumber || (lastAlert.rideId ? `#${lastAlert.rideId}` : '')
    : '';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="relative z-40 shrink-0 border-b-2 border-red-500/80 bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white shadow-xl transition-all duration-300 lg:ml-[260px]"
    >
      {/* Top flashing emergency line */}
      <div className="h-1 w-full bg-gradient-to-r from-red-400 via-amber-300 to-red-400 animate-pulse" />

      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-6 sm:py-3">
        {/* Left: Emergency Icon & Text */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-900/70 border border-red-400/40 shadow-inner">
            <span className="text-base animate-bounce">🚨</span>
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-black tracking-wide uppercase text-white drop-shadow-sm">
                🚨 SOS EMERGENCY — {activeCount} {activeCount === 1 ? 'ALERT REQUIRES' : 'ALERTS REQUIRE'} ATTENTION
              </span>
              {rideDetail && (
                <span className="hidden md:inline-flex items-center rounded-md bg-red-950/60 px-2 py-0.5 text-[11px] font-semibold text-red-100 border border-red-400/30">
                  Ride {rideDetail}
                  {lastAlert?.reason ? ` • ${lastAlert.reason}` : ''}
                </span>
              )}
            </div>
            <p className="text-[11px] text-red-100/90 font-medium truncate max-w-xl">
              Distress alert triggered requiring immediate administrative intervention.
            </p>
          </div>
        </div>

        {/* Right: Audio Status & Navigation Action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
          {/* Autoplay fallback prompt */}
          {alarmState.isAutoplayBlocked ? (
            <button
              onClick={unlockAudio}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 shadow-md transition-all hover:bg-amber-300 active:scale-95 animate-pulse"
              title="Browser autoplay policy paused sound. Click here to enable the emergency alarm."
            >
              <Icon name="volume_off" size={16} />
              <span>Click to Enable Sound</span>
            </button>
          ) : (
            <button
              onClick={toggleMute}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors border ${
                alarmState.isMuted
                  ? 'bg-red-950/70 border-red-400/40 text-red-200 hover:bg-red-900/80'
                  : 'bg-red-900/50 border-red-300/40 text-white hover:bg-red-900/70'
              }`}
              title={alarmState.isMuted ? 'Unmute Emergency Alarm' : 'Mute Emergency Alarm Audio'}
            >
              <Icon name={alarmState.isMuted ? 'volume_off' : 'volume_up'} size={16} />
              <span className="hidden sm:inline">{alarmState.isMuted ? 'Unmute' : 'Mute'}</span>
            </button>
          )}

          {/* Action button: Navigate to SOS without forcing automatic redirect */}
          {!isAlreadyOnSos ? (
            <button
              onClick={() => navigate('/sos-alerts')}
              className="group inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-black uppercase tracking-wider text-red-700 shadow-md transition-all hover:bg-red-50 hover:shadow-lg active:scale-95"
            >
              <span>VIEW SOS</span>
              <Icon
                name="arrow_forward"
                size={16}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-xl bg-red-950/50 px-3 py-1.5 text-[11px] font-bold text-red-200 border border-red-400/30">
              <Icon name="visibility" size={15} />
              <span>Viewing SOS Page</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
