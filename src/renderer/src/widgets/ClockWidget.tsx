import { useEffect, useState } from 'react'
import type { WidgetProps } from './types'

/** Large clock with date; click (when interactive) toggles 12/24h. */

export default function ClockWidget({ instance, interactive, updateConfig }: WidgetProps): React.JSX.Element {
  const hour12 = instance.config.hour12 === true
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  const time = now.toLocaleTimeString(hour12 ? 'en-US' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12
  })
  const date = now
    .toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long' })
    .toUpperCase()

  return (
    <button
      type="button"
      onClick={() => interactive && updateConfig({ hour12: !hour12 })}
      className="flex h-full w-full cursor-default flex-col items-center justify-center gap-1 border-0 bg-transparent p-0"
      style={{ cursor: interactive ? 'pointer' : 'default' }}
      title={interactive ? 'Toggle 12/24-hour' : undefined}
    >
      <span
        className="mono text-[clamp(24px,22cqw,44px)] font-light leading-none text-[var(--j-primary)]"
        style={{ textShadow: '0 0 16px var(--j-glow)', fontVariantNumeric: 'tabular-nums' }}
      >
        {time}
      </span>
      <span className="mono text-[10px] tracking-[0.35em] text-[var(--j-text-dim)]">{date}</span>
    </button>
  )
}
