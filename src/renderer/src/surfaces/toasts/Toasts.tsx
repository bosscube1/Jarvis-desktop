import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import type { NotificationItem, NotificationKind } from '@shared/notifications'
import { jarvis } from '@renderer/lib/jarvis'
import { useSettings } from '@renderer/state/settings'

/**
 * Toast stack surface (own click-through window). Toasts slide in from the
 * right, auto-dismiss with a progress line (hover pauses), and clicking one
 * opens its target. When the stack drains, the window hides itself.
 */

const KIND_COLOR: Record<NotificationKind, string> = {
  info: 'var(--j-primary)',
  success: 'var(--j-good)',
  warn: 'var(--j-warn)',
  danger: 'var(--j-danger)'
}

interface ActiveToast extends NotificationItem {
  expiresAt: number
}

export default function Toasts(): React.JSX.Element {
  const duration = useSettings((s) => s.settings.notifications.toastDurationMs)
  const [toasts, setToasts] = useState<ActiveToast[]>([])
  const hoveredRef = useRef(false)

  // hover-interactivity: pointer over any toast → window accepts clicks
  useEffect(() => {
    const onMove = (e: MouseEvent): void => {
      const over = !!(e.target as Element | null)?.closest?.('[data-toast]')
      if (over !== hoveredRef.current) {
        hoveredRef.current = over
        void jarvis.invoke('toasts:setInteractive', over)
      }
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  useEffect(
    () =>
      jarvis.on('notify:toast', (item) => {
        setToasts((current) => [
          { ...item, expiresAt: Date.now() + duration },
          ...current.slice(0, 4)
        ])
      }),
    [duration]
  )

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id))
  }, [])

  // expiry sweep (paused while hovered)
  useEffect(() => {
    if (toasts.length === 0) {
      void jarvis.invoke('toasts:empty')
      return
    }
    const interval = setInterval(() => {
      if (hoveredRef.current) {
        // extend everything while the user is reading
        setToasts((current) => current.map((t) => ({ ...t, expiresAt: Math.max(t.expiresAt, Date.now() + 1500) })))
        return
      }
      const now = Date.now()
      setToasts((current) => current.filter((t) => t.expiresAt > now))
    }, 250)
    return () => clearInterval(interval)
  }, [toasts.length])

  return (
    <div className="flex h-full flex-col items-end gap-2 overflow-hidden p-1">
      <AnimatePresence>
        {toasts.map((toast) => {
          const color = KIND_COLOR[toast.kind]
          const remaining = Math.max(0, toast.expiresAt - Date.now())
          return (
            <motion.button
              key={toast.id}
              data-toast
              type="button"
              layout
              initial={{ opacity: 0, x: 60, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.97, transition: { duration: 0.18 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={() => {
                if (toast.openTarget) void jarvis.invoke('notify:open', toast.openTarget)
                dismiss(toast.id)
              }}
              className="glass relative w-[340px] cursor-pointer overflow-hidden border-0 p-0 text-left"
              style={{ boxShadow: `0 8px 28px rgb(0 0 0 / 0.4), 0 0 16px ${color}22` }}
            >
              <div className="flex items-start gap-2.5 px-3.5 py-2.5">
                <span
                  className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: color, boxShadow: `0 0 8px ${color}` }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium text-[var(--j-text)]">{toast.title}</div>
                  {toast.body && (
                    <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--j-text-dim)]">
                      {toast.body}
                    </div>
                  )}
                  <div className="mono mt-1 text-[8px] tracking-[0.25em] text-[var(--j-text-faint)]">
                    {toast.source.toUpperCase()}
                  </div>
                </div>
                <span
                  onClick={(e) => {
                    e.stopPropagation()
                    dismiss(toast.id)
                  }}
                  className="px-1 text-[11px] leading-none text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
                >
                  ✕
                </span>
              </div>
              {/* remaining-time line */}
              <div
                className="absolute bottom-0 left-0 h-0.5 transition-[width] duration-300 ease-linear"
                style={{ width: `${(remaining / duration) * 100}%`, background: color, opacity: 0.7 }}
              />
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
