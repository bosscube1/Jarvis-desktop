import { useSettings } from '@renderer/state/settings'
import { Row, Toggle, Slider } from '../controls'

/**
 * Do Not Disturb, toast duration, and downloads watcher.
 */
export default function NotificationsSection(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { notifications } = settings

  return (
    <div className="flex flex-col divide-y divide-[var(--j-glass-border)]">
      <Row label="Do not disturb" hint="Notifications are stored but no toasts or sounds show.">
        <Toggle checked={notifications.dnd} onChange={(v) => void update({ notifications: { dnd: v } })} />
      </Row>

      <Row label="Toast duration" hint="How long toast notifications stay on screen, 2s–15s.">
        <Slider
          value={notifications.toastDurationMs}
          min={2000}
          max={15000}
          step={500}
          formatValue={(v) => `${(v / 1000).toFixed(1)}s`}
          onChange={(v) => void update({ notifications: { toastDurationMs: v } })}
        />
      </Row>

      <Row label="Downloads watcher" hint="Notify when files finish downloading.">
        <Toggle
          checked={notifications.downloadsWatcher}
          onChange={(v) => void update({ notifications: { downloadsWatcher: v } })}
        />
      </Row>
    </div>
  )
}
