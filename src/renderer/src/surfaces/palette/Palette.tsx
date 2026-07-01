import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { PaletteResult } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'
import CornerBrackets from '@renderer/components/CornerBrackets'

/**
 * Command palette surface — one glass panel filling its own window.
 * Debounced querying against the main process, full keyboard navigation,
 * match highlighting, sections by result kind.
 */

const KIND_GLYPH: Record<PaletteResult['kind'], string> = {
  command: '▸',
  app: '◆',
  theme: '◐'
}

const KIND_LABEL: Record<PaletteResult['kind'], string> = {
  command: 'COMMANDS',
  app: 'APPLICATIONS',
  theme: 'THEMES'
}

function Highlighted({ result }: { result: PaletteResult }): React.JSX.Element {
  const { title, ranges } = result
  if (ranges.length === 0) return <>{title}</>
  const parts: React.ReactNode[] = []
  let cursor = 0
  ranges.forEach(([start, end], i) => {
    if (start > cursor) parts.push(<span key={`p${i}`}>{title.slice(cursor, start)}</span>)
    parts.push(
      <span key={`m${i}`} className="text-[var(--j-primary)]">
        {title.slice(start, end)}
      </span>
    )
    cursor = end
  })
  if (cursor < title.length) parts.push(<span key="tail">{title.slice(cursor)}</span>)
  return <>{parts}</>
}

export default function Palette(): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PaletteResult[]>([])
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const queryRef = useRef('')

  const runQuery = useCallback((text: string) => {
    queryRef.current = text
    void jarvis.invoke('palette:query', text).then((r) => {
      // ignore stale responses
      if (queryRef.current === text) {
        setResults(r)
        setSelected(0)
      }
    })
  }, [])

  // reset + focus every time the window is shown
  useEffect(() => {
    const unsubscribe = jarvis.on('palette:opened', () => {
      setQuery('')
      runQuery('')
      inputRef.current?.focus()
    })
    runQuery('')
    inputRef.current?.focus()
    return unsubscribe
  }, [runQuery])

  // debounced query
  useEffect(() => {
    const timer = setTimeout(() => runQuery(query), 50)
    return () => clearTimeout(timer)
  }, [query, runQuery])

  const execute = useCallback((result: PaletteResult | undefined) => {
    if (result) void jarvis.invoke('palette:execute', result.id)
  }, [])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setSelected((s) => Math.min(s + 1, results.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelected((s) => Math.max(s - 1, 0))
        break
      case 'Enter':
        e.preventDefault()
        execute(results[selected])
        break
      case 'Escape':
        e.preventDefault()
        void jarvis.invoke('palette:hide')
        break
    }
  }

  // keep selection in view
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${selected}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  // group results into sections while preserving rank order inside each kind
  const sections: Array<{ kind: PaletteResult['kind']; items: Array<{ r: PaletteResult; index: number }> }> = []
  results.forEach((r, index) => {
    const last = sections[sections.length - 1]
    if (last && last.kind === r.kind) {
      last.items.push({ r, index })
    } else {
      sections.push({ kind: r.kind, items: [{ r, index }] })
    }
  })

  return (
    <motion.div
      className="glass glass-glow scanlines relative flex h-full flex-col overflow-hidden"
      initial={{ opacity: 0, scale: 0.97, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      <CornerBrackets size={16} thickness={2} inset={4} />

      <div className="flex items-center gap-3 border-b border-[var(--j-glass-border)] px-5 py-4">
        <span className="text-lg text-[var(--j-primary)]" style={{ textShadow: '0 0 10px var(--j-glow)' }}>
          ⌕
        </span>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Type a command or application…"
          spellCheck={false}
          className="w-full border-0 bg-transparent text-[15px] text-[var(--j-text)] outline-none placeholder:text-[var(--j-text-faint)]"
        />
        <kbd className="mono rounded border border-[var(--j-glass-border)] px-1.5 py-0.5 text-[10px] text-[var(--j-text-faint)]">
          ESC
        </kbd>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-2 py-2">
        {results.length === 0 && (
          <div className="mono flex h-full items-center justify-center text-[11px] tracking-[0.25em] text-[var(--j-text-faint)]">
            NO MATCHES
          </div>
        )}
        {sections.map((section) => (
          <div key={`${section.kind}-${section.items[0]?.index}`}>
            <div className="mono px-3 pb-1 pt-2 text-[9px] tracking-[0.3em] text-[var(--j-text-faint)]">
              {KIND_LABEL[section.kind]}
            </div>
            {section.items.map(({ r, index }) => (
              <button
                key={r.id}
                type="button"
                data-index={index}
                onMouseMove={() => setSelected(index)}
                onClick={() => execute(r)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-lg border-0 bg-transparent px-3 py-2 text-left"
                style={
                  index === selected
                    ? {
                        background: 'rgb(255 255 255 / 0.06)',
                        boxShadow: 'inset 2px 0 0 var(--j-primary)'
                      }
                    : undefined
                }
              >
                <span
                  className="mono w-4 text-center text-[13px]"
                  style={{ color: index === selected ? 'var(--j-primary)' : 'var(--j-text-faint)' }}
                >
                  {KIND_GLYPH[r.kind]}
                </span>
                <span className="flex-1 truncate text-[14px] text-[var(--j-text)]">
                  <Highlighted result={r} />
                </span>
                {r.subtitle && (
                  <span className="mono truncate text-[10px] tracking-[0.12em] text-[var(--j-text-faint)]">
                    {r.subtitle.toUpperCase()}
                  </span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="mono flex items-center justify-center gap-4 border-t border-[var(--j-glass-border)] px-4 py-2 text-[9px] tracking-[0.2em] text-[var(--j-text-faint)]">
        <span>↑↓ NAVIGATE</span>
        <span>↵ RUN</span>
        <span>ESC CLOSE</span>
      </div>
    </motion.div>
  )
}
