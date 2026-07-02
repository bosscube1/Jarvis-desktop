import { randomUUID } from 'node:crypto'
import {
  DEFAULT_CRYPTO_CONFIG,
  type Candle,
  type CryptoConfig,
  type CryptoSummary,
  type FearGreed,
  type FundingInfo,
  type KlineInterval,
  type LiquidationPrint,
  type LiquidationSummary,
  type PriceAlert,
  type Ticker,
  type TickerMap
} from '@shared/crypto'
import { kvGet, kvSet } from '@main/core/db'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import * as tts from './ttsService'
import { notify } from './notificationService'

/**
 * Crypto market data engine.
 *
 * Sources (public, keyless):
 *  - Spot tickers + klines: Binance market-data hosts
 *    (data-api/data-stream.binance.vision) with automatic failover to Bybit
 *    v5 public endpoints (Binance 451-geoblocks some regions).
 *  - Liquidations: Bybit allLiquidation stream (Binance futures hosts are
 *    the geoblock-prone ones; Bybit serves everywhere).
 *  - Fear & Greed: alternative.me (1 h cache).
 *  - Funding: Bybit linear tickers REST, 5 min poll.
 *
 * The whole engine runs only while the overlay is visible AND at least one
 * crypto widget is mounted (refcounted subscribe) — idle CPU discipline.
 */

const log = createLogger('crypto')

const TICKER_BROADCAST_MS = 1000
const LIQ_WINDOW_MS = 3600_000
const LIQ_BROADCAST_MS = 5000
const FUNDING_POLL_MS = 5 * 60_000
const FNG_CACHE_MS = 3600_000
const RECONNECT_BASE_MS = 2000

const CONFIG_KEY = 'crypto-config'
const ALERTS_KEY = 'crypto-alerts'

/* ---- config / alerts persistence ---------------------------------------- */

export function getCryptoConfig(): CryptoConfig {
  const stored = kvGet<CryptoConfig>(CONFIG_KEY)
  if (stored && Array.isArray(stored.watchlist) && stored.watchlist.length > 0) return stored
  return structuredClone(DEFAULT_CRYPTO_CONFIG)
}

export function setCryptoConfig(config: CryptoConfig): CryptoConfig {
  const clean: CryptoConfig = {
    watchlist: [...new Set(config.watchlist.map((s) => s.toUpperCase().trim()).filter(Boolean))]
  }
  kvSet(CONFIG_KEY, clean)
  engine.onConfigChanged()
  return clean
}

export function listAlerts(): PriceAlert[] {
  return kvGet<PriceAlert[]>(ALERTS_KEY) ?? []
}

export function addAlert(symbol: string, direction: 'above' | 'below', price: number): PriceAlert[] {
  const alerts = listAlerts()
  alerts.push({
    id: randomUUID(),
    symbol: symbol.toUpperCase(),
    direction,
    price,
    createdAt: Date.now()
  })
  kvSet(ALERTS_KEY, alerts)
  return alerts
}

export function removeAlert(id: string): PriceAlert[] {
  const alerts = listAlerts().filter((a) => a.id !== id)
  kvSet(ALERTS_KEY, alerts)
  return alerts
}

/* ---- REST helpers -------------------------------------------------------- */

const BYBIT_INTERVAL: Record<KlineInterval, string> = {
  '1m': '1',
  '5m': '5',
  '15m': '15',
  '1h': '60',
  '4h': '240',
  '1d': 'D'
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return (await res.json()) as T
}

export async function fetchKlines(
  symbol: string,
  interval: KlineInterval,
  limit = 300
): Promise<Candle[]> {
  try {
    const raw = await fetchJson<Array<[number, string, string, string, string, string]>>(
      `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`
    )
    return raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5])
    }))
  } catch (err) {
    log.warn(`binance klines failed (${String(err)}) — trying bybit`)
    const body = await fetchJson<{
      result: { list: Array<[string, string, string, string, string, string, string]> }
    }>(
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${symbol}&interval=${BYBIT_INTERVAL[interval]}&limit=${limit}`
    )
    return body.result.list
      .map((k) => ({
        time: Math.floor(Number(k[0]) / 1000),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5])
      }))
      .reverse()
  }
}

export async function fetchFunding(symbols: string[]): Promise<FundingInfo[]> {
  const out: FundingInfo[] = []
  for (const symbol of symbols) {
    try {
      const body = await fetchJson<{
        result: { list: Array<{ symbol: string; fundingRate: string; nextFundingTime: string }> }
      }>(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${symbol}`)
      const row = body.result.list[0]
      if (row) {
        out.push({
          symbol,
          rate: Number(row.fundingRate),
          nextFundingTime: Number(row.nextFundingTime)
        })
      }
    } catch (err) {
      log.warn(`funding fetch failed for ${symbol}: ${String(err)}`)
    }
  }
  return out
}

