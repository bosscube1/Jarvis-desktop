import type { DeepPartial } from '@shared/merge'
import type { Settings } from '@shared/settings'
import { useSettings } from '@renderer/state/settings'
import { Row, TextInput } from '../controls'

const HINT = 'Electron accelerator, e.g. Control+Alt+J'

/**
 * Accelerator text inputs for the global hotkeys + voice activation hotkey.
 * Empty values are ignored (never sent through update()).
 */
export default function HotkeysSection(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { hotkeys, voice } = settings

  const commit = (patch: DeepPartial<Settings>, value: string): void => {
    if (!value.trim()) return
    void update(patch)
  }

  return (
    <div className="flex flex-col divide-y divide-[var(--j-glass-border)]">
      <Row label="Toggle palette" hint={HINT}>
        <TextInput
          value={hotkeys.togglePalette}
          onCommit={(v) => commit({ hotkeys: { togglePalette: v.trim() } }, v)}
        />
      </Row>

      <Row label="Toggle overlay" hint={HINT}>
        <TextInput
          value={hotkeys.toggleOverlay}
          onCommit={(v) => commit({ hotkeys: { toggleOverlay: v.trim() } }, v)}
        />
      </Row>

      <Row label="Toggle interactive" hint={HINT}>
        <TextInput
          value={hotkeys.toggleInteractive}
          onCommit={(v) => commit({ hotkeys: { toggleInteractive: v.trim() } }, v)}
        />
      </Row>

      <Row label="Toggle chat" hint={HINT}>
        <TextInput value={hotkeys.toggleChat} onCommit={(v) => commit({ hotkeys: { toggleChat: v.trim() } }, v)} />
      </Row>

      <Row label="Voice hotkey" hint={HINT}>
        <TextInput value={voice.hotkey} onCommit={(v) => commit({ voice: { hotkey: v.trim() } }, v)} />
      </Row>
    </div>
  )
}
