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
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-secondary truncate">
                {displayTitle}
              </span>
              {live && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE
                </span>
              )}
              {badge && (
                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300">
                  {badge}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-2xl sm:text-[28px] lg:text-[30px] font-bold tracking-tight text-on-surface tabular-nums leading-none">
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
                className="w-6 h-6 rounded-full flex items-center justify-center text-secondary/70 hover:text-on-surface hover:bg-surface-container transition-colors"
                title="More info"
              >
                <span className="text-xs font-bold leading-none">i</span>
              </button>
            )}
            {icon && (
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconColor}`}
              >
                <Icon name={icon} size={20} />
              </div>
            )}
          </div>
        </div>

        {sub && (
          <p className="mt-1.5 text-xs text-secondary leading-relaxed">
            {sub}
          </p>
        )}
      </div>

      {footer && footer.length > 0 && (
        <div className="mt-4 pt-3.5 border-t border-outline-variant/60 flex items-center gap-4">
          {footer.map((f, i) => (
            <div key={i} className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-secondary/80 truncate">
                {f.label}
              </p>
              <p className={`text-xs font-bold mt-0.5 tabular-nums ${f.valColor || 'text-on-surface'}`}>
                {f.val ?? '—'}
              </p>
            </div>
          )).reduce((acc, el, i) => {
            if (i > 0) {
              acc.push(
                <div key={`sep-${i}`} className="w-px h-6 bg-outline-variant/50 shrink-0" />
              )
            }
            acc.push(el)
            return acc
          }, [])}
        </div>
      )}

      {showInfo && info && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 p-3 rounded-xl bg-surface-container-low border border-outline-variant/70 text-xs text-on-surface-variant leading-relaxed whitespace-pre-line"
        >
          {info}
        </div>
      )}
    </div>
  )
}
