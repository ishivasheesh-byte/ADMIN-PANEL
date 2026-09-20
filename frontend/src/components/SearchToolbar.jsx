import Icon from './Icon'

export default function SearchToolbar({
  searchQuery,
  value,
  search,
  onSearchChange,
  onChange,
  onSearch,
  placeholder = 'Search...',
  filters = null,
  actions = null,
  children = null,
  className = '',
}) {
  const query = searchQuery ?? value ?? search ?? ''
  const handleChange = onSearchChange || onChange || onSearch

  return (
    <div
      className={`app-card p-3 sm:p-4 mb-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${className}`}
    >
      {/* Search Input */}
      {handleChange !== undefined && (
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Icon
            name="search"
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            placeholder={placeholder}
            className="app-input w-full pl-10 pr-9 py-2 text-[13.5px] bg-surface-container-low border border-outline-variant/70 rounded-xl focus:border-primary focus:bg-surface transition-all outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => handleChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface p-0.5 rounded-full"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
      )}

      {/* Filter controls & custom children */}
      <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:justify-start">
        {filters}
        {children}
      </div>

      {/* Action buttons (Export, Add, etc.) */}
      {actions && (
        <div className="flex shrink-0 items-center gap-2 sm:self-center">
          {actions}
        </div>
      )}
    </div>
  )
}
