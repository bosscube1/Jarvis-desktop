import { useCallback, useState } from 'react'
import { useSettings } from '@renderer/state/settings'
import { useOverlayState } from './useOverlayState'
import { useMouseInteractivity } from './useMouseInteractivity'
import BootSequence from './BootSequence'
import StatusStrip from './StatusStrip'
import InteractiveFrame from './InteractiveFrame'
import WidgetCanvas from './WidgetCanvas'
import VoicePlayer from './VoicePlayer'
import NotificationCenter from './NotificationCenter'

/**
 * The overlay surface: boot sequence on first show, then the ambient HUD
 * (status strip + interactive frame; widgets join in M2).
 */

const BOOT_FLAG = 'jarvis:booted'

export default function Overlay(): React.JSX.Element {
  const bootAnimation = useSettings((s) => s.settings.general.bootAnimation)
  const stripEnabled = useSettings((s) => s.settings.overlay.statusStrip.enabled)
  const overlayState = useOverlayState()
  useMouseInteractivity(overlayState)

  const [booted, setBooted] = useState(
    () => !bootAnimation || sessionStorage.getItem(BOOT_FLAG) === '1'
  )
  const [centerOpen, setCenterOpen] = useState(false)
  const handleBootDone = useCallback(() => {
    sessionStorage.setItem(BOOT_FLAG, '1')
    setBooted(true)
  }, [])

  return (
    <div className="relative h-full w-full">
      <VoicePlayer />
      {!booted ? (
        <BootSequence onDone={handleBootDone} />
      ) : (
        <>
          <WidgetCanvas overlayState={overlayState} />
          <InteractiveFrame overlayState={overlayState} />
          {stripEnabled && (
            <StatusStrip
              overlayState={overlayState}
              onToggleNotifications={() => setCenterOpen((v) => !v)}
            />
          )}
          <NotificationCenter open={centerOpen} onClose={() => setCenterOpen(false)} />
        </>
      )}
    </div>
  )
}
