import { BUILT_IN_THEMES } from '@shared/themes'
import { useSettings } from '@renderer/state/settings'
import { Row, Toggle, Slider } from '../controls'

/**
 * Theme picker (6 built-in swatches) + glass/animation/motion tuning.
 */
export default function AppearanceSection(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { appearance } = settings

  return (
    <div className="flex flex-col divide-y divide-[var(--j-glass-border)]">
      <div className="py-2.5">
        <span className="mono mb-2 block text-[11px] tracking-[0.15em] text-[var(--j-text-dim)]">
          THEME
        </span>
        <div className="grid grid-cols-3 gap-2">
          {BUILT_IN_THEMES.map((t) => {
            const isActive = t.id === appearance.themeId
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void update({ appearance: { themeId: t.id } })}
                className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5"
                style={{
                  borderColor: isActive ? 'var(--j-primary)' : 'var(--j-glass-border)',
                  background: isActive ? 'rgb(255 255 255 / 0.05)' : 'transparent'
                }}
              >
                <span
                  className="block h-4 w-4 rounded-full"
                  style={{
                    background: t.colors.primary,
                    boxShadow: isActive ? `0 0 8px ${t.colors.glow}` : 'none'
                  }}
                />
                <span
                  className="mono text-[9px] tracking-[0.1em]"
                  style={{ color: isActive ? 'var(--j-primary)' : 'var(--j-text-faint)' }}
                >
                  {t.name.toUpperCase()}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <Row label="Glass opacity" hint="Opacity of glass surfaces, 40%–100%.">
        <Slider
          value={appearance.glassOpacity}
          min={0.4}
          max={1}
          step={0.02}
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => void update({ appearance: { glassOpacity: v } })}
        />
      </Row>

      <Row label="Blur" hint="Backdrop blur behind glass panels.">
        <Toggle checked={appearance.blur} onChange={(v) => void update({ appearance: { blur: v } })} />
      </Row>

      <Row label="Animation speed" hint="Global animation speed multiplier, 0.25x–2x.">
        <Slider
          value={appearance.animationSpeed}
          min={0.25}
          max={2}
          step={0.25}
          formatValue={(v) => `${v}x`}
          onChange={(v) => void update({ appearance: { animationSpeed: v } })}
        />
      </Row>

      <Row label="Reduced motion" hint="Minimize transitions and animation throughout the app.">
        <Toggle
          checked={appearance.reducedMotion}
          onChange={(v) => void update({ appearance: { reducedMotion: v } })}
        />
      </Row>
    </div>
  )
}
