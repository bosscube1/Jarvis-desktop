import { useEffect, useState } from 'react'
import type { OverlayState, SystemStats, VoiceState } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'
import { useSettings } from '@renderer/state/settings'

/**
 * Status strip — slim glass pill with live readouts: clock, date, CPU, RAM,
 * battery and the overlay mode indicator. Marked data-interactive so it can
 * be hovered/clicked even while the rest of the overlay is click-through.
 */

interface BatteryReading {
  level: number
  charging: boolean
}

// The Battery Status API exists in Chromium but has no lib.dom types.
interface BatteryManagerLike extends EventTarget {
  level: number
  charging: boolean
}

function useClock(showSeconds: boolean): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = (): void => setNow(new Date())
    const interval = setInterval(tick, showSeconds ? 1000 : 10_000)
    return () => clearInterval(interval)
  }, [showSeconds])
  return now
}

function useSystemStats(): SystemStats | null {
  const [stats, setStats] = useState<SystemStats | null>(null)
  useEffect(() => jarvis.on('system:stats', setStats), [])
  return stats
}

function useVoiceState(): VoiceState {
  const [voiceState, setVoiceState] = useState<VoiceState>({ state: 'idle' })
  useEffect(() => jarvis.on('voice:state', setVoiceState), [])
  return voiceState
}

const VOICE_COLOR: Record<VoiceState['state'], string> = {
  idle: 'var(--j-text-faint)',
  listening: 'var(--j-primary)',
  processing: 'var(--j-warn)',
  speaking: 'var(--j-good)'
}

const VOICE_LABEL: Record<VoiceState['state'], string> = {
  idle: 'MIC',
  listening: 'LISTENING',
  processing: 'THINKING',
  speaking: 'SPEAKING'
}

function useUnreadCount(): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    void jarvis.invoke('notify:unreadCount').then(setCount)
    return jarvis.on('notify:changed', setCount)
  }, [])
  return count
}

function useBattery(): BatteryReading | null {
  const [battery, setBattery] = useState<BatteryReading | null>(null)
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>
    }
    if (!nav.getBattery) return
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
  return battery
}

function statColor(pct: number): string {
  if (pct >= 85) return 'var(--j-danger)'
  if (pct >= 60) return 'var(--j-warn)'
  return 'var(--j-text-dim)'
}

function Divider(): React.JSX.Element {
  return <span className="mx-3 h-3.5 w-px bg-[var(--j-glass-border)]" />
}

interface StatusStripProps {
  overlayState: OverlayState
  onToggleNotifications: () => void
}

export default function StatusStrip({
  overlayState,
  onToggleNotifications
}: StatusStripProps): React.JSX.Element {
  const strip = useSettings((s) => s.settings.overlay.statusStrip)
  const now = useClock(strip.showSeconds)
  const stats = useSystemStats()
  const battery = useBattery()
  const voice = useVoiceState()
  const unread = useUnreadCount()

  const time = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    ...(strip.showSeconds ? { second: '2-digit' } : {})
  })
  const date = now
    .toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })
    .toUpperCase()

  const mode = overlayState.pinned ? 'PINNED' : overlayState.interactive ? 'ACTIVE' : 'AMBIENT'
  const modeColor = overlayState.pinned
    ? 'var(--j-warn)'
    : overlayState.interactive
      ? 'var(--j-primary)'
      : 'var(--j-text-faint)'

  return (
    <div
      data-interactive
      className={`glass mono absolute left-1/2 flex -translate-x-1/2 items-center px-4 py-1.5 text-[11px] tracking-[0.14em] ${
        strip.position === 'top' ? 'top-3' : 'bottom-3'
      }`}
    >
      <span className="text-[var(--j-primary)]" style={{ textShadow: '0 0 10px var(--j-glow)' }}>
        {time}
      </span>
      <Divider />
      <span className="text-[var(--j-text-dim)]">{date}</span>

      {strip.showSystemStats && stats && (
        <>
          <Divider />
          <span style={{ color: statColor(stats.cpuPct) }}>CPU {stats.cpuPct.toFixed(0).padStart(2, '0')}%</span>
          <Divider />
          <span style={{ color: statColor(stats.memUsedPct) }}>
            RAM {stats.memUsedPct.toFixed(0)}%
          </span>
        </>
      )}

      {strip.showBattery && battery && (
        <>
          <Divider />
          <span
            style={{
              color: battery.charging
                ? 'var(--j-good)'
                : battery.level <= 0.2
                  ? 'var(--j-danger)'
                  : 'var(--j-text-dim)'
            }}
          >
            {battery.charging ? '⚡' : ''}
            {Math.round(battery.level * 100)}%
          </span>
        </>
      )}

      <Divider />
      <button
        type="button"
        onClick={onToggleNotifications}
        title="Notifications"
        className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-[inherit] text-[11px] tracking-[0.14em]"
        style={{ color: unread > 0 ? 'var(--j-primary)' : 'var(--j-text-faint)' }}
      >
        ◔
        {unread > 0 && <span>{unread}</span>}
      </button>
      <Divider />
      <button
        type="button"
        onClick={() =>
          void jarvis.invoke(voice.state === 'speaking' ? 'voice:stopSpeaking' : 'voice:trigger')
        }
        className="flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 font-[inherit] text-[11px] tracking-[0.14em]"
        style={{ color: VOICE_COLOR[voice.state] }}
        title={
          voice.state === 'speaking'
            ? 'Click to stop speaking'
            : voice.state === 'idle'
              ? 'Voice command (Ctrl+Alt+V)'
              : voice.detail ?? VOICE_LABEL[voice.state]
        }
      >
        <span
          className={`inline-block h-1.5 w-1.5 rounded-full ${voice.state === 'listening' ? 'animate-pulse' : ''}`}
          style={{
            background: VOICE_COLOR[voice.state],
            boxShadow: voice.state !== 'idle' ? `0 0 8px ${VOICE_COLOR[voice.state]}` : 'none'
          }}
        />
        {VOICE_LABEL[voice.state]}
      </button>
      <Divider />
      <button
        type="button"
        onClick={() => void jarvis.invoke('overlay:togglePinned')}
        className="flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 font-[inherit] text-[11px] tracking-[0.14em]"
        style={{ color: modeColor }}
        title={
          overlayState.pinned
            ? 'Interactive mode pinned — click or press Esc to release'
            : 'Click to pin interactive mode'
        }
      >
        <span
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{
            background: modeColor,
            boxShadow: overlayState.interactive ? `0 0 8px ${modeColor}` : 'none'
          }}
        />
        {mode}
      </button>
    </div>
  )
}
