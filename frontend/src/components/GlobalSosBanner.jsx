import { useNavigate, useLocation } from 'react-router-dom';
import { useSos } from '../contexts/SosContext';
import { useSidebar } from '../contexts/SidebarContext';
import Icon from './Icon';

export default function GlobalSosBanner() {
  const { activeCount, lastAlert, alarmState, unlockAudio, toggleMute } = useSos();
  const { isCollapsed } = useSidebar();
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
      className={`relative z-40 shrink-0 border-b border-red-500/80 bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white shadow-md transition-all duration-300 ease-in-out ${
        isCollapsed ? 'lg:ml-20' : 'lg:ml-64'
      }`}
    >
      {/* Top emergency pulse line */}
      <div className="h-[2px] w-full bg-gradient-to-r from-red-400 via-amber-300 to-red-400 animate-pulse" />

      <div className="flex items-center justify-between gap-2.5 px-3 py-1.5 sm:px-6 sm:py-2">
        {/* Left: Compact Emergency Pill & Context */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-red-950/80 border border-red-400/40 shadow-inner">
            <span className="text-xs">🚨</span>
            <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="text-xs font-black tracking-wide uppercase text-white whitespace-nowrap">
              SOS EMERGENCY ({activeCount})
            </span>
            {rideDetail && (
              <span className="inline-flex items-center rounded-md bg-red-950/60 px-2 py-0.5 text-[11px] font-semibold text-red-100 border border-red-400/30 truncate max-w-[200px] sm:max-w-none">
                Ride {rideDetail}
                {lastAlert?.reason ? ` • ${lastAlert.reason}` : ''}
              </span>
            )}
            <span className="hidden xl:inline text-[11px] text-red-100/80 truncate">
              Immediate admin action required
            </span>
          </div>
        </div>

        {/* Right: Audio Controls & Navigation Button */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {alarmState.isAutoplayBlocked ? (
            <button
              onClick={unlockAudio}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-sm transition-all hover:bg-amber-300 active:scale-95 animate-pulse"
              title="Click to enable sound"
            >
              <Icon name="volume_off" size={14} />
              <span>Enable Sound</span>
            </button>
          ) : (
            <button
              onClick={toggleMute}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors border ${
                alarmState.isMuted
                  ? 'bg-red-950/70 border-red-400/40 text-red-200 hover:bg-red-900/80'
                  : 'bg-red-900/50 border-red-300/40 text-white hover:bg-red-900/70'
              }`}
              title={alarmState.isMuted ? 'Unmute Emergency Alarm' : 'Mute Emergency Alarm'}
            >
              <Icon name={alarmState.isMuted ? 'volume_off' : 'volume_up'} size={14} />
              <span className="hidden sm:inline">{alarmState.isMuted ? 'Unmute' : 'Mute'}</span>
            </button>
          )}

          {!isAlreadyOnSos ? (
            <button
              onClick={() => navigate('/sos-alerts')}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-[11px] font-black uppercase tracking-wider text-red-700 shadow-sm transition-all hover:bg-red-50 hover:shadow active:scale-95"
            >
              <span>VIEW SOS</span>
              <Icon
                name="arrow_forward"
                size={14}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-lg bg-red-950/50 px-2.5 py-1 text-[11px] font-bold text-red-200 border border-red-400/30">
              <Icon name="visibility" size={14} />
              <span>Viewing SOS</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
