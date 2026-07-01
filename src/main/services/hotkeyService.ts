import { globalShortcut } from 'electron'
import { getSettings, onSettingsChanged } from '@main/core/settingsStore'
import { windowService } from './windowService'
import { createLogger } from '@main/core/logger'

/**
 * Global hotkeys, driven by settings and re-registered whenever they change.
 *
 * M0 actions: toggle overlay, toggle interactive mode. The palette hotkey is
 * registered here too and routed to the palette window once M1 lands it.
 */

const log = createLogger('hotkeys')

type HotkeyAction = { accelerator: () => string; run: () => void; name: string }

const actions: HotkeyAction[] = [
  {
    name: 'toggleOverlay',
    accelerator: () => getSettings().hotkeys.toggleOverlay,
    run: () => windowService.toggleOverlay()
  },
  {
    name: 'toggleInteractive',
    accelerator: () => getSettings().hotkeys.toggleInteractive,
    run: () => windowService.togglePinnedInteractive()
  }
]

/** Additional actions (palette, voice PTT, …) register through this. */
export function registerHotkeyAction(action: HotkeyAction): void {
  actions.push(action)
  registerAll()
}

function registerAll(): void {
  globalShortcut.unregisterAll()
  for (const action of actions) {
    const accel = action.accelerator()
    try {
      const ok = globalShortcut.register(accel, action.run)
      if (!ok) {
        log.warn(`could not register ${action.name} (${accel}) — already in use by another app`)
      }
    } catch (err) {
      log.error(`invalid accelerator for ${action.name}: "${accel}" (${String(err)})`)
    }
  }
}

export function initHotkeys(): void {
  registerAll()
  onSettingsChanged(() => registerAll())
  log.info('registered')
}

export function disposeHotkeys(): void {
  globalShortcut.unregisterAll()
}