let fngCache: FearGreed | null = null

export async function fetchFearGreed(): Promise<FearGreed | null> {
  if (fngCache && Date.now() - fngCache.updatedAt < FNG_CACHE_MS) return fngCache
  try {
    const body = await fetchJson<{ data: Array<{ value: string; value_classification: string }> }>(
      'https://api.alternative.me/fng/?limit=1&format=json'
    )
    const row = body.data[0]
    fngCache = {
      value: Number(row.value),
      label: row.value_classification,
      updatedAt: Date.now()
    }
    return fngCache
  } catch (err) {
    log.warn(`fear&greed fetch failed: ${String(err)}`)
    return fngCache
  }
}

/* ---- live engine ---------------------------------------------------------- */

type Source = 'binance' | 'bybit' | 'offline'

class CryptoEngine {
  private subscribers = 0
  private uiVisible = true
  private source: Source = 'offline'

  private spotWs: WebSocket | null = null
  private liqWs: WebSocket | null = null
  private reconnectAttempt = 0
  private binanceFailed = false

  private tickers: TickerMap = {}
  private tickersDirty = false
  private klineSubs = new Map<string, number>() // "SYMBOL:interval" → refcount

  private liqPrints: LiquidationPrint[] = []

  private timers: NodeJS.Timeout[] = []

  /* -- lifecycle -- */

  private active(): boolean {
    return this.subscribers > 0 && this.uiVisible
  }

  subscribe(): void {
    this.subscribers++
    this.ensure()
  }

  unsubscribe(): void {
    this.subscribers = Math.max(0, this.subscribers - 1)
    this.ensure()
  }

  setUiVisible(visible: boolean): void {
    if (this.uiVisible === visible) return
    this.uiVisible = visible
    this.ensure()
  }

  onConfigChanged(): void {
    if (this.active()) {
      this.teardownSockets()
      this.connect()
    }
  }

  private ensure(): void {
    if (this.active() && !this.spotWs) {
      this.connect()
      this.startTimers()
    } else if (!this.active() && this.spotWs) {
      this.teardownSockets()
      this.stopTimers()
      log.info('paused (no subscribers or overlay hidden)')
    }
  }

  private startTimers(): void {
    const tickerTimer = setInterval(() => {
      if (this.tickersDirty) {
        this.tickersDirty = false
        broadcast('crypto:tickers', { ...this.tickers })
        this.checkAlerts()
      }
    }, TICKER_BROADCAST_MS)
    const liqTimer = setInterval(() => this.broadcastLiquidations(), LIQ_BROADCAST_MS)
    tickerTimer.unref()
    liqTimer.unref()
    this.timers = [tickerTimer, liqTimer]
  }

  private stopTimers(): void {
    for (const t of this.timers) clearInterval(t)
    this.timers = []
  }

  /* -- kline chart subscriptions (refcounted per symbol:interval) -- */

  subscribeKline(symbol: string, interval: KlineInterval): void {
    const key = `${symbol.toUpperCase()}:${interval}`
    this.klineSubs.set(key, (this.klineSubs.get(key) ?? 0) + 1)
    if ((this.klineSubs.get(key) ?? 0) === 1) this.onConfigChanged()
  }

  unsubscribeKline(symbol: string, interval: KlineInterval): void {
    const key = `${symbol.toUpperCase()}:${interval}`
    const next = (this.klineSubs.get(key) ?? 1) - 1
    if (next <= 0) {
      this.klineSubs.delete(key)
      this.onConfigChanged()
    } else {
      this.klineSubs.set(key, next)
    }
  }

  /* -- sockets -- */

  private connect(): void {
    if (this.binanceFailed) {
      this.connectBybitSpot()
    } else {
      this.connectBinanceSpot()
    }
    this.connectBybitLiquidations()
  }

