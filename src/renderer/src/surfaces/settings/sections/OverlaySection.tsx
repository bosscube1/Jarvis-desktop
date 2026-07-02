import { useSettings } from '@renderer/state/settings'
import { Row, Toggle, Select } from '../controls'

/**
 * Overlay window + status strip configuration. Also hosts general.bootAnimation
 * ("Boot animation") per the settings surface spec.
 */
export default function OverlaySection(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { overlay, general } = settings

  // display can be 'primary' | 'largest' | number; the select only offers the
  // two named options per the spec.
  const displayValue = overlay.display === 'largest' ? 'largest' : 'primary'

  return (
    <div className="flex flex-col divide-y divide-[var(--j-glass-border)]">
      <Row label="Overlay enabled" hint="Show the always-on-top HUD overlay.">
        <Toggle checked={overlay.enabled} onChange={(v) => void update({ overlay: { enabled: v } })} />
      </Row>

      <Row label="Display" hint="Which monitor hosts the overlay.">
        <Select
          value={displayValue}
          options={[
            { value: 'primary', label: 'PRIMARY' },
            { value: 'largest', label: 'LARGEST' }
          ]}
          onChange={(v) => void update({ overlay: { display: v } })}
        />
      </Row>

      <Row label="Status strip" hint="Show the top/bottom status strip on the overlay.">
        <Toggle
          checked={overlay.statusStrip.enabled}
          onChange={(v) => void update({ overlay: { statusStrip: { enabled: v } } })}
        />
      </Row>

      <Row label="Show seconds" hint="Include seconds in the status strip clock.">
        <Toggle
          checked={overlay.statusStrip.showSeconds}
          onChange={(v) => void update({ overlay: { statusStrip: { showSeconds: v } } })}
        />
      </Row>

      <Row label="Show system stats" hint="CPU / memory / GPU readouts in the status strip.">
        <Toggle
          checked={overlay.statusStrip.showSystemStats}
          onChange={(v) => void update({ overlay: { statusStrip: { showSystemStats: v } } })}
        />
      </Row>

      <Row label="Show battery" hint="Battery indicator in the status strip.">
        <Toggle
          checked={overlay.statusStrip.showBattery}
          onChange={(v) => void update({ overlay: { statusStrip: { showBattery: v } } })}
        />
      </Row>

      <Row label="Position" hint="Status strip screen edge.">
        <Select
          value={overlay.statusStrip.position}
          options={[
            { value: 'top', label: 'TOP' },
            { value: 'bottom', label: 'BOTTOM' }
          ]}
          onChange={(v) => void update({ overlay: { statusStrip: { position: v } } })}
        />
      </Row>

      <Row label="Boot animation" hint="Play the startup animation when JARVIS launches.">
        <Toggle checked={general.bootAnimation} onChange={(v) => void update({ general: { bootAnimation: v } })} />
      </Row>
    </div>
  )
}
