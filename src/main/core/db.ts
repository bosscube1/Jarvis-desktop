import { app } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { createLogger } from './logger'

/**
 * SQLite persistence via the built-in `node:sqlite` module (Node ≥ 22.5,
 * stable in the Node 24 embedded in current Electron). No native npm modules,
 * so there is no ABI/toolchain risk on this machine.
 *
 * A single database file holds everything (settings kv, and later: history,
 * notes, clipboard, crypto cache). Subsystems own their tables and register
 * their migrations here.
 */

// node:sqlite has no bundled types in @types/node yet across all versions —
// declare the minimal surface we use.
interface SqliteStatement {
  run(...params: unknown[]): unknown
  get(...params: unknown[]): unknown
  all(...params: unknown[]): unknown[]
}
interface SqliteDatabase {
  exec(sql: string): void
  prepare(sql: string): SqliteStatement
  close(): void
}

const log = createLogger('db')

let db: SqliteDatabase | null = null

export function getDb(): SqliteDatabase {
  if (db) return db
  const dir = app.getPath('userData')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'jarvis.db')

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (p: string) => SqliteDatabase
  }
  db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA synchronous = NORMAL;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS kv (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    ) STRICT;
  `)
  log.info(`opened ${file}`)
  return db
}

export function kvGet<T>(key: string): T | undefined {
  const row = getDb().prepare('SELECT value FROM kv WHERE key = ?').get(key) as
    | { value: string }
    | undefined
  if (!row) return undefined
  try {
    return JSON.parse(row.value) as T
  } catch (err) {
    log.warn(`kv "${key}" holds invalid JSON — ignoring (${String(err)})`)
    return undefined
  }
}

export function kvSet(key: string, value: unknown): void {
  getDb()
    .prepare(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .run(key, JSON.stringify(value))
}

export function closeDb(): void {
  if (db) {
    try {
      db.close()
    } catch (err) {
      log.warn(`close failed: ${String(err)}`)
    }
    db = null
  }
}
