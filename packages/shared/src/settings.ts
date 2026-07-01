import { z } from 'zod'
import { deepMerge } from './merge'

/**
 * Application settings.
 *
 * The schema validates the *complete* settings object. Defaults live in
 * DEFAULT_SETTINGS and are applied by deep-merging stored/partial data over
 * them before validation, so a corrupt or out-of-date store degrades to
 * defaults instead of failing.
 */

export const SettingsSchema = z.object({
  general: z.object({
    launchAtLogin: z.boolean(),
    bootAnimation: z.boolean(),
    debugMode: z.boolean()
  }),
  appearance: z.object({
    themeId: z.string().min(1),
    /** 0..1 — opacity of glass surfaces (multiplied into theme glass color) */
    glassOpacity: z.number().min(0).max(1),
    blur: z.boolean(),
    /** 0.25..2 — global animation speed multiplier */
    animationSpeed: z.number().min(0.25).max(2),
    reducedMotion: z.boolean()
  }),
  hotkeys: z.object({
    togglePalette: z.string().min(1),
    toggleOverlay: z.string().min(1),
    toggleInteractive: z.string().min(1)
  }),
  overlay: z.object({
    enabled: z.boolean(),
    /** which display hosts the overlay */
    display: z.union([z.literal('primary'), z.literal('largest'), z.number().int()]),
    statusStrip: z.object({
      enabled: z.boolean(),
      showSeconds: z.boolean(),
      showSystemStats: z.boolean(),
      showBattery: z.boolean(),
      position: z.enum(['top', 'bottom'])
    })
  })
})

export type Settings = z.infer<typeof SettingsSchema>

export const DEFAULT_SETTINGS: Settings = {
  general: {
    launchAtLogin: false,
    bootAnimation: true,
    debugMode: false
  },
  appearance: {
    themeId: 'jarvis-blue',
    glassOpacity: 0.82,
    blur: true,
    animationSpeed: 1,
    reducedMotion: false
  },
  hotkeys: {
    togglePalette: 'Control+Space',
    toggleOverlay: 'Control+Alt+J',
    toggleInteractive: 'Control+Alt+K'
  },
  overlay: {
    enabled: true,
    display: 'primary',
    statusStrip: {
      enabled: true,
      showSeconds: true,
      showSystemStats: true,
      showBattery: true,
      position: 'top'
    }
  }
}

/**
 * Merge arbitrary (possibly partial / stale / corrupt) data over defaults and
 * validate. Falls back to pure defaults if the merged result is invalid.
 */
export function normalizeSettings(input: unknown): Settings {
  const merged = deepMerge(DEFAULT_SETTINGS, input)
  const result = SettingsSchema.safeParse(merged)
  return result.success ? result.data : structuredClone(DEFAULT_SETTINGS)
}
