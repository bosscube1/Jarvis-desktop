import type { GeocodeResult, WeatherData } from '@shared/widgets'
import { createLogger } from '@main/core/logger'

/**
 * Weather via Open-Meteo (free, keyless, ~10k req/day fair use).
 * Results cached 10 minutes per coordinate pair; renderers always go through
 * the main process (renderer CSP allows no remote connections).
 */

const log = createLogger('weather')
const CACHE_MS = 10 * 60 * 1000

const cache = new Map<string, WeatherData>()

export async function geocode(query: string): Promise<GeocodeResult[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', q)
  url.searchParams.set('count', '6')
  url.searchParams.set('language', 'en')
  url.searchParams.set('format', 'json')
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`geocoding failed: HTTP ${res.status}`)
  const body = (await res.json()) as {
    results?: Array<{
      name: string
      country?: string
      admin1?: string
      latitude: number
      longitude: number
    }>
  }
  return (body.results ?? []).map((r) => ({
    name: r.name,
    country: r.country ?? '',
    admin1: r.admin1,
    latitude: r.latitude,
    longitude: r.longitude
  }))
}

export async function getWeather(latitude: number, longitude: number): Promise<WeatherData> {
  const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached

  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(latitude))
  url.searchParams.set('longitude', String(longitude))
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day'
  )
  url.searchParams.set('hourly', 'temperature_2m')
  url.searchParams.set('daily', 'temperature_2m_min,temperature_2m_max,weather_code')
  url.searchParams.set('forecast_days', '5')
  url.searchParams.set('forecast_hours', '12')
  url.searchParams.set('timezone', 'auto')

  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`weather fetch failed: HTTP ${res.status}`)
  const body = (await res.json()) as {
    current: {
      temperature_2m: number
      apparent_temperature: number
      weather_code: number
      wind_speed_10m: number
      relative_humidity_2m: number
      is_day: number
    }
    hourly: { temperature_2m: number[] }
    daily: {
      time: string[]
      temperature_2m_min: number[]
      temperature_2m_max: number[]
      weather_code: number[]
    }
  }

  const data: WeatherData = {
    current: {
      temperatureC: body.current.temperature_2m,
      apparentC: body.current.apparent_temperature,
      weatherCode: body.current.weather_code,
      windKmh: body.current.wind_speed_10m,
      humidityPct: body.current.relative_humidity_2m,
      isDay: body.current.is_day === 1
    },
    hourlyTempsC: body.hourly.temperature_2m,
    daily: body.daily.time.map((date, i) => ({
      date,
      minC: body.daily.temperature_2m_min[i],
      maxC: body.daily.temperature_2m_max[i],
      weatherCode: body.daily.weather_code[i]
    })),
    fetchedAt: Date.now()
  }
  cache.set(key, data)
  log.info(`fetched ${key}`)
  return data
}