  private teardownSockets(): void {
    for (const ws of [this.spotWs, this.liqWs]) {
      if (ws) {
        ws.onclose = null
        ws.onerror = null
        try {
          ws.close()
        } catch {
          /* already closed */
        }
      }
    }
    this.spotWs = null
    this.liqWs = null
    this.source = 'offline'
  }

  private scheduleReconnect(): void {
    if (!this.active()) return
    const delay = Math.min(60_000, RECONNECT_BASE_MS * 2 ** this.reconnectAttempt)
    this.reconnectAttempt++
    setTimeout(() => {
      if (this.active() && !this.spotWs) this.connect()
    }, delay).unref()
  }

  private connectBinanceSpot(): void {
    const watchlist = getCryptoConfig().watchlist
    const streams = [
      ...watchlist.map((s) => `${s.toLowerCase()}@miniTicker`),
      ...[...this.klineSubs.keys()].map((key) => {
        const [symbol, interval] = key.split(':')
        return `${symbol.toLowerCase()}@kline_${interval}`
      })
    ]
    const url = `wss://data-stream.binance.vision/stream?streams=${streams.join('/')}`
    const ws = new WebSocket(url)
    this.spotWs = ws

    ws.onopen = () => {
      this.source = 'binance'
      this.reconnectAttempt = 0
      log.info(`binance spot connected (${streams.length} streams)`)
    }
    ws.onmessage = (event) => {
      try {
        const { data } = JSON.parse(String(event.data)) as { data: Record<string, unknown> }
        if (!data) return
        if (data.e === '24hrMiniTicker') {
          const close = Number(data.c)
          const open = Number(data.o)
          this.updateTicker({
            symbol: String(data.s),
            price: close,
            changePct: open > 0 ? ((close - open) / open) * 100 : 0
          })
        } else if (data.e === 'kline') {
          const k = data.k as Record<string, unknown>
          broadcast('crypto:kline', {
            symbol: String(data.s),
            interval: String(k.i) as KlineInterval,
            candle: {
              time: Math.floor(Number(k.t) / 1000),
              open: Number(k.o),
              high: Number(k.h),
              low: Number(k.l),
              close: Number(k.c),
              volume: Number(k.v)
            }
          })
        }
      } catch {
        /* malformed frame — skip */
      }
    }
    ws.onclose = () => {
      this.spotWs = null
      if (this.source !== 'binance') {
        // never opened successfully — likely 451 geoblock; fail over
        log.warn('binance spot unreachable — failing over to bybit')
        this.binanceFailed = true
        if (this.active()) this.connectBybitSpot()
      } else {
        this.source = 'offline'
        this.scheduleReconnect()
      }
    }
    ws.onerror = () => {
      /* onclose follows */
    }
  }

