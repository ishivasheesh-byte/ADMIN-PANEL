import Icon from './Icon'

export default function PageHeader({ title, description, icon, actions, eyebrow, badge }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-1">
      <div className="flex min-w-0 items-start gap-3.5">
        {icon && (
          <div className="brand-gradient hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-soft text-white sm:flex">
            <Icon name={icon} size={22} />
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="brand-gradient-text mb-1 text-[11px] font-bold uppercase tracking-[0.14em]">
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] lg:text-[30px] font-bold tracking-tight text-on-surface leading-tight">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-container text-secondary border border-outline-variant/60">
                {badge}
              </span>
            )}
          </div>
          {description && (
            <p className="mt-1 max-w-3xl text-sm sm:text-[15px] text-secondary font-normal sm:font-medium leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:self-center">
          {actions}
        </div>
      )}
    </div>
  )
}

