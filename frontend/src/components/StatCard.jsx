import { useState } from 'react'
import Icon from './Icon'

export default function StatCard({
  title,
  label,
  value,
  sub,
  icon,
  iconBg = 'bg-surface-container text-secondary',
  iconColor = '',
  live = false,
  badge = null,
  footer = null,
  info = null,
  trend = null,
  onClick = null,
  className = '',
}) {
  const [showInfo, setShowInfo] = useState(false)
  const displayTitle = title || label

  return (
    <div
      onClick={onClick}
      className={`app-card p-5 sm:p-6 transition-all duration-200 relative flex flex-col justify-between ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-card-hover' : ''
      } ${className}`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 leading-tight">
                {displayTitle}
              </span>
              {live && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40 text-[11px] font-bold shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              )}
              {badge && (
                typeof badge === 'string' ? (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/40 shrink-0">
                    {badge}
                  </span>
                ) : (
                  <span className="shrink-0">{badge}</span>
                )
              )}
            </div>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="text-2xl sm:text-[28px] lg:text-[32px] font-bold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
                {value ?? '—'}
              </span>
              {trend && (
                <span
                  className={`inline-flex items-center text-xs font-semibold tabular-nums ${
                    trend.direction === 'up'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  <Icon
                    name={trend.direction === 'up' ? 'trending_up' : 'trending_down'}
                    size={15}
                    className="mr-0.5"
                  />
                  {trend.value}%
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {info && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowInfo(!showInfo)
                }}
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="More info"
              >
                <span className="text-xs font-bold leading-none">i</span>
              </button>
            )}
            {icon && (
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconColor}`}
              >
                <Icon name={icon} size={22} />
              </div>
            )}
          </div>
        </div>

        {sub && (
          <p className="mt-2 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed font-normal">
            {sub}
          </p>
        )}
      </div>

      {footer && footer.length > 0 && (
        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-2">
          {footer.map((f, i) => (
            <div key={i} className="min-w-0">
              <p
                className="text-xs font-medium tracking-tight text-slate-400 dark:text-slate-500 truncate block"
                title={f.label}
              >
                {f.label}
              </p>
              <p className={`text-xs sm:text-sm font-bold mt-0.5 tabular-nums ${f.valColor || 'text-slate-800 dark:text-slate-200'}`}>
                {f.val ?? '—'}
              </p>
            </div>
          ))}
        </div>
      )}

      {showInfo && info && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line"
        >
          {info}
        </div>
      )}
    </div>
  )
}
