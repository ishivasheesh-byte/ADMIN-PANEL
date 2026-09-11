import Icon from './Icon'

export function LoadingState({ label = 'Loading data…', rows = 4 }) {
  return (
    <div className="space-y-3 p-6" role="status" aria-label={label}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex animate-pulse items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-surface-container-high" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/5 rounded bg-surface-container-high" />
            <div className="h-3 w-3/5 rounded bg-surface-container-low" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ title = 'Nothing to show yet', description = 'Try adjusting your filters or check back later.', icon = 'inbox', action }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-container-low text-secondary">
        <Icon name={icon} size={24} />
      </div>
      <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-5 text-on-surface-variant">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ title = 'Unable to load this view', description = 'Something went wrong while contacting the server.', onRetry }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-error-container text-error">
        <Icon name="cloud_off" size={24} />
      </div>
      <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-5 text-on-surface-variant">{description}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="app-button app-button-secondary mt-4 px-4">
          Try again
        </button>
      )}
    </div>
  )
}
