import { useEffect, useRef, useState } from 'react'
import type { SystemStats } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'
import Sparkline from '@renderer/components/Sparkline'
import type { WidgetProps } from './types'

/**
 * System monitor: CPU / RAM / GPU meter bars with a rolling CPU sparkline
 * (last two minutes of samples) and uptime.
 */

const HISTORY = 60

function Meter({ label, pct, detail }: { label: string; pct: number; detail?: string }): React.JSX.Element {
  const color = pct >= 85 ? 'var(--j-danger)' : pct >= 60 ? 'var(--j-warn)' : 'var(--j-primary)'
  return (
    <div className="mono flex items-center gap-2 text-[10px] tracking-[0.15em]">
      <span className="w-8 text-[var(--j-text-faint)]">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'rgb(255 255 255 / 0.07)' }}>
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${Math.min(100, pct)}%`, background: color, boxShadow: `0 0 6px ${color}` }}
        />
      </div>
      <span className="w-9 text-right text-[var(--j-text-dim)]">{pct.toFixed(0)}%</span>
      {detail && <span className="w-20 text-right text-[var(--j-text-faint)]">{detail}</span>}
    </div>
  )
}

function formatUptime(sec: number): string {
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return d > 0 ? `${d}D ${h}H ${m}M` : `${h}H ${m}M`
}

export default function SystemWidget({ instance }: WidgetProps): React.JSX.Element {
  const [stats, setStats] = useState<SystemStats | null>(null)
  const historyRef = useRef<number[]>([])
  const [history, setHistory] = useState<number[]>([])

  useEffect(
    () =>
      jarvis.on('system:stats', (s) => {
        setStats(s)
        historyRef.current = [...historyRef.current.slice(-(HISTORY - 1)), s.cpuPct]
        setHistory(historyRef.current)
      }),
    []
  )

  if (!stats) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        SAMPLING…
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col justify-between gap-1.5 p-3.5 pt-6">
      <div className="flex flex-col gap-1.5">
        <Meter label="CPU" pct={stats.cpuPct} />
        <Meter
          label="RAM"
          pct={stats.memUsedPct}
          detail={`${stats.memUsedGb.toFixed(1)}/${stats.memTotalGb.toFixed(0)} GB`}
        />
        {stats.gpuPct !== undefined && (
          <Meter
            label="GPU"
            pct={stats.gpuPct}
            detail={
              stats.gpuMemUsedMb !== undefined && stats.gpuMemTotalMb !== undefined
                ? `${(stats.gpuMemUsedMb / 1024).toFixed(1)}/${(stats.gpuMemTotalMb / 1024).toFixed(0)} GB`
                : undefined
            }
          />
        )}
      </div>

      <Sparkline values={history.length >= 2 ? history : [0, 0]} width={instance.w - 28} height={34} min={0} max={100} />

      <div className="mono flex justify-between text-[9px] tracking-[0.25em] text-[var(--j-text-faint)]">
        <span>CPU HISTORY 2M</span>
        <span>UP {formatUptime(stats.uptimeSec)}</span>
      </div>
    </div>
  )
}
