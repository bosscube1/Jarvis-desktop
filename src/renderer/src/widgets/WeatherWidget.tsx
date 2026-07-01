import { useCallback, useEffect, useState } from 'react'
import type { GeocodeResult, WeatherData } from '@shared/widgets'
import { weatherCodeLabel } from '@shared/widgets'
import { jarvis, createUiLogger } from '@renderer/lib/jarvis'
import Sparkline from '@renderer/components/Sparkline'
import type { WidgetProps } from './types'

/**
 * Weather via Open-Meteo (fetched in main). Until a location is chosen the
 * widget shows an inline search; afterwards: current conditions, a 12h
 * temperature sparkline and a 4-day min/max strip. Location is per-widget
 * config, so multiple weather widgets can track different places.
 */

const log = createUiLogger('weather')
const REFRESH_MS = 10 * 60 * 1000

interface LocationConfig {
  name: string
  lat: number
  lon: number
}

function getLocation(config: Record<string, unknown>): LocationConfig | null {
  const { name, lat, lon } = config as Partial<LocationConfig>
  return typeof name === 'string' && typeof lat === 'number' && typeof lon === 'number'
    ? { name, lat, lon }
    : null
}

function LocationPicker({
  interactive,
  onPick
}: {
  interactive: boolean
  onPick: (r: GeocodeResult) => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeocodeResult[]>([])

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([])
      return
    }
    const timer = setTimeout(() => {
      jarvis
        .invoke('weather:geocode', query)
        .then(setResults)
        .catch((err) => log.warn(`geocode failed: ${String(err)}`))
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  if (!interactive && results.length === 0 && query === '') {
    return (
      <div className="mono flex h-full items-center justify-center px-4 text-center text-[10px] leading-relaxed tracking-[0.2em] text-[var(--j-text-faint)]">
        HOVER + TYPE TO SET LOCATION
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col gap-1 p-3 pt-7">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search city…"
        spellCheck={false}
        className="w-full rounded-md border border-[var(--j-glass-border)] bg-transparent px-2 py-1 text-[12px] text-[var(--j-text)] outline-none placeholder:text-[var(--j-text-faint)]"
      />
      <div className="flex-1 overflow-y-auto">
        {results.map((r) => (
          <button
            key={`${r.latitude},${r.longitude}`}
            type="button"
            onClick={() => onPick(r)}
            className="block w-full cursor-pointer truncate rounded border-0 bg-transparent px-2 py-1 text-left text-[12px] text-[var(--j-text-dim)] hover:text-[var(--j-primary)]"
          >
            {r.name}
            <span className="text-[var(--j-text-faint)]">
              {' '}
              — {[r.admin1, r.country].filter(Boolean).join(', ')}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default function WeatherWidget({ instance, interactive, updateConfig }: WidgetProps): React.JSX.Element {
  const location = getLocation(instance.config)
  const [data, setData] = useState<WeatherData | null>(null)
  const [error, setError] = useState(false)

  const refresh = useCallback(() => {
    if (!location) return
    jarvis
      .invoke('weather:get', location.lat, location.lon)
      .then((d) => {
        setData(d)
        setError(false)
      })
      .catch((err) => {
        setError(true)
        log.warn(`fetch failed: ${String(err)}`)
      })
  }, [location?.lat, location?.lon]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, REFRESH_MS)
    return () => clearInterval(interval)
  }, [refresh])

  if (!location) {
    return (
      <LocationPicker
        interactive={interactive}
        onPick={(r) =>
          updateConfig({
            name: r.name,
            lat: r.latitude,
            lon: r.longitude
          })
        }
      />
    )
  }

  if (error && !data) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-warn)]">
        WEATHER UNAVAILABLE
      </div>
    )
  }
  if (!data) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        LOADING…
      </div>
    )
  }

  const { current } = data

  return (
    <div className="flex h-full flex-col justify-between p-3.5 pt-6">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-baseline gap-2">
            <span
              className="mono text-3xl font-light text-[var(--j-primary)]"
              style={{ textShadow: '0 0 14px var(--j-glow)' }}
            >
              {Math.round(current.temperatureC)}°
            </span>
            <span className="mono text-[10px] tracking-[0.2em] text-[var(--j-text-dim)]">
              {weatherCodeLabel(current.weatherCode)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => interactive && updateConfig({ name: null, lat: null, lon: null })}
            title={interactive ? 'Change location' : undefined}
            className="mono mt-0.5 cursor-pointer border-0 bg-transparent p-0 text-[9px] tracking-[0.3em] text-[var(--j-text-faint)] hover:text-[var(--j-primary)]"
          >
            {location.name.toUpperCase()} ▾
          </button>
        </div>
        <div className="mono text-right text-[9px] leading-4 tracking-[0.15em] text-[var(--j-text-faint)]">
          <div>FEELS {Math.round(current.apparentC)}°</div>
          <div>HUM {Math.round(current.humidityPct)}%</div>
          <div>WIND {Math.round(current.windKmh)} KM/H</div>
        </div>
      </div>

      <Sparkline values={data.hourlyTempsC} width={instance.w - 28} height={30} />

      <div className="flex justify-between">
        {data.daily.slice(1, 5).map((day) => (
          <div key={day.date} className="mono text-center text-[9px] leading-4">
            <div className="tracking-[0.2em] text-[var(--j-text-faint)]">
              {new Date(day.date).toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}
            </div>
            <div className="text-[var(--j-text-dim)]">
              {Math.round(day.maxC)}°<span className="text-[var(--j-text-faint)]">/{Math.round(day.minC)}°</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
