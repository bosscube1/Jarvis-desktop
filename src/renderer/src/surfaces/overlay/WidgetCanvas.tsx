import { useCallback, useEffect, useRef, useState } from 'react'
import type { WidgetInstance } from '@shared/widgets'
import type { OverlayState } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'
import WidgetFrame from '@renderer/components/WidgetFrame'
import { WIDGET_COMPONENTS } from '@renderer/widgets/registry'

/**
 * The widget layer of the overlay. Owns the live layout: loads it from the
 * main process, applies drag/resize/config edits locally for 60fps feedback,
 * and persists (debounced) via widgets:save. Layout changes made in the main
 * process (palette "Add Widget") arrive over widgets:changed.
 */

const SAVE_DEBOUNCE_MS = 400

interface WidgetCanvasProps {
  overlayState: OverlayState
}

export default function WidgetCanvas({ overlayState }: WidgetCanvasProps): React.JSX.Element {
  const [instances, setInstances] = useState<WidgetInstance[]>([])
  const instancesRef = useRef(instances)
  instancesRef.current = instances
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    void jarvis.invoke('widgets:list').then(setInstances)
    return jarvis.on('widgets:changed', setInstances)
  }, [])

  const persist = useCallback((next: WidgetInstance[]) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void jarvis.invoke('widgets:save', next)
    }, SAVE_DEBOUNCE_MS)
  }, [])

  const mutate = useCallback(
    (id: string, patch: Partial<WidgetInstance>, save: boolean) => {
      setInstances((current) => {
        const next = current.map((w) => (w.id === id ? { ...w, ...patch } : w))
        if (save) persist(next)
        return next
      })
    },
    [persist]
  )

  const remove = useCallback(
    (id: string) => {
      setInstances((current) => {
        const next = current.filter((w) => w.id !== id)
        persist(next)
        return next
      })
    },
    [persist]
  )

  return (
    <>
      {instances.map((instance) => {
        const Component = WIDGET_COMPONENTS[instance.type]
        return (
          <WidgetFrame
            key={instance.id}
            instance={instance}
            interactive={overlayState.interactive}
            onMove={(x, y) => mutate(instance.id, { x, y }, false)}
            onResize={(w, h) => mutate(instance.id, { w, h }, false)}
            onDragEnd={() => persist(instancesRef.current)}
            onRemove={() => remove(instance.id)}
          >
            <Component
              instance={instance}
              interactive={overlayState.interactive}
              updateConfig={(patch) =>
                mutate(instance.id, { config: { ...instance.config, ...patch } }, true)
              }
            />
          </WidgetFrame>
        )
      })}
    </>
  )
}
