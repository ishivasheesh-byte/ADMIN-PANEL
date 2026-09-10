import { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react'

const ToastContext = createContext(null)

const TOAST_COLORS = {
  new_ride:            { border: '#3B82F6', bg: '#EFF6FF' },
  ride_accepted:       { border: '#22C55E', bg: '#F0FDF4' },
  ride_started:        { border: '#F97316', bg: '#FFF7ED' },
  ride_completed:      { border: '#22C55E', bg: '#F0FDF4' },
  ride_cancelled:      { border: '#EF4444', bg: '#FEF2F2' },
  driver_registered:   { border: '#3B82F6', bg: '#EFF6FF' },
  driver_approved:     { border: '#22C55E', bg: '#F0FDF4' },
  driver_rejected:     { border: '#EF4444', bg: '#FEF2F2' },
  driver_document_uploaded: { border: '#A855F7', bg: '#FAF5FF' },
  customer_complaint:  { border: '#F97316', bg: '#FFF7ED' },
  complaint_resolved:  { border: '#22C55E', bg: '#F0FDF4' },
  payment_received:    { border: '#22C55E', bg: '#F0FDF4' },
  payment_failed:      { border: '#EF4444', bg: '#FEF2F2' },
  payment_refunded:    { border: '#F97316', bg: '#FFF7ED' },
  subscription_purchased: { border: '#A855F7', bg: '#FAF5FF' },
  subscription_expired:   { border: '#F97316', bg: '#FFF7ED' },
  wallet_recharge:     { border: '#3B82F6', bg: '#EFF6FF' },
  coupon_created:      { border: '#14B8A6', bg: '#F0FDFA' },
  coupon_expired:      { border: '#F97316', bg: '#FFF7ED' },
  system_alert:        { border: '#F59E0B', bg: '#FFFBEB' },
  server_error:        { border: '#DC2626', bg: '#FEF2F2' },
  admin_login:         { border: '#6366F1', bg: '#EEF2FF' },
  maintenance:         { border: '#F59E0B', bg: '#FFFBEB' },
}

const TYPE_ICONS = {
  new_ride:            'local_taxi',
  ride_accepted:       'check_circle',
  ride_started:        'play_arrow',
  ride_completed:      'flag',
  ride_cancelled:      'cancel',
  driver_registered:   'person_add',
  driver_approved:     'verified',
  driver_rejected:     'person_off',
  driver_document_uploaded: 'badge',
  customer_complaint:  'support_agent',
  complaint_resolved:  'checklist',
  payment_received:    'payments',
  payment_failed:      'payment',
  payment_refunded:    'currency_rupee',
  subscription_purchased: 'card_membership',
  subscription_expired:   'card_membership',
  wallet_recharge:     'account_balance_wallet',
  coupon_created:      'local_offer',
  coupon_expired:      'sell',
  system_alert:        'warning',
  server_error:        'bug_report',
  admin_login:         'login',
  maintenance:         'construction',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timerRefs = useRef({})

  const removeToast = useCallback((id) => {
    if (timerRefs.current[id]) {
      clearTimeout(timerRefs.current[id])
      delete timerRefs.current[id]
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const addToast = useCallback(({ type, title, message, targetUrl, targetId, priority, actionLabel }) => {
    const id = Date.now() + Math.random()
    const colors = TOAST_COLORS[type] || { border: '#6B7280', bg: '#F9FAFB' }
    const icon = TYPE_ICONS[type] || 'notifications'
    const isCritical = priority === 'critical'

    const toast = {
      id,
      type,
      icon,
      title,
      message,
      targetUrl,
      targetId,
      actionLabel,
      borderColor: colors.border,
      bgColor: colors.bg,
      isCritical,
      createdAt: Date.now(),
      remaining: 5000,
    }

    setToasts((prev) => {
      const next = [toast, ...prev]
      return next.length > 5 ? next.slice(0, 5) : next
    })

    if (!isCritical) {
      timerRefs.current[id] = setTimeout(() => removeToast(id), 5000)
    }

    return id
  }, [removeToast])

  const pauseToast = useCallback((id) => {
    if (timerRefs.current[id]) {
      clearTimeout(timerRefs.current[id])
      delete timerRefs.current[id]
    }
    setToasts((prev) => prev.map((t) =>
      t.id === id ? { ...t, remaining: t.remaining - (Date.now() - t.createdAt) } : t
    ))
  }, [])

  const resumeToast = useCallback((id) => {
    setToasts((prev) => {
      const toast = prev.find((t) => t.id === id)
      if (!toast || toast.isCritical) return prev
      const remaining = Math.max(toast.remaining - (Date.now() - toast.createdAt), 0)
      toast.createdAt = Date.now()
      toast.remaining = remaining
      timerRefs.current[id] = setTimeout(() => removeToast(id), remaining)
      return [...prev]
    })
  }, [removeToast])

  useEffect(() => {
    return () => {
      Object.values(timerRefs.current).forEach(clearTimeout)
    }
  }, [])

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, pauseToast, resumeToast }}>
      {children}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