  private connectBybitSpot(): void {
    const ws = new WebSocket('wss://stream.bybit.com/v5/public/spot')
    this.spotWs = ws

    ws.onopen = () => {
      this.source = 'bybit'
      this.reconnectAttempt = 0
      const args = [
        ...getCryptoConfig().watchlist.map((s) => `tickers.${s}`),
        ...[...this.klineSubs.keys()].map((key) => {
          const [symbol, interval] = key.split(':')
          return `kline.${BYBIT_INTERVAL[interval as KlineInterval]}.${symbol}`
        })
      ]
      ws.send(JSON.stringify({ op: 'subscribe', args }))
      log.info(`bybit spot connected (${args.length} topics)`)
    }
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          topic?: string
          data?: unknown
        }
        if (!msg.topic || !msg.data) return
        if (msg.topic.startsWith('tickers.')) {
          const d = msg.data as { symbol: string; lastPrice: string; price24hPcnt: string }
          this.updateTicker({
            symbol: d.symbol,
            price: Number(d.lastPrice),
            changePct: Number(d.price24hPcnt) * 100
          })
        } else if (msg.topic.startsWith('kline.')) {
          const [, bybitInterval, symbol] = msg.topic.split('.')
          const interval = (Object.entries(BYBIT_INTERVAL).find(
            ([, v]) => v === bybitInterval
          )?.[0] ?? '1m') as KlineInterval
          const rows = msg.data as Array<{
            start: number
            open: string
            high: string
            low: string
            close: string
            volume: string
          }>
          for (const row of rows) {
            broadcast('crypto:kline', {
              symbol,
              interval,
              candle: {
                time: Math.floor(row.start / 1000),
                open: Number(row.open),
                high: Number(row.high),
                low: Number(row.low),
                close: Number(row.close),
                volume: Number(row.volume)
              }
            })
          }
        }
      } catch {
        /* skip */
      }
    }
    ws.onclose = () => {
      this.spotWs = null
      this.source = 'offline'
      this.scheduleReconnect()
    }
    ws.onerror = () => {
      /* onclose follows */
    }
  }

  private connectBybitLiquidations(): void {
    if (this.liqWs) return
    const ws = new WebSocket('wss://stream.bybit.com/v5/public/linear')
    this.liqWs = ws

    ws.onopen = () => {
      const args = getCryptoConfig().watchlist.map((s) => `allLiquidation.${s}`)
      ws.send(JSON.stringify({ op: 'subscribe', args }))
      log.info('bybit liquidation stream connected')
    }
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          topic?: string
          data?: Array<{ T: number; s: string; S: string; v: string; p: string }>
        }
        if (!msg.topic?.startsWith('allLiquidation') || !msg.data) return
        for (const row of msg.data) {
          const price = Number(row.p)
          const usd = Number(row.v) * price
          this.liqPrints.push({
            symbol: row.s,
            // Bybit reports the order side that closed the position:
            // Buy order = short position liquidated
            side: row.S === 'Buy' ? 'short' : 'long',
            usd,
            price,
            at: row.T
          })
        }
      } catch {
        /* skip */
      }
    }
    ws.onclose = () => {
      this.liqWs = null
      if (this.active()) {
        setTimeout(() => {
          if (this.active() && !this.liqWs) this.connectBybitLiquidations()
        }, 5000).unref()
      }
    }
    ws.onerror = () => {
      /* onclose follows */
    }
  }

  /* -- data flow -- */

  private updateTicker(ticker: Ticker): void {
    this.tickers[ticker.symbol] = ticker
    this.tickersDirty = true
  }

  private broadcastLiquidations(): void {
    const cutoff = Date.now() - LIQ_WINDOW_MS
    this.liqPrints = this.liqPrints.filter((p) => p.at >= cutoff)
    const summary: LiquidationSummary = {
      longUsd: this.liqPrints.filter((p) => p.side === 'long').reduce((a, p) => a + p.usd, 0),
      shortUsd: this.liqPrints.filter((p) => p.side === 'short').reduce((a, p) => a + p.usd, 0),
      count: this.liqPrints.length,
      recent: [...this.liqPrints]
        .sort((a, b) => b.usd - a.usd)
        .slice(0, 6)
        .sort((a, b) => b.at - a.at)
    }
    broadcast('crypto:liquidations', summary)
  }

  private checkAlerts(): void {
    const alerts = listAlerts()
    if (alerts.length === 0) return
    const remaining: PriceAlert[] = []
    for (const alert of alerts) {
      const ticker = this.tickers[alert.symbol]
      const fired =
        ticker &&
        ((alert.direction === 'above' && ticker.price >= alert.price) ||
          (alert.direction === 'below' && ticker.price <= alert.price))
      if (fired) {
        const message = `${alert.symbol.replace('USDT', '')} is ${alert.direction} ${alert.price}: now ${ticker.price}`
        log.info(`ALERT ${message}`)
        broadcast('crypto:alert', { alert, price: ticker.price })
        notify({
          kind: 'warn',
          title: `Price alert: ${alert.symbol.replace('USDT', '')} ${alert.direction} ${alert.price}`,
          body: `Now trading at ${ticker.price}`,
          source: 'crypto'
        })
        void tts.speak(`Price alert. ${message}.`)
      } else {
        remaining.push(alert)
      }
    }
    if (remaining.length !== alerts.length) kvSet(ALERTS_KEY, remaining)
  }

  async summary(): Promise<CryptoSummary> {
    return {
      tickers: { ...this.tickers },
      fearGreed: await fetchFearGreed(),
      source: this.source
    }
  }

  /** periodic funding broadcast while active */
  initFundingLoop(): void {
    const poll = async (): Promise<void> => {
      if (!this.active()) return
      const funding = await fetchFunding(getCryptoConfig().watchlist)
      if (funding.length > 0) broadcast('crypto:funding', funding)
    }
    const timer = setInterval(() => void poll(), FUNDING_POLL_MS)
    timer.unref()
    // fire shortly after first activation
    setTimeout(() => void poll(), 5000).unref()
  }

  shutdown(): void {
    this.teardownSockets()
    this.stopTimers()
  }
}

export const engine = new CryptoEngine()
