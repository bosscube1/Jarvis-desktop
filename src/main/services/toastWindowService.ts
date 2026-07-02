import { BrowserWindow } from 'electron'
import path from 'node:path'
import { createLogger } from '@main/core/logger'
import { windowService } from './windowService'

/**
 * Toast layer — a slim always-on-top window along the top-right edge of the
 * overlay's display. Click-through with forwarded mouse events (same
 * hover-interactivity pattern as the overlay) so toasts are hoverable and
 * dismissable without stealing the desktop. Hidden whenever no toasts are
 * on screen (renderer reports via toasts:empty) — zero cost when quiet.
 */

const log = createLogger('toasts')

const WIDTH = 380
const HEIGHT = 480
const MARGIN = 12

class ToastWindowService {
  private win: BrowserWindow | null = null
  private interactive = false

  private create(): BrowserWindow {
    const win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      title: 'JARVIS Toasts',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setIgnoreMouseEvents(true, { forward: true })

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}?surface=toasts`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { surface: 'toasts' }
      })
    }
    win.on('closed', () => {
      this.win = null
    })
    return win
  }

  init(): void {
    this.win ??= this.create()
    log.info('ready')
  }

  private position(win: BrowserWindow): void {
    const area = windowService.getTargetDisplay().workArea
    win.setBounds({
      x: area.x + area.width - WIDTH - MARGIN,
      y: area.y + 48,
      width: WIDTH,
      height: Math.min(HEIGHT, area.height - 96)
    })
  }

  show(): void {
    this.win ??= this.create()
    if (!this.win.isVisible()) {
      this.position(this.win)
      this.win.showInactive()
    }
  }

  hide(): void {
    this.setInteractive(false)
    this.win?.hide()
  }

  /** hover-driven interactivity, driven by the toasts renderer */
  setInteractive(interactive: boolean): void {
    if (!this.win || this.interactive === interactive) return
    this.interactive = interactive
    if (interactive) {
      this.win.setIgnoreMouseEvents(false)
    } else {
      this.win.setIgnoreMouseEvents(true, { forward: true })
    }
  }

  destroy(): void {
    this.win?.destroy()
    this.win = null
  }
}

export const toastWindowService = new ToastWindowService()
