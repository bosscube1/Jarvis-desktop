import { useEffect, useRef, useState } from 'react'
import type { MediaAction, MediaInfo } from '@shared/widgets'
import { jarvis } from '@renderer/lib/jarvis'
import type { WidgetProps } from './types'

/**
 * Now-playing widget over the bridge's GSMTC feed: artwork, title/artist,
 * live progress (interpolated between sparse timeline events) and transport
 * controls. Covers Spotify desktop, browsers, and anything else publishing
 * system media sessions.
 */

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function MediaWidget({ interactive }: WidgetProps): React.JSX.Element {
  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [offline, setOffline] = useState(false)
  const snapshotAt = useRef(0)
  const [, tick] = useState(0)

  useEffect(() => {
    let mounted = true
    jarvis
      .invoke('media:get')
      .then((m) => {
        if (mounted) {
          setInfo(m)
          snapshotAt.current = Date.now()
        }
      })
      .catch(() => setOffline(true))
    const unsubscribe = jarvis.on('media:changed', (m) => {
      setInfo(m)
      setOffline(false)
      snapshotAt.current = Date.now()
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  // interpolate the progress bar while playing
  useEffect(() => {
    if (info?.status !== 'playing') return
    const interval = setInterval(() => tick((t) => t + 1), 1000)
    return () => clearInterval(interval)
  }, [info?.status])

  const control = (action: MediaAction): void => {
    if (!interactive) return
    void jarvis.invoke('media:control', action).catch(() => {})
  }

  if (offline) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        BRIDGE OFFLINE
      </div>
    )
  }
  if (!info || (!info.title && !info.artist)) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        NOTHING PLAYING
      </div>
    )
  }

  const playing = info.status === 'playing'
  const elapsed = playing ? Date.now() - snapshotAt.current : 0
  const position = Math.min(info.durationMs, info.positionMs + elapsed)
  const progress = info.durationMs > 0 ? position / info.durationMs : 0

  return (
    <div className="flex h-full items-center gap-3 p-3 pt-5">
      {info.thumbnailBase64 ? (
        <img
          src={`data:image/png;base64,${info.thumbnailBase64}`}
          alt=""
          className="h-14 w-14 shrink-0 rounded-md object-cover"
          style={{ border: '1px solid var(--j-glass-border)' }}
        />
      ) : (
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md text-lg text-[var(--j-primary-dim)]"
          style={{ border: '1px solid var(--j-glass-border)' }}
        >
          ♪
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="truncate text-[13px] font-medium text-[var(--j-text)]">{info.title}</div>
        <div className="mono truncate text-[10px] tracking-[0.12em] text-[var(--j-text-dim)]">
          {info.artist.toUpperCase()}
        </div>

        {info.durationMs > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="mono text-[8px] text-[var(--j-text-faint)]">{formatMs(position)}</span>
            <div className="h-0.5 flex-1 overflow-hidden rounded-full" style={{ background: 'rgb(255 255 255 / 0.1)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${progress * 100}%`,
                  background: 'var(--j-primary)',
                  boxShadow: '0 0 4px var(--j-glow)'
                }}
              />
            </div>
            <span className="mono text-[8px] text-[var(--j-text-faint)]">{formatMs(info.durationMs)}</span>
          </div>
        )}

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => control('previous')}
            className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-[var(--j-text-dim)] hover:text-[var(--j-primary)]"
          >
            ⏮
          </button>
          <button
            type="button"
            onClick={() => control('toggle')}
            className="cursor-pointer border-0 bg-transparent p-0 text-[15px] text-[var(--j-primary)]"
            style={{ textShadow: '0 0 8px var(--j-glow)' }}
          >
            {playing ? '❚❚' : '▶'}
          </button>
          <button
            type="button"
            onClick={() => control('next')}
            className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-[var(--j-text-dim)] hover:text-[var(--j-primary)]"
          >
            ⏭
          </button>
        </div>
      </div>
    </div>
  )
}
