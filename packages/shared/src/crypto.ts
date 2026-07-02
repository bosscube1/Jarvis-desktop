/** Crypto dashboard types shared between main (cryptoService) and widgets. */

export interface CryptoConfig {
  /** exchange symbols, e.g. "BTCUSDT" */
  watchlist: string[]
}

export const DEFAULT_CRYPTO_CONFIG: CryptoConfig = {
  watchlist: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']
}

export interface Ticker {
  symbol: string
  price: number
  /** 24h change percent */
  changePct: number
}

export type TickerMap = Record<string, Ticker>

export const KLINE_INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1d'] as const
export type KlineInterval = (typeof KLINE_INTERVALS)[number]

export interface Candle {
  /** open time, unix seconds (lightweight-charts convention) */
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface KlineUpdate {
  symbol: string
  interval: KlineInterval
  candle: Candle
}

export interface FearGreed {
  value: number
  label: string
  updatedAt: number
}

export interface FundingInfo {
  symbol: string
  /** current funding rate as a fraction (0.0001 = 0.01%) */
  rate: number
  /** unix ms of the next funding event */
  nextFundingTime: number
}

export interface LiquidationPrint {
  symbol: string
  side: 'long' | 'short'
  usd: number
  price: number
  at: number
}

export interface LiquidationSummary {
  /** rolling window totals (last hour) */
  longUsd: number
  shortUsd: number
  count: number
  recent: LiquidationPrint[]
}

export interface PriceAlert {
  id: string
  symbol: string
  direction: 'above' | 'below'
  price: number
  createdAt: number
}

export interface CryptoSummary {
  tickers: TickerMap
  fearGreed: FearGreed | null
  /** which market-data source is currently live */
  source: 'binance' | 'bybit' | 'offline'
}

/* ---- news --------------------------------------------------------------- */

export interface NewsItem {
  title: string
  link: string
  source: string
  publishedAt: number
}

export const DEFAULT_NEWS_FEEDS = [
  'https://cointelegraph.com/rss',
  'https://decrypt.co/feed',
  'https://www.coindesk.com/arc/outboundfeeds/rss/'
]
