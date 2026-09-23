export function TableSkeleton({ rows = 5, cols = 6 }) {
  return (
    <div className="animate-pulse divide-y divide-outline-variant/50">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="px-5 py-4 flex items-center gap-4">
          {Array.from({ length: cols }).map((_, cIdx) => (
            <div
              key={cIdx}
              className={`h-4 bg-surface-container-high rounded-md ${
                cIdx === 0
                  ? 'w-24 shrink-0'
                  : cIdx === 1
                  ? 'w-36 flex-1'
                  : cIdx === cols - 1
                  ? 'w-16 ml-auto shrink-0'
                  : 'w-24'
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function CardSkeleton({ count = 4, className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4' }) {
  return (
    <div className={`animate-pulse ${className}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="app-card p-5 space-y-3">
          <div className="flex justify-between items-center">
            <div className="h-3 w-20 bg-surface-container-high rounded" />
            <div className="h-9 w-9 bg-surface-container-high rounded-xl" />
          </div>
          <div className="h-7 w-28 bg-surface-container-high rounded" />
          <div className="h-3 w-36 bg-surface-container-high rounded" />
        </div>
      ))}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 max-w-[1800px] mx-auto space-y-6 animate-pulse">
      {/* Header skeleton */}
      <div className="flex items-center justify-between pb-2">
        <div className="space-y-2">
          <div className="h-7 w-48 bg-surface-container-high rounded-lg" />
          <div className="h-4 w-72 bg-surface-container-high rounded" />
        </div>
        <div className="h-10 w-32 bg-surface-container-high rounded-xl" />
      </div>

      {/* KPI Cards skeleton */}
      <CardSkeleton count={4} />

      {/* Table skeleton */}
      <div className="app-card overflow-hidden">
        <div className="p-4 border-b border-outline-variant/60 flex justify-between items-center">
          <div className="h-5 w-32 bg-surface-container-high rounded" />
          <div className="h-8 w-44 bg-surface-container-high rounded-lg" />
        </div>
        <TableSkeleton rows={6} cols={6} />
      </div>
    </div>
  )
}

TableSkeleton.Table = TableSkeleton
TableSkeleton.Card = CardSkeleton
TableSkeleton.Page = PageSkeleton

export default TableSkeleton
