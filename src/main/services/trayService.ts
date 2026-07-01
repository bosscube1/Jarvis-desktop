import { Tray, Menu, app, nativeImage } from 'electron'
import path from 'node:path'
import { windowService } from './windowService'
import { getSettings } from '@main/core/settingsStore'
import { createLogger } from '@main/core/logger'

/**
 * System tray — the app lives here. Closing every window never quits;
 * only the tray menu (or app.quit from elsewhere) does.
 */

const log = createLogger('tray')

let tray: Tray | null = null

function iconPath(): string {
  // resources/ ships alongside the app; electron-vite copies nothing by
  // default, so we resolve relative to the app root (works in dev and in
  // the packaged app via extraResources).
  const base = app.isPackaged
    ? path.join(process.resourcesPath, 'icons')
    : path.join(app.getAppPath(), 'resources', 'icons')
  return path.join(base, 'tray.png')
}

export function createTray(): void {
  if (tray) return

  const image = nativeImage.createFromPath(iconPath())
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image)
  tray.setToolTip('JARVIS Desktop')

  const rebuild = (): void => {
    const state = windowService.getState()
    const hotkeys = getSettings().hotkeys
    const menu = Menu.buildFromTemplate([
      {
        label: state.visible ? 'Hide Overlay' : 'Show Overlay',
        accelerator: hotkeys.toggleOverlay,
        click: () => windowService.toggleOverlay()
      },
      {
        label: 'Interactive Mode',
        type: 'checkbox',
        checked: state.pinned,
        accelerator: hotkeys.toggleInteractive,
        click: () => windowService.togglePinnedInteractive()
      },
      { type: 'separator' },
      {
        label: `JARVIS Desktop v${app.getVersion()}`,
        enabled: false
      },
      { type: 'separator' },
      {
        label: 'Quit JARVIS',
        click: () => {
          app.quit()
        }
      }
    ])
    tray?.setContextMenu(menu)
  }

  rebuild()
  // Rebuild lazily right before showing so the visible/interactive state is fresh.
  tray.on('right-click', rebuild)
  tray.on('click', () => {
    windowService.toggleOverlay()
    rebuild()
  })

  log.info('tray ready')
}

export function destroyTray(): void {
  tray?.destroy()
  tray = null
}
