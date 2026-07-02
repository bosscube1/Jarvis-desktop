/**
 * Small reusable styled controls for the settings surface. Kept compact and
 * consistent with the house style used across ProviderPanel/Chat: mono
 * tracked-out labels, glass-border inputs, --j-primary accents.
 */

interface RowProps {
  label: string
  hint?: string
  children: React.ReactNode
}

export function Row({ label, hint, children }: RowProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5 py-2.5">
      <div className="flex items-center justify-between gap-4">
        <span className="mono text-[11px] tracking-[0.15em] text-[var(--j-text-dim)]">
          {label.toUpperCase()}
        </span>
        <div className="flex items-center gap-2">{children}</div>
      </div>
      {hint && (
        <span className="mono text-[10px] leading-relaxed tracking-[0.02em] text-[var(--j-text-faint)]">
          {hint}
        </span>
      )}
    </div>
  )
}

interface ToggleProps {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}

export function Toggle({ checked, onChange, disabled }: ToggleProps): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-[18px] w-[34px] cursor-pointer rounded-full border-0 p-0 outline-none disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        background: checked ? 'var(--j-primary-dim)' : 'rgb(255 255 255 / 0.08)',
        border: `1px solid ${checked ? 'var(--j-primary)' : 'var(--j-glass-border)'}`,
        transition: 'background var(--j-dur-fast) ease, border-color var(--j-dur-fast) ease'
      }}
    >
      <span
        className="absolute top-1/2 block h-[12px] w-[12px] rounded-full"
        style={{
          left: checked ? 18 : 2,
          transform: 'translateY(-50%)',
          background: checked ? 'var(--j-primary)' : 'var(--j-text-faint)',
          boxShadow: checked ? '0 0 6px var(--j-glow)' : 'none',
          transition: 'left var(--j-dur-fast) ease, background var(--j-dur-fast) ease'
        }}
      />
    </button>
  )
}

interface SliderProps {
  value: number
  min: number
  max: number
  step: number
  onChange: (next: number) => void
  /** formatted value shown to the right of the track, e.g. "82%" or "6.0s" */
  formatValue?: (v: number) => string
  disabled?: boolean
}

export function Slider({ value, min, max, step, onChange, formatValue, disabled }: SliderProps): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="j-slider h-[3px] w-28 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed disabled:opacity-40"
        style={{
          background: `linear-gradient(to right, var(--j-primary) ${((value - min) / (max - min)) * 100}%, rgb(255 255 255 / 0.1) ${((value - min) / (max - min)) * 100}%)`
        }}
      />
      <span className="mono w-10 text-right text-[10px] tracking-[0.05em] text-[var(--j-text-dim)]">
        {formatValue ? formatValue(value) : value}
      </span>
    </div>
  )
}

interface TextInputProps {
  value: string
  onCommit: (next: string) => void
  placeholder?: string
  monospace?: boolean
  width?: number
}

export function TextInput({ value, onCommit, placeholder, monospace = true, width = 200 }: TextInputProps): React.JSX.Element {
  return (
    <input
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      spellCheck={false}
      onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onCommit((e.target as HTMLInputElement).value)
      }}
      style={{ width }}
      className={`${monospace ? 'mono' : ''} rounded-md border border-[var(--j-glass-border)] bg-transparent px-2 py-1 text-[11px] text-[var(--j-text)] outline-none focus:border-[var(--j-primary-dim)]`}
    />
  )
}

interface SelectOption<T extends string> {
  value: T
  label: string
}

interface SelectProps<T extends string> {
  value: T
  options: SelectOption<T>[]
  onChange: (next: T) => void
}

export function Select<T extends string>({ value, options, onChange }: SelectProps<T>): React.JSX.Element {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="mono cursor-pointer rounded-md border border-[var(--j-glass-border)] bg-[var(--j-bg1)] px-2 py-1 text-[11px] text-[var(--j-text)] outline-none focus:border-[var(--j-primary-dim)]"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
