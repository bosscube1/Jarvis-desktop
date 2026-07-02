import { useEffect, useState } from 'react'
import { jarvis } from '@renderer/lib/jarvis'
import CornerBrackets from '@renderer/components/CornerBrackets'
import AppearanceSection from './sections/AppearanceSection'
import OverlaySection from './sections/OverlaySection'
import HotkeysSection from './sections/HotkeysSection'
import VoiceSection from './sections/VoiceSection'
import NotificationsSection from './sections/NotificationsSection'
import GeneralSection from './sections/GeneralSection'

/**
 * Settings surface: fills its own frameless transparent window. Left rail of
 * section tabs, right pane renders the active section. All controls write
 * through useSettings().update() — updates broadcast live to every window.
 */

const SECTIONS = [
  { id: 'appearance', label: 'APPEARANCE', Component: AppearanceSection },
  { id: 'overlay', label: 'OVERLAY', Component: OverlaySection },
  { id: 'hotkeys', label: 'HOTKEYS', Component: HotkeysSection },
  { id: 'voice', label: 'VOICE', Component: VoiceSection },
  { id: 'notifications', label: 'NOTIFICATIONS', Component: NotificationsSection },
  { id: 'general', label: 'GENERAL', Component: GeneralSection }
] as const

type SectionId = (typeof SECTIONS)[number]['id']

function hideSettings(): void {
  void jarvis.invoke('settings:hide')
}

export default function Settings(): React.JSX.Element {
  const [active, setActive] = useState<SectionId>('appearance')

  // Esc hides the settings window
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') hideSettings()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const Active = SECTIONS.find((s) => s.id === active)?.Component ?? AppearanceSection

  return (
    <div className="glass glass-glow relative flex h-full flex-col overflow-hidden">
      <CornerBrackets size={16} thickness={2} inset={4} />

      {/* header */}
      <div className="flex items-center gap-2 border-b border-[var(--j-glass-border)] px-4 py-2.5">
        <span
          className="mono text-[11px] tracking-[0.3em] text-[var(--j-primary)]"
          style={{ textShadow: '0 0 10px var(--j-glow)' }}
        >
          SETTINGS
        </span>
        <div className="ml-auto flex items-center gap-3">
          <button
            type="button"
            onClick={hideSettings}
            title="Close (Esc)"
            className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
          >
            ✕
          </button>
        </div>
      </div>

      {/* body */}
      <div className="flex min-h-0 flex-1">
        {/* left rail */}
        <div className="flex w-36 shrink-0 flex-col gap-0.5 border-r border-[var(--j-glass-border)] px-2 py-3">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActive(s.id)}
              className="mono cursor-pointer rounded-md border-0 px-2.5 py-2 text-left text-[10px] tracking-[0.15em]"
              style={{
                color: s.id === active ? 'var(--j-primary)' : 'var(--j-text-faint)',
                background: s.id === active ? 'rgb(255 255 255 / 0.06)' : 'transparent'
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* right pane */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <Active />
        </div>
      </div>
    </div>
  )
}
