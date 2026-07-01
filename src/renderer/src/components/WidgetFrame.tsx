import { useRef } from 'react'
import type { WidgetInstance } from '@shared/widgets'
import { WIDGET_META } from '@shared/widgets'

/**
 * Chrome around every widget: glass panel, drag header + close button and a
 * resize handle that appear only while the overlay is interactive. Hovering
 * any part of the frame triggers hover-interactivity (data-interactive), so
 * the chrome reveals itself naturally as the pointer arrives.
 */

interface WidgetFrameProps {
  instance: WidgetInstance
  interactive: boolean
  onMove: (x: number, y: number) => void
  onResize: (w: number, h: number) => void
  onDragEnd: () => void
  onRemove: () => void
  children: React.ReactNode
}

export default function WidgetFrame({
  instance,
  interactive,
  onMove,
  onResize,
  onDragEnd,
  onRemove,
  children
}: WidgetFrameProps): React.JSX.Element {
  const meta = WIDGET_META[instance.type]
  const dragState = useRef<{ mode: 'move' | 'resize'; startX: number; startY: number; ox: number; oy: number } | null>(
    null
  )

  const beginDrag = (e: React.PointerEvent, mode: 'move' | 'resize'): void => {
    e.preventDefault()
    ;(e.target as Element).setPointerCapture(e.pointerId)
    dragState.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      ox: mode === 'move' ? instance.x : instance.w,
      oy: mode === 'move' ? instance.y : instance.h
    }
  }

  const onPointerMove = (e: React.PointerEvent): void => {
    const drag = dragState.current
    if (!drag) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (drag.mode === 'move') {
      const x = Math.min(Math.max(0, drag.ox + dx), window.innerWidth - instance.w)
      const y = Math.min(Math.max(0, drag.oy + dy), window.innerHeight - instance.h)
      onMove(Math.round(x), Math.round(y))
    } else {
      const w = Math.min(Math.max(meta.minSize.w, drag.ox + dx), window.innerWidth - instance.x)
      const h = Math.min(Math.max(meta.minSize.h, drag.oy + dy), window.innerHeight - instance.y)
      onResize(Math.round(w), Math.round(h))
    }
  }

  const endDrag = (e: React.PointerEvent): void => {
    if (!dragState.current) return
    dragState.current = null
    ;(e.target as Element).releasePointerCapture(e.pointerId)
    onDragEnd()
  }

  return (
    <div
      data-interactive
      className="glass absolute overflow-hidden"
      style={{ left: instance.x, top: instance.y, width: instance.w, height: instance.h }}
    >
      {/* drag header — only interactable when the overlay is */}
      <div
        onPointerDown={(e) => interactive && beginDrag(e, 'move')}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        className="absolute inset-x-0 top-0 z-10 flex h-6 items-center justify-between px-2.5 transition-opacity"
        style={{
          opacity: interactive ? 1 : 0,
          cursor: interactive ? 'grab' : 'default',
          background: 'linear-gradient(to bottom, rgb(0 0 0 / 0.25), transparent)'
        }}
      >
        <span className="mono text-[9px] tracking-[0.3em] text-[var(--j-text-faint)]">
          {meta.title.toUpperCase()}
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onRemove}
          className="cursor-pointer border-0 bg-transparent p-0 text-[11px] leading-none text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
          title="Remove widget"
        >
          ✕
        </button>
      </div>

      <div className="h-full w-full">{children}</div>

      {/* resize handle */}
      <div
        onPointerDown={(e) => interactive && beginDrag(e, 'resize')}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        className="absolute bottom-0 right-0 z-10 h-4 w-4 transition-opacity"
        style={{ opacity: interactive ? 1 : 0, cursor: interactive ? 'nwse-resize' : 'default' }}
      >
        <svg width="16" height="16" className="absolute bottom-0.5 right-0.5">
          <path d="M14 6 L6 14 M14 10 L10 14" stroke="var(--j-text-faint)" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  )
}
