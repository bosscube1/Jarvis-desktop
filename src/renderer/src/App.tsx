import { jarvis } from './lib/jarvis'
import { useSettings } from './state/settings'
import Overlay from './surfaces/overlay/Overlay'
import Palette from './surfaces/palette/Palette'
import Chat from './surfaces/chat/Chat'
import Toasts from './surfaces/toasts/Toasts'
import Settings from './surfaces/settings/Settings'

/**
 * Surface router — each BrowserWindow loads the same bundle with a
 * ?surface= query; this component mounts the matching UI.
 */

export default function App(): React.JSX.Element | null {
  const loaded = useSettings((s) => s.loaded)
  if (!loaded) return null

  switch (jarvis.surface) {
    case 'overlay':
      return <Overlay />
    case 'palette':
      return <Palette />
    case 'chat':
      return <Chat />
    case 'toasts':
      return <Toasts />
    case 'settings':
      return <Settings />
    default:
      // Other surfaces (palette, chat, settings, toasts) mount here as their
      // milestones land; the main process only creates windows for surfaces
      // that exist.
      return null
  }
}
