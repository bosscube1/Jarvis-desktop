import { useEffect, useState } from 'react'
import type { WidgetProps } from './types'

/** Battery level + charging state via the Chromium Battery Status API. */

interface BatteryManagerLike extends EventTarget {
  level: number
  charging: boolean
}

export default function BatteryWidget(_props: WidgetProps): React.JSX.Element {
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null)
  const [unsupported, setUnsupported] = useState(false)

  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> }
    if (!nav.getBattery) {
      setUnsupported(true)
      return
    }
    let manager: BatteryManagerLike | null = null
    const read = (): void => {
      if (manager) setBattery({ level: manager.level, charging: manager.charging })
    }
    void nav.getBattery().then((m) => {
      manager = m
      read()
      m.addEventListener('levelchange', read)
      m.addEventListener('chargingchange', read)
    })
    return () => {
      manager?.removeEventListener('levelchange', read)
      manager?.removeEventListener('chargingchange', read)
    }
  }, [])

  if (unsupported || !battery) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        {unsupported ? 'NO BATTERY' : 'READING…'}
      </div>
    )
  }

  const pct = Math.round(battery.level * 100)
  const color = battery.charging
    ? 'var(--j-good)'
    : pct <= 20
      ? 'var(--j-danger)'
      : pct <= 40
        ? 'var(--j-warn)'
        : 'var(--j-primary)'

  return (
    <div className="flex h-full items-center justify-between gap-4 px-5 pt-3">
      <div>
        <div className="mono text-3xl font-light" style={{ color, textShadow: `0 0 14px ${color}` }}>
          {pct}%
        </div>
        <div className="mono text-[9px] tracking-[0.3em] text-[var(--j-text-faint)]">
          {battery.charging ? '⚡ CHARGING' : 'ON BATTERY'}
        </div>
      </div>
      <div className="relative h-6 w-20 rounded-sm border" style={{ borderColor: 'var(--j-text-faint)' }}>
        <div
          className="absolute inset-0.5 rounded-[1px] transition-[width] duration-700"
          style={{ width: `calc(${pct}% - 4px)`, background: color, boxShadow: `0 0 8px ${color}` }}
        />
        <div
          className="absolute -right-1.5 top-1/2 h-2.5 w-1 -translate-y-1/2 rounded-r-sm"
          style={{ background: 'var(--j-text-faint)' }}
        />
      </div>
    </div>
  )
}
