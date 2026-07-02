import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { getSettings, onSettingsChanged } from '@main/core/settingsStore'
import { createLogger } from '@main/core/logger'
import { notify } from './notificationService'

/**
 * Downloads watcher — raises a toast when a new file finishes appearing in
 * the user's Downloads folder. Browser temp artifacts (.crdownload, .part,
 * .tmp) are ignored until they rename to the final file; a short settle
 * debounce filters mid-write events.
 */

const log = createLogger('downloads')

const IGNORED_EXT = new Set(['.crdownload', '.part', '.tmp', '.partial'])
const SETTLE_MS = 1500

let watcher: fs.FSWatcher | null = null
const pending = new Map<string, NodeJS.Timeout>()

function onCandidate(dir: string, filename: string): void {
  const ext = path.extname(filename).toLowerCase()
  if (IGNORED_EXT.has(ext) || filename.startsWith('.')) return
  const full = path.join(dir, filename)

  const existing = pending.get(full)
  if (existing) clearTimeout(existing)
  pending.set(
    full,
    setTimeout(() => {
      pending.delete(full)
      fs.stat(full, (err, stats) => {
        if (err || !stats.isFile()) return
        // only announce files created/modified in the last minute
        if (Date.now() - stats.mtimeMs > 60_000) return
        notify({
          kind: 'success',
          title: 'Download complete',
          body: filename,
          source: 'downloads',
          openTarget: full
        })
      })
    }, SETTLE_MS)
  )
}

function start(): void {
  if (watcher) return
  const dir = app.getPath('downloads')
  try {
    watcher = fs.watch(dir, (_event, filename) => {
      if (filename) onCandidate(dir, filename.toString())
    })
    watcher.on('error', (err) => {
      log.warn(`watcher error: ${String(err)}`)
      stop()
    })
    log.info(`watching ${dir}`)
  } catch (err) {
    log.warn(`could not watch downloads: ${String(err)}`)
  }
}

function stop(): void {
  watcher?.close()
  watcher = null
  for (const timer of pending.values()) clearTimeout(timer)
  pending.clear()
}

export function initDownloadsWatcher(): void {
  const apply = (): void => {
    if (getSettings().notifications.downloadsWatcher) start()
    else stop()
  }
  apply()
  onSettingsChanged(apply)
}

export function disposeDownloadsWatcher(): void {
  stop()
}
