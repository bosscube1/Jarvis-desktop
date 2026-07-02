import { useSettings } from '@renderer/state/settings'
import { Row, TextInput, Toggle, Slider } from '../controls'

/**
 * TTS voice id, speak-replies toggle, and SAPI fallback rate.
 */
export default function VoiceSection(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { voice } = settings

  return (
    <div className="flex flex-col divide-y divide-[var(--j-glass-border)]">
      <Row label="TTS voice" hint="Edge voice id, e.g. en-GB-RyanNeural / en-US-GuyNeural">
        <TextInput
          value={voice.ttsVoice}
          onCommit={(v) => {
            const trimmed = v.trim()
            if (trimmed) void update({ voice: { ttsVoice: trimmed } })
          }}
        />
      </Row>

      <Row label="Speak replies" hint="Speak AI replies out loud after voice queries.">
        <Toggle checked={voice.speakReplies} onChange={(v) => void update({ voice: { speakReplies: v } })} />
      </Row>

      <Row label="SAPI rate" hint="Fallback speech rate when Edge TTS is unavailable, -10..10.">
        <Slider
          value={voice.sapiRate}
          min={-10}
          max={10}
          step={1}
          formatValue={(v) => `${v > 0 ? '+' : ''}${v}`}
          onChange={(v) => void update({ voice: { sapiRate: v } })}
        />
      </Row>
    </div>
  )
}
