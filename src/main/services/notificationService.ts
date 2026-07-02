import { randomUUID } from 'node:crypto'
import { shell } from 'electron'
import type { NotificationItem, NotificationKind } from '@shared/notifications'
import { getDb } from '@main/core/db'
import { getSettings } from '@main/core/settingsStore'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { toastWindowService } from './toastWindowService'

/**
 * NotificationRouter — the single entry point every subsystem (and later
 * plugins) uses to raise notifications. Items always persist to the center;
 * toasts show unless Do Not Disturb is on. Retention: latest 200.
 */

const log = createLogger('notify')

let ready = false

function ensureTable(): void {
  if (ready) return
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id          TEXT PRIMARY KEY,
      kind        TEXT NOT NULL,
      title       TEXT NOT NULL,
      body        TEXT,
      source      TEXT NOT NULL,
      open_target TEXT,
      created_at  INTEGER NOT NULL,
      read        INTEGER NOT NULL DEFAULT 0
    ) STRICT;
  `)
  ready = true
}

function rowToItem(r: {
  id: string
  kind: string
  title: string
  body: string | null
  source: string
  open_target: string | null
  created_at: number
  read: number
}): NotificationItem {
  return {
    id: r.id,
    kind: r.kind as NotificationKind,
    title: r.title,
    ...(r.body ? { body: r.body } : {}),
    source: r.source,
    ...(r.open_target ? { openTarget: r.open_target } : {}),
    createdAt: r.created_at,
    read: r.read === 1
  }
}

export function listNotifications(): NotificationItem[] {
  ensureTable()
  const rows = getDb()
    .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 200')
    .all() as Parameters<typeof rowToItem>[0][]
  return rows.map(rowToItem)
}

export function unreadCount(): number {
  ensureTable()
  const row = getDb().prepare('SELECT COUNT(*) AS n FROM notifications WHERE read = 0').get() as {
    n: number
  }
  return row.n
}

export function markAllRead(): NotificationItem[] {
  ensureTable()
  getDb().exec('UPDATE notifications SET read = 1')
  broadcast('notify:changed', 0)
  return listNotifications()
}

export function clearAll(): NotificationItem[] {
  ensureTable()
  getDb().exec('DELETE FROM notifications')
  broadcast('notify:changed', 0)
  return []
}

export interface NotifyInput {
  kind?: NotificationKind
  title: string
  body?: string
  source: string
  openTarget?: string
}

export function notify(input: NotifyInput): NotificationItem {
  ensureTable()
  const item: NotificationItem = {
    id: randomUUID(),
    kind: input.kind ?? 'info',
    title: input.title,
    ...(input.body ? { body: input.body } : {}),
    source: input.source,
    ...(input.openTarget ? { openTarget: input.openTarget } : {}),
    createdAt: Date.now(),
    read: false
  }
  getDb()
    .prepare(
      'INSERT INTO notifications (id, kind, title, body, source, open_target, created_at, read) VALUES (?, ?, ?, ?, ?, ?, ?, 0)'
    )
    .run(item.id, item.kind, item.title, item.body ?? null, item.source, item.openTarget ?? null, item.createdAt)
  // trim retention
  getDb().exec(
    'DELETE FROM notifications WHERE id NOT IN (SELECT id FROM notifications ORDER BY created_at DESC LIMIT 200)'
  )

  broadcast('notify:changed', unreadCount())
  if (!getSettings().notifications.dnd) {
    toastWindowService.show()
    broadcast('notify:toast', item)
  }
  log.info(`[${item.source}] ${item.title}`)
  return item
}

/** Open a notification's target: URLs in the browser, paths in Explorer. */
export function openTarget(target: string): void {
  if (/^https?:\/\//i.test(target)) {
    void shell.openExternal(target)
  } else {
    shell.showItemInFolder(target)
  }
}
