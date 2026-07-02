/**
 * Widget system types shared between main (persistence, palette commands)
 * and renderer (canvas + widget components).
 */

export const WIDGET_TYPES = [
  'clock',
  'weather',
  'system',
  'notes',
  'todo',
  'pomodoro',
  'battery',
  'media',
  'crypto',
  'chart',
  'feargreed',
  'funding',
  'liquidations',
  'news'
] as const

export type WidgetType = (typeof WIDGET_TYPES)[number]

export interface WidgetInstance {
  /** uuid */
  id: string
  type: WidgetType
  /** position + size in CSS pixels within the overlay work area */
  x: number
  y: number
  w: number
  h: number
  /** per-widget persisted state (notes text, todo items, weather location…) */
  config: Record<string, unknown>
}

export const WIDGET_META: Record<
  WidgetType,
  { title: string; defaultSize: { w: number; h: number }; minSize: { w: number; h: number } }
> = {
  clock: { title: 'Clock', defaultSize: { w: 260, h: 130 }, minSize: { w: 180, h: 100 } },
  weather: { title: 'Weather', defaultSize: { w: 280, h: 190 }, minSize: { w: 220, h: 150 } },
  system: { title: 'System', defaultSize: { w: 300, h: 190 }, minSize: { w: 240, h: 150 } },
  notes: { title: 'Notes', defaultSize: { w: 300, h: 220 }, minSize: { w: 200, h: 140 } },
  todo: { title: 'To-Do', defaultSize: { w: 300, h: 260 }, minSize: { w: 220, h: 160 } },
  pomodoro: { title: 'Pomodoro', defaultSize: { w: 240, h: 200 }, minSize: { w: 200, h: 180 } },
  battery: { title: 'Battery', defaultSize: { w: 220, h: 110 }, minSize: { w: 180, h: 90 } },
  media: { title: 'Now Playing', defaultSize: { w: 320, h: 130 }, minSize: { w: 260, h: 110 } },
  crypto: { title: 'Watchlist', defaultSize: { w: 280, h: 190 }, minSize: { w: 230, h: 120 } },
  chart: { title: 'Chart', defaultSize: { w: 460, h: 280 }, minSize: { w: 320, h: 200 } },
  feargreed: { title: 'Fear & Greed', defaultSize: { w: 220, h: 150 }, minSize: { w: 180, h: 130 } },
  funding: { title: 'Funding', defaultSize: { w: 260, h: 140 }, minSize: { w: 220, h: 110 } },
  liquidations: { title: 'Liquidations', defaultSize: { w: 300, h: 200 }, minSize: { w: 250, h: 150 } },
  news: { title: 'News', defaultSize: { w: 340, h: 260 }, minSize: { w: 260, h: 160 } }
}

/* ---- media (now playing, via JarvisBridge GSMTC) ----------------------- */

export interface MediaInfo {
  title: string
  artist: string
  album: string
  /** AppUserModelID of the source player (Spotify, browser, …) */
  appId: string
  /** "playing" | "paused" | "stopped" | … (GSMTC PlaybackStatus, lowercase) */
  status: string
  positionMs: number
  durationMs: number
  thumbnailBase64?: string | null
}

export type MediaAction = 'play' | 'pause' | 'toggle' | 'next' | 'previous'

/* ---- weather ----------------------------------------------------------- */

export interface GeocodeResult {
  name: string
  country: string
  admin1?: string
  latitude: number
  longitude: number
}

export interface WeatherCurrent {
  temperatureC: number
  apparentC: number
  weatherCode: number
  windKmh: number
  humidityPct: number
  isDay: boolean
}

export interface WeatherDaily {
  date: string
  minC: number
  maxC: number
  weatherCode: number
}

export interface WeatherData {
  current: WeatherCurrent
  hourlyTempsC: number[]
  daily: WeatherDaily[]
  fetchedAt: number
}

/** WMO weather interpretation codes → short label. */
export function weatherCodeLabel(code: number): string {
  if (code === 0) return 'CLEAR'
  if (code === 1) return 'MOSTLY CLEAR'
  if (code === 2) return 'PARTLY CLOUDY'
  if (code === 3) return 'OVERCAST'
  if (code === 45 || code === 48) return 'FOG'
  if (code >= 51 && code <= 57) return 'DRIZZLE'
  if (code >= 61 && code <= 67) return 'RAIN'
  if (code >= 71 && code <= 77) return 'SNOW'
  if (code >= 80 && code <= 82) return 'SHOWERS'
  if (code >= 85 && code <= 86) return 'SNOW SHOWERS'
  if (code === 95) return 'THUNDERSTORM'
  if (code >= 96) return 'HAIL STORM'
  return 'UNKNOWN'
}
