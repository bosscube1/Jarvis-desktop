import { normalizeSettings, type Settings } from '@shared/settings'
import { deepMerge, type DeepPartial } from '@shared/merge'
import { kvGet, kvSet } from './db'
import { createLogger } from './logger'

/**
 * Settings store — single source of truth in the main process.
 *
 * Persists to the kv table, validates through the shared zod schema, and
 * notifies subscribers (window broadcast, hotkey re-registration, …) on
 * every change.
 */

const log = createLogger('settings')
const KV_KEY = 'settings'

type Listener = (settings: Settings) => void

let current: Settings | null = null
const listeners = new Set<Listener>()

export function getSettings(): Settings {
  if (!current) {
    current = normalizeSettings(kvGet(KV_KEY))
  }
  return current
}

export function updateSettings(patch: DeepPartial<Settings>): Settings {
  const next = normalizeSettings(deepMerge(getSettings(), patch))
  current = next
  kvSet(KV_KEY, next)
  log.info('updated')
  for (const listener of listeners) {
    try {
      listener(next)
    } catch (err) {
      log.error(`listener threw: ${String(err)}`)
    }
  }
  return next
}

/** Subscribe to settings changes; returns unsubscribe. */
export function onSettingsChanged(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
