import { useEffect, useState } from 'react'
import type { NewsItem } from '@shared/crypto'
import { jarvis, createUiLogger } from '@renderer/lib/jarvis'
import type { WidgetProps } from './types'

/** RSS headlines (crypto feeds by default); click opens the browser. */

const log = createUiLogger('news')

function age(publishedAt: number): string {
  const mins = Math.max(1, Math.round((Date.now() - publishedAt) / 60_000))
  if (mins < 60) return `${mins}M`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}H`
  return `${Math.round(hours / 24)}D`
}

export default function NewsWidget({ interactive }: WidgetProps): React.JSX.Element {
  const [items, setItems] = useState<NewsItem[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const load = (): void => {
      jarvis
        .invoke('news:get')
        .then((news) => {
          setItems(news)
          setFailed(false)
        })
        .catch((err) => {
          setFailed(true)
          log.warn(`news failed: ${String(err)}`)
        })
    }
    load()
    const interval = setInterval(load, 10 * 60_000)
    return () => clearInterval(interval)
  }, [])

  if (failed && !items) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-warn)]">
        FEEDS UNAVAILABLE
      </div>
    )
  }
  if (!items) {
    return (
      <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
        FETCHING FEEDS…
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col gap-0.5 overflow-y-auto p-3 pt-6">
      {items.map((item) => (
        <button
          key={item.link}
          type="button"
          disabled={!interactive}
          onClick={() => void jarvis.invoke('shell:open', item.link)}
          className="group cursor-pointer rounded border-0 bg-transparent px-1.5 py-1 text-left"
          title={interactive ? item.link : undefined}
        >
          <div className="line-clamp-2 text-[11.5px] leading-snug text-[var(--j-text-dim)] group-hover:text-[var(--j-text)]">
            {item.title}
          </div>
          <div className="mono mt-0.5 text-[8px] tracking-[0.2em] text-[var(--j-text-faint)]">
            {item.source.toUpperCase()} · {age(item.publishedAt)} AGO
          </div>
        </button>
      ))}
    </div>
  )
}
