import { BrowserWindow } from 'electron'
import path from 'node:path'
import { createLogger } from '@main/core/logger'
import { windowService } from './windowService'

/**
 * Settings window — a centered frameless glass panel. Created lazily on
 * first open (settings are visited rarely; no reason to pay at boot).
 */

const log = createLogger('settings-window')

const WIDTH = 560
const HEIGHT = 620

class SettingsWindowService {
  private win: BrowserWindow | null = null

  private create(): BrowserWindow {
    const win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: true,
      minWidth: 480,
      minHeight: 480,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      title: 'JARVIS Settings',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    win.setAlwaysOnTop(true, 'floating')

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}?surface=settings`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { surface: 'settings' }
      })
    }
    win.on('closed', () => {
      this.win = null
    })
    return win
  }

  show(): void {
    if (!this.win) {
      this.win = this.create()
      this.win.once('ready-to-show', () => this.position())
      log.info('created')
    }
    this.position()
    this.win.show()
    this.win.focus()
  }

  private position(): void {
    if (!this.win) return
    const area = windowService.getTargetDisplay().workArea
    const [w, h] = this.win.getSize()
    this.win.setPosition(
      Math.round(area.x + (area.width - w) / 2),
      Math.round(area.y + (area.height - h) / 2)
    )
  }

  hide(): void {
    this.win?.hide()
  }

  destroy(): void {
    this.win?.destroy()
    this.win = null
  }
}

export const settingsWindowService = new SettingsWindowService()
