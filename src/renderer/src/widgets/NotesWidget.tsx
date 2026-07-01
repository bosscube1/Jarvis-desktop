import { useEffect, useRef, useState } from 'react'
import type { WidgetProps } from './types'

/** Quick notes — a frameless textarea persisted (debounced) to widget config. */

export default function NotesWidget({ instance, interactive, updateConfig }: WidgetProps): React.JSX.Element {
  const stored = typeof instance.config.text === 'string' ? instance.config.text : ''
  const [text, setText] = useState(stored)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // adopt external changes (e.g. layout reloaded) only while not editing
  const editingRef = useRef(false)
  useEffect(() => {
    if (!editingRef.current) setText(stored)
  }, [stored])

  const onChange = (value: string): void => {
    setText(value)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => updateConfig({ text: value }), 600)
  }

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current)
  }, [])

  return (
    <textarea
      value={text}
      readOnly={!interactive}
      onFocus={() => (editingRef.current = true)}
      onBlur={() => {
        editingRef.current = false
        updateConfig({ text })
      }}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Quick notes…"
      spellCheck={false}
      className="h-full w-full resize-none border-0 bg-transparent p-3.5 pt-7 text-[13px] leading-relaxed text-[var(--j-text)] outline-none placeholder:text-[var(--j-text-faint)]"
    />
  )
}
