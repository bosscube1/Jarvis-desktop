import { useEffect, useState } from 'react'
import type { FundingInfo } from '@shared/crypto'
import { jarvis } from '@renderer/lib/jarvis'
import { useCryptoEngine } from './useCrypto'
import type { WidgetProps } from './types'

/** Perp funding rates for the watchlist (Bybit linear), with countdown. */

function countdown(nextMs: number): string {
  const remaining = Math.max(0, nextMs - Date.now())
  const h = Math.floor(remaining / 3600_000)
  const m = Math.floor((remaining % 3600_000) / 60_000)
  return `${h}H ${String(m).padStart(2, '0')}M`
}

export default function FundingWidget(_props: WidgetProps): React.JSX.Element {
  useCryptoEngine()
  const [funding, setFunding] = useState<FundingInfo[]>([])
  const [, tick] = useState(0)

  useEffect(() => jarvis.on('crypto:funding', setFunding), [])
  useEffect(() => {
    const interval = setInterval(() => tick((t) => t + 1), 30_000)
    return () => clearInterval(interval)
  }, [])

  if (funding.length === 0) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        AWAITING FUNDING DATA
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col justify-center gap-1.5 px-4 pt-4">
      {funding.map((f) => {
        const pct = f.rate * 100
        // funding beyond ±0.05% per 8h starts being notable
        const color =
          Math.abs(pct) >= 0.05 ? (pct > 0 ? 'var(--j-warn)' : 'var(--j-danger)') : 'var(--j-text-dim)'
        return (
          <div key={f.symbol} className="mono flex items-center text-[11px] tracking-[0.1em]">
            <span className="w-14 text-[var(--j-text)]">{f.symbol.replace('USDT', '')}</span>
            <span className="flex-1 text-right" style={{ color, fontVariantNumeric: 'tabular-nums' }}>
              {pct >= 0 ? '+' : ''}
              {pct.toFixed(4)}%
            </span>
            <span className="w-16 text-right text-[9px] text-[var(--j-text-faint)]">{countdown(f.nextFundingTime)}</span>
          </div>
        )
      })}
      <div className="mono pt-0.5 text-center text-[8px] tracking-[0.25em] text-[var(--j-text-faint)]">
        PERP FUNDING / 8H
      </div>
    </div>
  )
}
