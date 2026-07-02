import { useEffect, useState } from 'react'
import type { TickerMap } from '@shared/crypto'
import { jarvis } from '@renderer/lib/jarvis'

/**
 * Shared hooks for crypto widgets.
 *
 * useCryptoEngine: refcounted activation of the main-process market engine —
 * sockets run only while at least one crypto widget exists (and the overlay
 * is visible; main enforces that side).
 */

export function useCryptoEngine(): void {
  useEffect(() => {
    void jarvis.invoke('crypto:subscribe')
    return () => {
      void jarvis.invoke('crypto:unsubscribe')
    }
  }, [])
}

export function useTickers(): TickerMap {
  const [tickers, setTickers] = useState<TickerMap>({})
  useEffect(() => {
    void jarvis.invoke('crypto:summary').then((s) => setTickers(s.tickers))
    return jarvis.on('crypto:tickers', setTickers)
  }, [])
  return tickers
}

export function formatPrice(price: number): string {
  if (price >= 1000) return price.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (price >= 10) return price.toFixed(2)
  if (price >= 0.1) return price.toFixed(4)
  return price.toPrecision(4)
}

export function formatUsd(usd: number): string {
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(2)}M`
  if (usd >= 1e3) return `$${(usd / 1e3).toFixed(1)}K`
  return `$${usd.toFixed(0)}`
}

export function changeColor(pct: number): string {
  return pct >= 0 ? 'var(--j-good)' : 'var(--j-danger)'
}
