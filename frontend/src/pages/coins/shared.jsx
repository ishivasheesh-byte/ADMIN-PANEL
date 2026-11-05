import { useState, useEffect } from 'react'
import api from '../../lib/api'
import { CoinsComplianceBanner } from '../../components/ComplianceBadge'
import Icon from '../../components/Icon'
import PageHeader from '../../components/PageHeader'

export const number = (value) => value === null || value === undefined || value === '' ? '—' : new Intl.NumberFormat('en-IN').format(Number(value))

export const payload = (response) => response.data?.data ?? response.data

export function useResource(path, refresh = 0) {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  useEffect(() => {
    let active = true
    setState((prev) => ({ ...prev, loading: true, error: '' }))
    api.get(path)
      .then((response) => active && setState({ loading: false, data: payload(response), error: '' }))
      .catch((error) => active && setState({ loading: false, data: null, error: error.response?.data?.message || 'Unable to load Coins data.' }))
    return () => { active = false }
  }, [path, refresh])
  return state
}

export function extractRows(data) {
  if (Array.isArray(data)) return data
  return data?.rows || data?.items || data?.results || data?.accounts || data?.events || []
}

export function CurrencyNoticeBanner({ compact = false }) {
  return <CoinsComplianceBanner compact={compact} />
}

export function LevelBadge({ level, audience = 'customer' }) {
  const name = String(level || 'Starter').trim()
  const lower = name.toLowerCase()

  let style = 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
  let icon = 'military_tech'

  if (lower.includes('pro')) {
    style = 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-700'
    icon = 'workspace_premium'
  } else if (lower.includes('gold') || lower.includes('trusted')) {
    style = 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700'
    icon = 'stars'
  } else if (lower.includes('silver') || lower.includes('active')) {
    style = 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-700'
    icon = 'verified'
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${style}`}>
      <Icon name={icon} size={14} className="shrink-0" />
      {name}
    </span>
  )
}

export function Section({ title, description, actions, children, className = '' }) {
  return (
    <section className={`app-card p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-outline-variant/40 pb-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-on-surface">{title}</h2>
          {description && <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-secondary">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

export function Page({ title, description, icon, children, actions }) {
  return (
    <main className="app-page max-w-[1800px] mx-auto space-y-6 px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 lg:py-6">
      <PageHeader title={title} description={description} icon={icon} actions={actions} />
      {children}
    </main>
  )
}
