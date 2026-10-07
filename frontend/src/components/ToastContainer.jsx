import { useState, useEffect } from 'react'
import { useToast } from '../contexts/ToastContext'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon'

const PROGRESS_COLORS = {
  '#3B82F6': 'bg-blue-500',
  '#22C55E': 'bg-green-500',
  '#F97316': 'bg-orange-500',
  '#EF4444': 'bg-red-500',
  '#A855F7': 'bg-purple-500',
  '#14B8A6': 'bg-teal-500',
  '#F59E0B': 'bg-amber-500',
  '#DC2626': 'bg-red-600',
  '#6366F1': 'bg-indigo-500',
  '#6B7280': 'bg-gray-500',
}

function ProgressBar({ startTime, duration, isCritical, color }) {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (isCritical) return
    const id = setInterval(() => {
      setElapsed(Date.now() - startTime)
    }, 50)
    return () => clearInterval(id)
  }, [startTime, isCritical])

  if (isCritical) return null

  const pct = Math.max(0, 100 - (elapsed / duration) * 100)

  return (
    <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-200/60 rounded-b-xl overflow-hidden">
      <div
        className="h-full rounded-b-xl transition-all duration-100 ease-linear"
        style={{ width: `${pct}%`, backgroundColor: color || '#3B82F6' }}
      />
    </div>
  )
}

export default function ToastContainer() {
  const { toasts, removeToast, pauseToast, resumeToast } = useToast()
  const navigate = useNavigate()
  const [hoveredId, setHoveredId] = useState(null)

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-20 right-3 left-3 sm:left-auto sm:right-6 z-[9999] flex flex-col items-center sm:items-end gap-2 pointer-events-none max-h-[calc(100dvh-6rem)] overflow-y-auto">
      {toasts.map((toast) => {
        const isHovered = hoveredId === toast.id
        return (
          <div
            key={toast.id}
            onMouseEnter={() => { setHoveredId(toast.id); pauseToast(toast.id) }}
            onMouseLeave={() => { setHoveredId(null); resumeToast(toast.id) }}
            onClick={() => {
              if (toast.targetUrl) navigate(toast.targetUrl)
            }}
            className={`pointer-events-auto relative w-full max-w-[380px] rounded-xl shadow-xl border-l-4 overflow-hidden
              transition-all duration-300 ease-out cursor-pointer
              bg-white hover:shadow-2xl hover:scale-[1.01] active:scale-[0.99]
              ${isHovered ? 'shadow-2xl' : ''}
              animate-slide-in-right`}
            style={{ borderLeftColor: toast.borderColor, backgroundColor: toast.bgColor }}
          >
            <div className="flex items-start gap-3 p-4">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-white shadow-xs"
                style={{ backgroundColor: toast.borderColor }}
              >
                <Icon name={toast.icon} size={18} />
              </div>
              <div className="flex-1 min-w-0">
                {toast.title && (
                  <p className="text-sm font-bold text-slate-900 leading-tight">
                    {toast.title}
                  </p>
                )}
                {toast.message && toast.message !== toast.title && (
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed break-words">
                    {toast.message}
                  </p>
                )}
                {toast.actionLabel && (
                  <span
                    className="inline-block mt-1.5 text-xs font-semibold"
                    style={{ color: toast.borderColor }}
                  >
                    {toast.actionLabel} →
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); removeToast(toast.id) }}
                className="shrink-0 text-slate-400 hover:text-slate-700 transition-colors p-1 rounded-md hover:bg-black/5"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <ProgressBar
              startTime={toast.createdAt}
              duration={toast.remaining || 5000}
              isCritical={toast.isCritical}
              color={toast.borderColor}
            />
          </div>
        )
      })}
      <style>{`
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(100%) scale(0.95); }
          to   { opacity: 1; transform: translateX(0) scale(1); }
        }
        .animate-slide-in-right {
          animation: slideInRight 0.35s ease-out;
        }
      `}</style>
    </div>
  )
}
