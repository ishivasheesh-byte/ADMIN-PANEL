import { useState, useEffect, useRef } from 'react'
import Icon from './Icon'

export const NON_MONETARY_POLICY_TEXT =
  '100 Torkk Coins → Up to ₹10 in eligible platform benefits (ride discounts, parcel delivery waivers, partner vouchers). Coins are loyalty rewards and must never be implemented as withdrawable cash or converted to bank payouts.'

/**
 * ComplianceBadge
 * A subtle, header or inline badge that opens an informative popover/tooltip
 * explaining the non-monetary closed-loop loyalty policy.
 */
export function ComplianceBadge({
  label = 'Non-Monetary Loyalty Policy',
  tooltip = NON_MONETARY_POLICY_TEXT,
  compact = false,
  variant = 'subtle', // 'subtle' | 'pill' | 'header' | 'outline'
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [open])

  const getVariantStyles = () => {
    switch (variant) {
      case 'pill':
        return 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/30'
      case 'header':
        return 'bg-surface-container hover:bg-surface-container-high text-on-surface border-outline-variant/80'
      case 'outline':
        return 'border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
      case 'subtle':
      default:
        return 'bg-amber-500/10 hover:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/20'
    }
  }

  return (
    <div className={`relative inline-flex items-center ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all shadow-2xs cursor-pointer ${getVariantStyles()}`}
        title="Click to view Non-Monetary Loyalty Policy"
        aria-label="Non-Monetary Loyalty Policy"
      >
        <Icon name="info" size={compact ? 13 : 15} className="text-amber-600 dark:text-amber-400 shrink-0" />
        <span className={compact ? 'text-[11px]' : 'text-xs font-semibold'}>{label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-80 sm:w-96 rounded-2xl border border-amber-500/30 bg-surface p-4 text-xs shadow-xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-start justify-between gap-2 border-b border-outline-variant/60 pb-2.5 mb-2.5">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
              <Icon name="verified_user" size={16} />
              <span>Closed-Loop Loyalty Compliance</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-on-surface p-0.5 rounded-md cursor-pointer"
              aria-label="Close tooltip"
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <p className="text-slate-700 dark:text-slate-200 leading-relaxed font-normal">
            {tooltip}
          </p>

          <div className="mt-3 pt-2.5 border-t border-outline-variant/40 flex items-center justify-between text-[10px] text-slate-500">
            <span className="font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Non-Withdrawable
            </span>
            <span>Policy Ref: SEC-13 / Non-Cash</span>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * CoinsComplianceBanner
 * A banner that can be dismissed and remembers dismiss state in localStorage
 * so that users aren't burdened by static screen-clutter.
 */
export function CoinsComplianceBanner({
  compact = false,
  storageKey = 'dismissed_coins_compliance_banner',
  className = '',
}) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === 'true'
    } catch {
      return false
    }
  })

  const handleDismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(storageKey, 'true')
    } catch (e) {
      console.warn('Unable to persist banner dismiss state:', e)
    }
  }

  const handleRestore = () => {
    setDismissed(false)
    try {
      localStorage.removeItem(storageKey)
    } catch (e) {
      console.warn('Unable to reset banner dismiss state:', e)
    }
  }

  if (dismissed) {
    return (
      <div className={`flex items-center justify-end ${className}`}>
        <button
          type="button"
          onClick={handleRestore}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300/80 hover:text-amber-800 dark:hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 rounded-lg border border-amber-500/20 transition-colors cursor-pointer"
          title="Restore full compliance banner"
        >
          <Icon name="info" size={14} className="text-amber-600 dark:text-amber-400" />
          <span>Non-Monetary Loyalty Policy</span>
        </button>
      </div>
    )
  }

  return (
    <div
      className={`rounded-2xl border border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/20 text-amber-950 dark:text-amber-200 ${
        compact ? 'p-3 text-xs' : 'p-4 text-sm'
      } flex items-start justify-between gap-3 shadow-2xs transition-all animate-in fade-in duration-200 ${className}`}
    >
      <div className="flex items-start gap-3 flex-1">
        <Icon
          name="info"
          size={compact ? 18 : 22}
          className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
        />
        <div className="flex-1">
          <p className="font-semibold text-amber-950 dark:text-amber-100 text-xs sm:text-sm">
            Loyalty Coins ≠ Cash Balances (Strict Non-Monetary Separation)
          </p>
          <p className="mt-0.5 text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
            {NON_MONETARY_POLICY_TEXT}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        className="p-1 rounded-lg text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-100 hover:bg-amber-500/20 transition-colors shrink-0 cursor-pointer"
        title="Dismiss banner"
        aria-label="Dismiss banner"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  )
}

export default ComplianceBadge
