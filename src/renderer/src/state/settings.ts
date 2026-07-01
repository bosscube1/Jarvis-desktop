import { create } from 'zustand'
import type { Settings } from '@shared/settings'
import { DEFAULT_SETTINGS } from '@shared/settings'
import type { DeepPartial } from '@shared/merge'
import { jarvis } from '@renderer/lib/jarvis'
import { applyTheme } from '@renderer/theme/applyTheme'

/**
 * Renderer settings store — a live mirror of the main-process settings.
 * All writes go through IPC; the store updates from the broadcast so every
 * window stays consistent.
 */

interface SettingsState {
  settings: Settings
  loaded: boolean
  update: (patch: DeepPartial<Settings>) => Promise<void>
}

export const useSettings = create<SettingsState>(() => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  update: async (patch) => {
    await jarvis.invoke('settings:update', patch)
    // state updates arrive via the settings:changed broadcast below
  }
}))

let initialized = false

/** Load settings and keep the store + theme in sync. Idempotent. */
export function initSettingsSync(): void {
  if (initialized) return
  initialized = true

  void jarvis.invoke('settings:get').then((settings) => {
    applyTheme(settings)
    useSettings.setState({ settings, loaded: true })
  })

  jarvis.on('settings:changed', (settings) => {
    applyTheme(settings)
    useSettings.setState({ settings, loaded: true })
  })
}
