import { BrowserWindow, screen, shell, type Display } from 'electron'
import path from 'node:path'
import type { OverlayState, Surface } from '@shared/ipc'
import { getSettings, onSettingsChanged } from '@main/core/settingsStore'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'

/**
 * WindowService — owns every BrowserWindow.
 *
 * The overlay is a frameless, transparent, always-on-top, full-work-area
 * window on the configured display. It is click-through by default with
 * `forward: true` so the DOM still receives mouse-move events; the renderer
 * asks for interactivity when the pointer is over an interactive element.
 * Hiding the overlay hides the window entirely, which removes all DWM
 * composition cost.
 */

const log = createLogger('windows')

class WindowService {
  private overlay: BrowserWindow | null = null
  private interactive = false
  private pinned = false
  private stateListeners = new Set<(state: OverlayState) => void>()

  /** main-process subscribers (services pausing work while hidden) */
  onStateChange(listener: (state: OverlayState) => void): () => void {
    this.stateListeners.add(listener)
    return () => this.stateListeners.delete(listener)
  }

  /** Resolve the display that hosts the overlay (and centred child windows). */
  getTargetDisplay(): Display {
    const setting = getSettings().overlay.display
    const displays = screen.getAllDisplays()
    if (typeof setting === 'number') {
      const byId = displays.find((d) => d.id === setting)
      if (byId) return byId
      log.warn(`configured display ${setting} not found — falling back to primary`)
    }
    if (setting === 'largest') {
      return displays.reduce((a, b) =>
        b.workArea.width * b.workArea.height > a.workArea.width * a.workArea.height ? b : a
      )
    }
    return screen.getPrimaryDisplay()
  }

  private loadSurface(win: BrowserWindow, surface: Surface): void {
    // electron-vite sets ELECTRON_RENDERER_URL during `dev`; absent in builds.
    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}?surface=${surface}`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { surface }
      })
    }
  }

  createOverlay(): BrowserWindow {
    if (this.overlay && !this.overlay.isDestroyed()) return this.overlay

    const display = this.getTargetDisplay()
    const { x, y, width, height } = display.workArea

    const win = new BrowserWindow({
      x,
      y,
      width,
      height,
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
      focusable: true,
      title: 'JARVIS Overlay',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })

    // 'screen-saver' is the highest z-level Electron exposes; keeps the HUD
    // above normal always-on-top windows.
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setIgnoreMouseEvents(true, { forward: true })

    // The overlay must never navigate away or open windows itself.
    win.webContents.setWindowOpenHandler(({ url }) => {
      void shell.openExternal(url)
      return { action: 'deny' }
    })
    win.webContents.on('will-navigate', (e) => e.preventDefault())

    win.on('closed', () => {
      this.overlay = null
    })

    this.loadSurface(win, 'overlay')

    win.once('ready-to-show', () => {
      if (getSettings().overlay.enabled) {
        win.showInactive()
        this.emitState()
      }
    })

    this.overlay = win
    this.interactive = false
    this.pinned = false
    log.info(
      `overlay created on display ${display.id} (${width}x${height} @ ${display.scaleFactor}x)`
    )
    return win
  }

  getOverlay(): BrowserWindow | null {
    return this.overlay && !this.overlay.isDestroyed() ? this.overlay : null
  }

  getState(): OverlayState {
    const win = this.getOverlay()
    return {
      visible: !!win?.isVisible(),
      interactive: this.interactive,
      pinned: this.pinned
    }
  }

  private emitState(): void {
    const state = this.getState()
    broadcast('overlay:state', state)
    for (const listener of this.stateListeners) {
      try {
        listener(state)
      } catch (err) {
        log.error(`state listener threw: ${String(err)}`)
      }
    }
  }

  /**
   * Interactive mode: overlay accepts mouse input (widgets become clickable).
   * Ambient mode: fully click-through, mouse-move still forwarded to the DOM.
   */
  private applyInteractive(interactive: boolean, focus: boolean): void {
    const win = this.getOverlay()
    if (!win || this.interactive === interactive) return
    this.interactive = interactive
    if (interactive) {
      win.setIgnoreMouseEvents(false)
      if (focus) win.focus()
    } else {
      win.setIgnoreMouseEvents(true, { forward: true })
      win.blur()
    }
    this.emitState()
  }

  /** Hover-driven request from the renderer; ignored while pinned. */
  setInteractive(interactive: boolean): OverlayState {
    if (!this.pinned) {
      this.applyInteractive(interactive, false)
    }
    return this.getState()
  }

  /** User-driven pin/unpin (hotkey, tray). */
  togglePinnedInteractive(): OverlayState {
    this.pinned = !this.pinned
    this.applyInteractive(this.pinned, this.pinned)
    log.info(`interactive mode ${this.pinned ? 'pinned' : 'unpinned'}`)
    this.emitState()
    return this.getState()
  }

  toggleOverlay(): OverlayState {
    const win = this.getOverlay() ?? this.createOverlay()
    if (win.isVisible()) {
      this.pinned = false
      this.applyInteractive(false, false)
      win.hide()
    } else {
      this.repositionOverlay()
      win.showInactive()
    }
    this.emitState()
    return this.getState()
  }

  /** Re-dock the overlay to its display's work area (display hotplug, EDID swaps). */
  repositionOverlay(): void {
    const win = this.getOverlay()
    if (!win) return
    const { x, y, width, height } = this.getTargetDisplay().workArea
    win.setBounds({ x, y, width, height })
  }

  /** Wire display hot-plug / resolution-change handling and settings reactions. */
  init(): void {
    screen.on('display-added', () => this.repositionOverlay())
    screen.on('display-removed', () => this.repositionOverlay())
    screen.on('display-metrics-changed', () => this.repositionOverlay())
    onSettingsChanged(() => this.repositionOverlay())
  }

  destroyAll(): void {
    for (const win of BrowserWindow.getAllWindows()) {
      win.destroy()
    }
    this.overlay = null
  }
}

export const windowService = new WindowService()
