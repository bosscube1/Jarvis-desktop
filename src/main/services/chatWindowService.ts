import { BrowserWindow, shell } from 'electron'
import path from 'node:path'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { windowService } from './windowService'

/**
 * The AI chat panel — a right-anchored glass window. Unlike the palette it
 * does NOT hide on blur (you keep it open while working); Esc, the hotkey,
 * or the palette command hide it.
 */

const log = createLogger('chat-window')

const WIDTH = 460
const MARGIN = 16

class ChatWindowService {
  private win: BrowserWindow | null = null

  private create(): BrowserWindow {
    const win = new BrowserWindow({
      width: WIDTH,
      height: 640,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: true,
      minWidth: 380,
      minHeight: 420,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      title: 'JARVIS Chat',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    win.setAlwaysOnTop(true, 'floating')

    // markdown links open in the system browser, never in-app
    win.webContents.setWindowOpenHandler(({ url }) => {
      void shell.openExternal(url)
      return { action: 'deny' }
    })
    win.webContents.on('will-navigate', (e) => e.preventDefault())

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}?surface=chat`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { surface: 'chat' }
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
    const height = Math.min(Math.max(560, Math.round(area.height * 0.72)), area.height - MARGIN * 2)
    win.setBounds({
      x: area.x + area.width - WIDTH - MARGIN,
      y: area.y + Math.round((area.height - height) / 2),
      width: WIDTH,
      height
    })
  }

  show(conversationId?: string): void {
    this.win ??= this.create()
    if (!this.win.isVisible()) this.position(this.win)
    this.win.show()
    this.win.focus()
    broadcast('chat:opened', conversationId ? { conversationId } : null)
  }

  hide(): void {
    if (this.win?.isVisible()) this.win.hide()
  }

  toggle(): void {
    if (this.win?.isVisible()) {
      this.hide()
    } else {
      this.show()
    }
  }

  destroy(): void {
    this.win?.destroy()
    this.win = null
  }
}

export const chatWindowService = new ChatWindowService()
