import { spawn, execFile } from 'node:child_process'
import { getDb } from '@main/core/db'
import { createLogger } from '@main/core/logger'

/**
 * Installed-application index.
 *
 * Enumerates every launchable app (Win32 + Store) via PowerShell
 * `Get-StartApps` — the same data as shell:AppsFolder — and caches it in
 * SQLite so the palette answers instantly even at cold start. Refreshed on
 * boot and every 6 hours.
 *
 * Launching uses `explorer.exe shell:AppsFolder\<AppID>`, which handles both
 * classic AUMIDs and Store apps uniformly.
 */

const log = createLogger('apps')
const REFRESH_MS = 6 * 3600 * 1000

export interface AppEntry {
  /** AppUserModelID */
  appId: string
  name: string
}

let ready = false
let cache: AppEntry[] = []

function ensureTable(): void {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS apps (
      app_id TEXT PRIMARY KEY,
      name   TEXT NOT NULL
    ) STRICT;
  `)
}

function loadFromDb(): void {
  cache = (
    getDb().prepare('SELECT app_id, name FROM apps ORDER BY name').all() as Array<{
      app_id: string
      name: string
    }>
  ).map((r) => ({ appId: r.app_id, name: r.name }))
}

function refreshFromSystem(): Promise<void> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        'Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress'
      ],
      { maxBuffer: 8 * 1024 * 1024, windowsHide: true, timeout: 30_000 },
      (err, stdout) => {
        if (err) {
          log.error(`Get-StartApps failed: ${String(err)}`)
          resolve()
          return
        }
        try {
          const parsed = JSON.parse(stdout) as
            | Array<{ Name: string; AppID: string }>
            | { Name: string; AppID: string }
          const list = Array.isArray(parsed) ? parsed : [parsed]
          const entries = list
            .filter((e) => e?.Name && e?.AppID)
            .map((e) => ({ name: e.Name.trim(), appId: e.AppID.trim() }))

          const db = getDb()
          db.exec('BEGIN')
          try {
            db.exec('DELETE FROM apps')
            const insert = db.prepare('INSERT OR REPLACE INTO apps (app_id, name) VALUES (?, ?)')
            for (const entry of entries) insert.run(entry.appId, entry.name)
            db.exec('COMMIT')
          } catch (txErr) {
            db.exec('ROLLBACK')
            throw txErr
          }
          loadFromDb()
          log.info(`indexed ${entries.length} applications`)
        } catch (parseErr) {
          log.error(`could not parse app list: ${String(parseErr)}`)
        }
        resolve()
      }
    )
  })
}

export function initAppIndex(): void {
  if (ready) return
  ready = true
  ensureTable()
  loadFromDb()
  // refresh in the background; cached rows serve queries meanwhile
  void refreshFromSystem()
  const timer = setInterval(() => void refreshFromSystem(), REFRESH_MS)
  timer.unref()
}

export function allApps(): AppEntry[] {
  return cache
}

export function launchApp(appId: string): void {
  log.info(`launching ${appId}`)
  const child = spawn('explorer.exe', [`shell:AppsFolder\\${appId}`], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  })
  child.unref()
}
