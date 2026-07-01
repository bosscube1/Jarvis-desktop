import { useEffect, useState } from 'react'
import type { WidgetProps } from './types'

/**
 * Pomodoro timer. Running state is stored as an absolute end timestamp in
 * config, so the timer survives overlay hides, app restarts and window
 * reloads. Focus 25m / break 5m, tweakable via config.
 */

interface PomodoroConfig {
  phase: 'focus' | 'break'
  /** epoch ms when the current phase ends; null = not running */
  endsAt: number | null
  /** ms remaining while paused */
  remainingMs: number
  focusMin: number
  breakMin: number
}

function getConfig(config: Record<string, unknown>): PomodoroConfig {
  const c = config as Partial<PomodoroConfig>
  const focusMin = typeof c.focusMin === 'number' ? c.focusMin : 25
  const breakMin = typeof c.breakMin === 'number' ? c.breakMin : 5
  const phase = c.phase === 'break' ? 'break' : 'focus'
  return {
    phase,
    endsAt: typeof c.endsAt === 'number' ? c.endsAt : null,
    remainingMs:
      typeof c.remainingMs === 'number'
        ? c.remainingMs
        : (phase === 'focus' ? focusMin : breakMin) * 60_000,
    focusMin,
    breakMin
  }
}

export default function PomodoroWidget({ instance, interactive, updateConfig }: WidgetProps): React.JSX.Element {
  const cfg = getConfig(instance.config)
  const running = cfg.endsAt !== null
  const [, forceTick] = useState(0)

  // tick for display while running; phase rollover handled here
  useEffect(() => {
    if (!running) return
    const interval = setInterval(() => {
      forceTick((t) => t + 1)
      if (cfg.endsAt !== null && Date.now() >= cfg.endsAt) {
        const nextPhase = cfg.phase === 'focus' ? 'break' : 'focus'
        const nextDuration = (nextPhase === 'focus' ? cfg.focusMin : cfg.breakMin) * 60_000
        updateConfig({
          phase: nextPhase,
          endsAt: null,
          remainingMs: nextDuration
        } satisfies Partial<PomodoroConfig>)
      }
    }, 500)
    return () => clearInterval(interval)
  }, [running, cfg.endsAt, cfg.phase, cfg.focusMin, cfg.breakMin, updateConfig])

  const totalMs = (cfg.phase === 'focus' ? cfg.focusMin : cfg.breakMin) * 60_000
  const remaining = running ? Math.max(0, cfg.endsAt! - Date.now()) : cfg.remainingMs
  const progress = 1 - remaining / totalMs
  const minutes = Math.floor(remaining / 60_000)
  const seconds = Math.floor((remaining % 60_000) / 1000)

  const phaseColor = cfg.phase === 'focus' ? 'var(--j-primary)' : 'var(--j-good)'
  const R = 44
  const CIRC = 2 * Math.PI * R

  const toggle = (): void => {
    if (!interactive) return
    if (running) {
      updateConfig({ endsAt: null, remainingMs: remaining } satisfies Partial<PomodoroConfig>)
    } else {
      updateConfig({ endsAt: Date.now() + remaining } satisfies Partial<PomodoroConfig>)
    }
  }

  const reset = (): void => {
    if (!interactive) return
    updateConfig({
      phase: 'focus',
      endsAt: null,
      remainingMs: cfg.focusMin * 60_000
    } satisfies Partial<PomodoroConfig>)
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 p-3 pt-5">
      <div className="relative">
        <svg width="110" height="110" viewBox="0 0 110 110">
          <circle cx="55" cy="55" r={R} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="4" />
          <circle
            cx="55"
            cy="55"
            r={R}
            fill="none"
            stroke={phaseColor}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - progress)}
            transform="rotate(-90 55 55)"
            style={{ filter: `drop-shadow(0 0 6px ${phaseColor})`, transition: 'stroke-dashoffset 0.5s linear' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="mono text-xl text-[var(--j-text)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
          </span>
          <span className="mono text-[8px] tracking-[0.35em]" style={{ color: phaseColor }}>
            {cfg.phase.toUpperCase()}
          </span>
        </div>
      </div>

      <div className="mono flex gap-3 text-[10px] tracking-[0.2em]">
        <button
          type="button"
          onClick={toggle}
          className="cursor-pointer border-0 bg-transparent p-0 text-[var(--j-primary)] hover:opacity-80"
        >
          {running ? '❚❚ PAUSE' : '▶ START'}
        </button>
        <button
          type="button"
          onClick={reset}
          className="cursor-pointer border-0 bg-transparent p-0 text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
        >
          ↺ RESET
        </button>
      </div>
    </div>
  )
}
