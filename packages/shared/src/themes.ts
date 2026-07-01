/**
 * Theme system.
 *
 * A theme is a flat set of design tokens. The renderer maps tokens to CSS
 * custom properties (`--j-*`) on the document root; every component styles
 * itself exclusively through those variables, so switching themes is a
 * single re-render with CSS transitions doing the morph.
 */

export interface ThemeTokens {
  id: string
  name: string
  /** dark base colors */
  colors: {
    /** deepest background (used behind modals / boot) */
    bg0: string
    /** panel background tint (pre-opacity) */
    bg1: string
    /** glass fill — rgb triplet, alpha applied from settings */
    glassRgb: string
    glassBorder: string
    /** primary accent — active info, live readouts */
    primary: string
    primaryDim: string
    /** confirmed-good states */
    good: string
    /** accents and warnings */
    warn: string
    /** stop / danger */
    danger: string
    text: string
    textDim: string
    textFaint: string
    /** glow color used for soft shadows around active elements */
    glow: string
  }
  fonts: {
    mono: string
    sans: string
  }
}

const MONO = `'Cascadia Mono', 'Cascadia Code', Consolas, 'Courier New', monospace`
const SANS = `'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif`

function theme(
  id: string,
  name: string,
  colors: Omit<ThemeTokens['colors'], 'glassRgb'> & { glassRgb: string }
): ThemeTokens {
  return { id, name, colors, fonts: { mono: MONO, sans: SANS } }
}

export const BUILT_IN_THEMES: ThemeTokens[] = [
  theme('jarvis-blue', 'Jarvis Blue', {
    bg0: '#04080F',
    bg1: '#0A1220',
    glassRgb: '10 18 32',
    glassBorder: 'rgba(56, 225, 255, 0.16)',
    primary: '#38E1FF',
    primaryDim: 'rgba(56, 225, 255, 0.45)',
    good: '#34E8A0',
    warn: '#FFB454',
    danger: '#FF4B5C',
    text: '#E8F4FF',
    textDim: 'rgba(232, 244, 255, 0.62)',
    textFaint: 'rgba(232, 244, 255, 0.34)',
    glow: 'rgba(56, 225, 255, 0.35)'
  }),
  theme('amber', 'Amber', {
    bg0: '#0C0803',
    bg1: '#171006',
    glassRgb: '23 16 6',
    glassBorder: 'rgba(255, 180, 84, 0.16)',
    primary: '#FFB454',
    primaryDim: 'rgba(255, 180, 84, 0.45)',
    good: '#34E8A0',
    warn: '#FFD166',
    danger: '#FF4B5C',
    text: '#FFF4E4',
    textDim: 'rgba(255, 244, 228, 0.62)',
    textFaint: 'rgba(255, 244, 228, 0.34)',
    glow: 'rgba(255, 180, 84, 0.35)'
  }),
  theme('emerald', 'Emerald', {
    bg0: '#030C08',
    bg1: '#071811',
    glassRgb: '7 24 17',
    glassBorder: 'rgba(52, 232, 160, 0.16)',
    primary: '#34E8A0',
    primaryDim: 'rgba(52, 232, 160, 0.45)',
    good: '#34E8A0',
    warn: '#FFB454',
    danger: '#FF4B5C',
    text: '#E6FFF4',
    textDim: 'rgba(230, 255, 244, 0.62)',
    textFaint: 'rgba(230, 255, 244, 0.34)',
    glow: 'rgba(52, 232, 160, 0.35)'
  }),
  theme('red', 'Red', {
    bg0: '#0D0405',
    bg1: '#1A090B',
    glassRgb: '26 9 11',
    glassBorder: 'rgba(255, 75, 92, 0.16)',
    primary: '#FF4B5C',
    primaryDim: 'rgba(255, 75, 92, 0.45)',
    good: '#34E8A0',
    warn: '#FFB454',
    danger: '#FF7A85',
    text: '#FFECEE',
    textDim: 'rgba(255, 236, 238, 0.62)',
    textFaint: 'rgba(255, 236, 238, 0.34)',
    glow: 'rgba(255, 75, 92, 0.35)'
  }),
  theme('purple', 'Purple', {
    bg0: '#08040F',
    bg1: '#120A20',
    glassRgb: '18 10 32',
    glassBorder: 'rgba(176, 124, 255, 0.16)',
    primary: '#B07CFF',
    primaryDim: 'rgba(176, 124, 255, 0.45)',
    good: '#34E8A0',
    warn: '#FFB454',
    danger: '#FF4B5C',
    text: '#F2EAFF',
    textDim: 'rgba(242, 234, 255, 0.62)',
    textFaint: 'rgba(242, 234, 255, 0.34)',
    glow: 'rgba(176, 124, 255, 0.35)'
  }),
  theme('monochrome', 'Monochrome', {
    bg0: '#060708',
    bg1: '#101214',
    glassRgb: '16 18 20',
    glassBorder: 'rgba(230, 237, 243, 0.14)',
    primary: '#E6EDF3',
    primaryDim: 'rgba(230, 237, 243, 0.45)',
    good: '#9BE9C8',
    warn: '#E8CD9A',
    danger: '#E89AA3',
    text: '#F0F3F6',
    textDim: 'rgba(240, 243, 246, 0.62)',
    textFaint: 'rgba(240, 243, 246, 0.34)',
    glow: 'rgba(230, 237, 243, 0.25)'
  })
]

export function getTheme(id: string): ThemeTokens {
  return BUILT_IN_THEMES.find((t) => t.id === id) ?? BUILT_IN_THEMES[0]
}
