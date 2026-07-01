import { app } from 'electron'
import { BUILT_IN_THEMES } from '@shared/themes'
import { updateSettings } from '@main/core/settingsStore'
import { broadcast } from '@main/core/ipc'
import { windowService } from './windowService'
import { createLogger } from '@main/core/logger'

/**
 * Command registry — every non-app action the palette (and later voice and
 * plugins) can execute. Commands self-describe with keywords so fuzzy search
 * can hit synonyms.
 */

const log = createLogger('commands')

export interface Command {
  /** stable id, unique within "cmd:" namespace */
  id: string
  title: string
  subtitle?: string
  /** extra search text (synonyms) */
  keywords?: string
  run: () => void | Promise<void>
}

const commands = new Map<string, Command>()

export function registerCommand(command: Command): void {
  if (commands.has(command.id)) {
    log.warn(`command ${command.id} re-registered — overwriting`)
  }
  commands.set(command.id, command)
}

export function allCommands(): Command[] {
  return [...commands.values()]
}

export function runCommand(id: string): boolean {
  const command = commands.get(id)
  if (!command) return false
  log.info(`run ${id}`)
  void command.run()
  return true
}

export function registerBuiltInCommands(): void {
  registerCommand({
    id: 'overlay.toggle',
    title: 'Toggle Overlay',
    subtitle: 'Show or hide the HUD',
    keywords: 'hud show hide overlay',
    run: () => void windowService.toggleOverlay()
  })
  registerCommand({
    id: 'overlay.pin',
    title: 'Pin Interactive Mode',
    subtitle: 'Keep the overlay clickable until Esc',
    keywords: 'interactive click mouse pin',
    run: () => void windowService.togglePinnedInteractive()
  })
  for (const theme of BUILT_IN_THEMES) {
    registerCommand({
      id: `theme.${theme.id}`,
      title: `Theme: ${theme.name}`,
      subtitle: 'Switch color theme',
      keywords: 'theme color appearance skin',
      run: () => {
        const next = updateSettings({ appearance: { themeId: theme.id } })
        broadcast('settings:changed', next)
      }
    })
  }
  registerCommand({
    id: 'app.restart',
    title: 'Restart JARVIS',
    keywords: 'reload restart reboot',
    run: () => {
      app.relaunch()
      app.quit()
    }
  })
  registerCommand({
    id: 'app.quit',
    title: 'Quit JARVIS',
    keywords: 'exit quit close shutdown',
    run: () => app.quit()
  })
}
