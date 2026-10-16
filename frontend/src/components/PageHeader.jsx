import Icon from './Icon'

export default function PageHeader({ title, description, subtitle, icon, actions, eyebrow, badge }) {
  // Keep both names working while pages converge on a single header API.
  const supportingText = description ?? subtitle
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-1">
      <div className="flex min-w-0 items-start gap-3.5">
        {icon && (
          <div className="brand-gradient hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-soft text-white sm:flex">
            <Icon name={icon} size={24} />
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="brand-gradient-text mb-1 text-xs font-bold uppercase tracking-[0.14em]">
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {badge}
              </span>
            )}
          </div>
          {supportingText && (
            <p className="mt-1.5 max-w-3xl text-sm sm:text-base text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
              {supportingText}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:justify-end sm:self-center">
          {actions}
        </div>
      )}
    </div>
  )
}

