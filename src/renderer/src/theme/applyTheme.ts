import { getTheme } from '@shared/themes'
import type { Settings } from '@shared/settings'

/**
 * Map the active theme + appearance settings onto CSS custom properties.
 * Everything visual reads these variables, so this is the single point of
 * truth for theming.
 */

export function applyTheme(settings: Settings): void {
  const theme = getTheme(settings.appearance.themeId)
  const c = theme.colors
  const root = document.documentElement

  const vars: Record<string, string> = {
    '--j-bg0': c.bg0,
    '--j-bg1': c.bg1,
    '--j-glass-rgb': c.glassRgb,
    '--j-glass-alpha': String(settings.appearance.glassOpacity),
    '--j-glass-border': c.glassBorder,
    '--j-primary': c.primary,
    '--j-primary-dim': c.primaryDim,
    '--j-good': c.good,
    '--j-warn': c.warn,
    '--j-danger': c.danger,
    '--j-text': c.text,
    '--j-text-dim': c.textDim,
    '--j-text-faint': c.textFaint,
    '--j-glow': c.glow,
    '--j-font-mono': theme.fonts.mono,
    '--j-font-sans': theme.fonts.sans,
    '--j-speed': String(settings.appearance.animationSpeed),
    '--j-blur': settings.appearance.blur ? '14px' : '0px'
  }
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value)
  }
  root.dataset.theme = theme.id
  root.dataset.reducedMotion = String(settings.appearance.reducedMotion)
}
