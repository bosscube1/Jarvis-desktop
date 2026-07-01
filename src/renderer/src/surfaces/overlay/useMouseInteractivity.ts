import { useEffect, useRef } from 'react'
import type { OverlayState } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'

/**
 * Hover-driven click-through control.
 *
 * The overlay window is click-through with `forward: true`, so the DOM keeps
 * receiving mouse-move events even in ambient mode. Whenever the pointer
 * enters an element marked `data-interactive`, we ask the main process to
 * accept mouse input; when it leaves, we release it. Pinned mode (hotkey)
 * bypasses all of this in the main process.
 *
 * Escape releases pinned interactive mode.
 */

export function useMouseInteractivity(state: OverlayState): void {
  const wantRef = useRef(false)

  useEffect(() => {
    const onMove = (e: MouseEvent): void => {
      const target = e.target as Element | null
      const want = !!target?.closest?.('[data-interactive]')
      if (want !== wantRef.current) {
        wantRef.current = want
        void jarvis.invoke('overlay:setInteractive', want)
      }
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  const pinned = state.pinned
  useEffect(() => {
    if (!pinned) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        void jarvis.invoke('overlay:togglePinned')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pinned])
}
