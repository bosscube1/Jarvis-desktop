import { useState } from 'react'
import type { WidgetProps } from './types'

/** To-do checklist persisted in widget config. */

interface TodoItem {
  id: string
  text: string
  done: boolean
}

function getItems(config: Record<string, unknown>): TodoItem[] {
  const raw = config.items
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (i): i is TodoItem =>
      typeof i === 'object' &&
      i !== null &&
      typeof (i as TodoItem).id === 'string' &&
      typeof (i as TodoItem).text === 'string' &&
      typeof (i as TodoItem).done === 'boolean'
  )
}

export default function TodoWidget({ instance, interactive, updateConfig }: WidgetProps): React.JSX.Element {
  const items = getItems(instance.config)
  const [draft, setDraft] = useState('')

  const save = (next: TodoItem[]): void => updateConfig({ items: next })

  const add = (): void => {
    const text = draft.trim()
    if (!text) return
    save([...items, { id: crypto.randomUUID(), text, done: false }])
    setDraft('')
  }

  const remaining = items.filter((i) => !i.done).length

  return (
    <div className="flex h-full flex-col p-3 pt-6">
      <div className="flex-1 overflow-y-auto">
        {items.length === 0 && (
          <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
            ALL CLEAR
          </div>
        )}
        {items.map((item) => (
          <div key={item.id} className="group flex items-center gap-2 rounded px-1.5 py-1">
            <button
              type="button"
              disabled={!interactive}
              onClick={() => save(items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))}
              className="flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-sm border bg-transparent p-0"
              style={{
                borderColor: item.done ? 'var(--j-good)' : 'var(--j-text-faint)',
                color: 'var(--j-good)'
              }}
            >
              {item.done && <span className="text-[9px] leading-none">✓</span>}
            </button>
            <span
              className="flex-1 truncate text-[12.5px]"
              style={{
                color: item.done ? 'var(--j-text-faint)' : 'var(--j-text)',
                textDecoration: item.done ? 'line-through' : 'none'
              }}
            >
              {item.text}
            </span>
            {interactive && (
              <button
                type="button"
                onClick={() => save(items.filter((i) => i.id !== item.id))}
                className="cursor-pointer border-0 bg-transparent p-0 text-[10px] text-transparent group-hover:text-[var(--j-text-faint)] hover:!text-[var(--j-danger)]"
                title="Delete"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="mt-1 flex items-center gap-2 border-t border-[var(--j-glass-border)] pt-2">
        <input
          value={draft}
          readOnly={!interactive}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Add task…"
          spellCheck={false}
          className="w-full border-0 bg-transparent text-[12px] text-[var(--j-text)] outline-none placeholder:text-[var(--j-text-faint)]"
        />
        <span className="mono shrink-0 text-[9px] tracking-[0.2em] text-[var(--j-text-faint)]">
          {remaining} OPEN
        </span>
      </div>
    </div>
  )
}
