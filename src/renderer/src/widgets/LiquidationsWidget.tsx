import { useEffect, useState } from 'react'
import type { LiquidationSummary } from '@shared/crypto'
import { jarvis } from '@renderer/lib/jarvis'
import { useCryptoEngine, formatUsd, formatPrice } from './useCrypto'
import type { WidgetProps } from './types'

/**
 * Liquidations widget — rolling 1h long/short totals (self-aggregated from
 * the exchange liquidation stream) plus the largest recent prints.
 */

export default function LiquidationsWidget(_props: WidgetProps): React.JSX.Element {
  useCryptoEngine()
  const [summary, setSummary] = useState<LiquidationSummary | null>(null)

  useEffect(() => jarvis.on('crypto:liquidations', setSummary), [])

  if (!summary) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        LISTENING FOR LIQUIDATIONS
      </div>
    )
  }

  const total = summary.longUsd + summary.shortUsd
  const longShare = total > 0 ? summary.longUsd / total : 0.5

  return (
    <div className="flex h-full flex-col gap-2 p-3.5 pt-6">
      <div className="mono flex justify-between text-[10px] tracking-[0.12em]">
        <span style={{ color: 'var(--j-danger)' }}>LONGS {formatUsd(summary.longUsd)}</span>
        <span style={{ color: 'var(--j-good)' }}>SHORTS {formatUsd(summary.shortUsd)}</span>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded-full" style={{ background: 'rgb(255 255 255 / 0.07)' }}>
        <div className="h-full" style={{ width: `${longShare * 100}%`, background: 'var(--j-danger)' }} />
        <div className="h-full flex-1" style={{ background: 'var(--j-good)' }} />
      </div>

      <div className="flex-1 overflow-y-auto">
        {summary.recent.length === 0 && (
          <div className="mono flex h-full items-center justify-center text-[9px] tracking-[0.2em] text-[var(--j-text-faint)]">
            NO PRINTS THIS HOUR
          </div>
        )}
        {summary.recent.map((print, i) => (
          <div key={`${print.at}-${i}`} className="mono flex items-center gap-2 py-0.5 text-[10px]">
            <span
              className="w-10"
              style={{ color: print.side === 'long' ? 'var(--j-danger)' : 'var(--j-good)' }}
            >
              {print.side.toUpperCase()}
            </span>
            <span className="w-12 text-[var(--j-text-dim)]">{print.symbol.replace('USDT', '')}</span>
            <span className="flex-1 text-right text-[var(--j-text)]">{formatUsd(print.usd)}</span>
            <span className="w-16 text-right text-[var(--j-text-faint)]">@{formatPrice(print.price)}</span>
          </div>
        ))}
      </div>
      <div className="mono text-center text-[8px] tracking-[0.25em] text-[var(--j-text-faint)]">
        ROLLING 1H · {summary.count} EVENTS
      </div>
    </div>
  )
}
