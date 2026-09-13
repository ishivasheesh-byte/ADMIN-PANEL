import Icon from './Icon'

export default function EmptyState({
  icon = 'search_off',
  title = 'No records found',
  description = 'There are no items matching your current filters or query.',
  actionText = null,
  onAction = null,
  compact = false,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-4 ${
        compact ? 'py-8' : 'py-14 sm:py-16'
      } ${className}`}
    >
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-surface-container flex items-center justify-center text-slate-700 dark:text-slate-300 mb-3.5 border border-outline-variant/50">
        <Icon name={icon} size={compact ? 24 : 28} />
      </div>
      <h3 className="text-sm sm:text-base font-bold text-on-surface">
        {title}
      </h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="app-button app-button-secondary mt-4 px-4 py-2 text-xs font-semibold rounded-xl"
        >
          {actionText}
        </button>
      )}
    </div>
  )
}
