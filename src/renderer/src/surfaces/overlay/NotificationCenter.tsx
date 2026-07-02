import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import type { NotificationItem, NotificationKind } from '@shared/notifications'
import { jarvis } from '@renderer/lib/jarvis'

/**
 * Notification center — a right-edge slide-over inside the overlay, opened
 * from the status-strip bell. Shows history, marks read on open.
 */

const KIND_COLOR: Record<NotificationKind, string> = {
  info: 'var(--j-primary)',
  success: 'var(--j-good)',
  warn: 'var(--j-warn)',
  danger: 'var(--j-danger)'
}

function timeAgo(at: number): string {
  const mins = Math.max(1, Math.round((Date.now() - at) / 60_000))
  if (mins < 60) return `${mins}m`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}

interface NotificationCenterProps {
  open: boolean
  onClose: () => void
}

export default function NotificationCenter({ open, onClose }: NotificationCenterProps): React.JSX.Element {
  const [items, setItems] = useState<NotificationItem[]>([])

  useEffect(() => {
    if (!open) return
    void jarvis.invoke('notify:list').then(setItems)
    void jarvis.invoke('notify:markAllRead')
    const unsubscribe = jarvis.on('notify:changed', () => {
      void jarvis.invoke('notify:list').then(setItems)
    })
    return unsubscribe
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-interactive
          initial={{ x: 380, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 380, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 34 }}
          className="glass glass-glow absolute right-3 top-14 bottom-14 flex w-[340px] flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-[var(--j-glass-border)] px-4 py-2.5">
            <span className="mono text-[10px] tracking-[0.3em] text-[var(--j-primary)]">NOTIFICATIONS</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void jarvis.invoke('notify:clear').then(setItems)}
                className="mono cursor-pointer border-0 bg-transparent p-0 text-[9px] tracking-[0.2em] text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
              >
                CLEAR
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-[var(--j-text-faint)] hover:text-[var(--j-text)]"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2 py-2">
            {items.length === 0 && (
              <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
                ALL QUIET
              </div>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => item.openTarget && void jarvis.invoke('notify:open', item.openTarget)}
                className="flex w-full items-start gap-2.5 rounded-lg border-0 bg-transparent px-2.5 py-2 text-left hover:bg-[rgb(255_255_255/0.04)]"
                style={{ cursor: item.openTarget ? 'pointer' : 'default' }}
              >
                <span
                  className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: KIND_COLOR[item.kind], opacity: item.read ? 0.4 : 1 }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px]" style={{ color: item.read ? 'var(--j-text-dim)' : 'var(--j-text)' }}>
                    {item.title}
                  </div>
                  {item.body && (
                    <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[var(--j-text-faint)]">
                      {item.body}
                    </div>
                  )}
                </div>
                <span className="mono shrink-0 pt-0.5 text-[8px] tracking-[0.15em] text-[var(--j-text-faint)]">
                  {timeAgo(item.createdAt)}
                </span>
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
