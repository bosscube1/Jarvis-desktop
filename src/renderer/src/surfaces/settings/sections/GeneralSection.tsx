import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/ipc'
import { jarvis } from '@renderer/lib/jarvis'
import { useSettings } from '@renderer/state/settings'
import { Row, Toggle } from '../controls'

/**
 * Launch-at-login, debug mode, and a read-only app info block.
 */
export default function GeneralSection(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { general } = settings
  const [info, setInfo] = useState<AppInfo | null>(null)

  useEffect(() => {
    void jarvis.invoke('app:info').then(setInfo)
  }, [])

  return (
    <div className="flex flex-col divide-y divide-[var(--j-glass-border)]">
      <Row label="Launch at login" hint="Applied on next start.">
        <Toggle
          checked={general.launchAtLogin}
          onChange={(v) => void update({ general: { launchAtLogin: v } })}
        />
      </Row>

      <Row label="Debug mode" hint="Verbose logging and diagnostic overlays.">
        <Toggle checked={general.debugMode} onChange={(v) => void update({ general: { debugMode: v } })} />
      </Row>

      <div className="py-3">
        <span className="mono mb-2 block text-[11px] tracking-[0.15em] text-[var(--j-text-dim)]">
          ABOUT
        </span>
        <div className="mono flex flex-col gap-1 text-[10px] tracking-[0.05em] text-[var(--j-text-faint)]">
          <span>VERSION {info ? info.version : '…'}</span>
          <span>ELECTRON {info ? info.electron : '…'}</span>
          <span>CHROME {info ? info.chrome : '…'}</span>
        </div>
      </div>
    </div>
  )
}
