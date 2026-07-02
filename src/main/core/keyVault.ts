import { safeStorage } from 'electron'
import { kvGet, kvSet, getDb } from './db'
import { createLogger } from './logger'

/**
 * API-key vault. Keys are encrypted with DPAPI via Electron safeStorage and
 * stored (base64 of ciphertext) in the SQLite kv table under `secret:*`.
 * Plaintext keys never touch disk and are never sent to any renderer —
 * renderers only ever learn `hasKey: boolean`.
 */

const log = createLogger('vault')

function assertAvailable(): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS encryption (DPAPI) unavailable — refusing to store secrets')
  }
}

export function setSecret(name: string, value: string): void {
  assertAvailable()
  const encrypted = safeStorage.encryptString(value).toString('base64')
  kvSet(`secret:${name}`, encrypted)
  log.info(`stored secret "${name}"`)
}

export function getSecret(name: string): string | null {
  const stored = kvGet<string>(`secret:${name}`)
  if (!stored) return null
  try {
    return safeStorage.decryptString(Buffer.from(stored, 'base64'))
  } catch (err) {
    log.error(`could not decrypt secret "${name}": ${String(err)}`)
    return null
  }
}

export function hasSecret(name: string): boolean {
  return kvGet<string>(`secret:${name}`) !== undefined
}

export function deleteSecret(name: string): void {
  getDb().prepare('DELETE FROM kv WHERE key = ?').run(`secret:${name}`)
  log.info(`deleted secret "${name}"`)
}
