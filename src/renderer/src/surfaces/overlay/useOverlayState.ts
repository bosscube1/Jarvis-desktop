import { useEffect, useState } from 'react'
import type { OverlayState } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'

const INITIAL: OverlayState = { visible: true, interactive: false, pinned: false }

/** Live overlay state (visible / interactive / pinned) from the main process. */
export function useOverlayState(): OverlayState {
  const [state, setState] = useState<OverlayState>(INITIAL)

  useEffect(() => {
    let mounted = true
    void jarvis.invoke('overlay:getState').then((s) => {
      if (mounted) setState(s)
    })
    const unsubscribe = jarvis.on('overlay:state', setState)
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  return state
}
