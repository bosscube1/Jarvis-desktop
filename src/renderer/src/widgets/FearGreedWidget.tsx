import { useEffect, useState } from 'react'
import type { FearGreed } from '@shared/crypto'
import { jarvis } from '@renderer/lib/jarvis'
import { useCryptoEngine } from './useCrypto'
import type { WidgetProps } from './types'

/** Fear & Greed index (alternative.me) as a half-gauge. */

function gaugeColor(value: number): string {
  if (value <= 25) return 'var(--j-danger)'
  if (value <= 45) return 'var(--j-warn)'
  if (value <= 55) return 'var(--j-text-dim)'
  return 'var(--j-good)'
}

export default function FearGreedWidget(_props: WidgetProps): React.JSX.Element {
  useCryptoEngine()
  const [fng, setFng] = useState<FearGreed | null>(null)

  useEffect(() => {
    const load = (): void => {
      void jarvis.invoke('crypto:summary').then((s) => setFng(s.fearGreed))
    }
    load()
    const interval = setInterval(load, 30 * 60_000)
    return () => clearInterval(interval)
  }, [])

  if (!fng) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        LOADING…
      </div>
    )
  }

  const color = gaugeColor(fng.value)
  const R = 46
  const HALF = Math.PI * R
  const progress = fng.value / 100

  return (
    <div className="flex h-full flex-col items-center justify-center gap-0.5 pt-4">
      <div className="relative h-[62px] w-[120px]">
        <svg width="120" height="62" viewBox="0 0 120 62">
          <path
            d={`M 10 58 A ${R} ${R} 0 0 1 110 58`}
            fill="none"
            stroke="rgb(255 255 255 / 0.08)"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d={`M 10 58 A ${R} ${R} 0 0 1 110 58`}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={HALF}
            strokeDashoffset={HALF * (1 - progress)}
            style={{ filter: `drop-shadow(0 0 6px ${color})`, transition: 'stroke-dashoffset 1s ease' }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <span className="mono text-2xl font-light" style={{ color, textShadow: `0 0 12px ${color}` }}>
            {fng.value}
          </span>
        </div>
      </div>
      <span className="mono text-[9px] tracking-[0.3em]" style={{ color }}>
        {fng.label.toUpperCase()}
      </span>
      <span className="mono text-[8px] tracking-[0.25em] text-[var(--j-text-faint)]">CRYPTO FEAR & GREED</span>
    </div>
  )
}
