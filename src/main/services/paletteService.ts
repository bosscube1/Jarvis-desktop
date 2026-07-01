import { BrowserWindow } from 'electron'
import path from 'node:path'
import type { PaletteResult } from '@shared/ipc'
import { fuzzyMatch } from '@shared/fuzzy'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { windowService } from './windowService'
import { allApps, launchApp } from './appIndex'
import { allCommands, runCommand } from './commandRegistry'
import { frecencyScores, recordUse } from './frecency'

/**
 * Command palette — window lifecycle + query ranking + execution.
 *
 * The window is created once (hidden) and toggled; showing re-centers it on
 * the overlay's display. Ranking blends fuzzy score with frecency; an empty
 * query lists the most frecent items.
 */

const log = createLogger('palette')

const WIDTH = 640
const HEIGHT = 440
const MAX_RESULTS = 24

class PaletteService {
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
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      title: 'JARVIS Palette',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    win.setAlwaysOnTop(true, 'pop-up-menu')

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}?surface=palette`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { surface: 'palette' }
      })
    }

    win.on('blur', () => this.hide())
    win.on('closed', () => {
      this.win = null
    })
    return win
  }

  /** Create the window at boot so first open is instant. */
  init(): void {
    this.win ??= this.create()
    log.info('ready')
  }

  private position(win: BrowserWindow): void {
    const area = windowService.getTargetDisplay().workArea
    win.setBounds({
      x: Math.round(area.x + (area.width - WIDTH) / 2),
      y: Math.round(area.y + area.height * 0.18),
      width: WIDTH,
      height: HEIGHT
    })
  }

  show(): void {
    this.win ??= this.create()
    this.position(this.win)
    this.win.show()
    this.win.focus()
    broadcast('palette:opened', null)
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

  query(text: string): PaletteResult[] {
    const scores = frecencyScores()
    const results: Array<PaletteResult & { rank: number }> = []

    for (const command of allCommands()) {
      const id = `cmd:${command.id}`
      const haystack = command.keywords ? `${command.title} ${command.keywords}` : command.title
      const match = fuzzyMatch(text, haystack)
      if (!match) continue
      // ranges beyond the title length come from keyword hits — clamp them away
      const ranges = match.ranges.filter(([start]) => start < command.title.length)
      results.push({
        id,
        kind: command.id.startsWith('theme.') ? 'theme' : 'command',
        title: command.title,
        subtitle: command.subtitle,
        ranges,
        rank: match.score + boost(scores.get(id)) + 0.5 // slight built-in edge over apps on ties
      })
    }

    for (const app of allApps()) {
      const id = `app:${app.appId}`
      const match = fuzzyMatch(text, app.name)
      if (!match) continue
      results.push({
        id,
        kind: 'app',
        title: app.name,
        subtitle: 'Application',
        ranges: match.ranges,
        rank: match.score + boost(scores.get(id))
      })
    }

    results.sort((a, b) => b.rank - a.rank)
    if (text.trim() === '') {
      // empty query: only show items with history, else a small default set
      const withHistory = results.filter((r) => (scores.get(r.id) ?? 0) > 0)
      const pool = withHistory.length > 0 ? withHistory : results.filter((r) => r.kind !== 'app')
      return pool.slice(0, 10).map(strip)
    }
    return results.slice(0, MAX_RESULTS).map(strip)
  }

  execute(id: string): void {
    recordUse(id)
    this.hide()
    if (id.startsWith('cmd:')) {
      if (!runCommand(id.slice(4))) log.warn(`unknown command ${id}`)
    } else if (id.startsWith('app:')) {
      launchApp(id.slice(4))
    } else {
      log.warn(`unknown palette item ${id}`)
    }
  }

  destroy(): void {
    this.win?.destroy()
    this.win = null
  }
}

function boost(frecency: number | undefined): number {
  return Math.log1p(frecency ?? 0) * 2
}

function strip(r: PaletteResult & { rank: number }): PaletteResult {
  const { rank: _rank, ...rest } = r
  return rest
}

export const paletteService = new PaletteService()
