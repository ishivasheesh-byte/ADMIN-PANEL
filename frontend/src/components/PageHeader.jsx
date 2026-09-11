import Icon from './Icon'

export default function PageHeader({ title, description, icon, actions, eyebrow }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <div className="brand-gradient hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-soft sm:flex">
            <Icon name={icon} size={21} />
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="brand-gradient-text mb-1 text-[11px] font-bold uppercase tracking-[0.14em]">{eyebrow}</p>}
          <h1 className="text-2xl font-semibold tracking-tight text-on-surface sm:text-[28px]">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm leading-6 text-on-surface-variant">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
