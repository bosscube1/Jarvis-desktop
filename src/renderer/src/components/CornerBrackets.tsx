/**
 * The signature corner-bracket motif. Wraps any absolutely-positioned area
 * with four L-shaped brackets in the primary color.
 */

interface CornerBracketsProps {
  /** bracket arm length in px */
  size?: number
  /** stroke thickness in px */
  thickness?: number
  /** inset from the parent's edges in px */
  inset?: number
  color?: string
  glow?: boolean
  className?: string
}

export default function CornerBrackets({
  size = 18,
  thickness = 2,
  inset = 0,
  color = 'var(--j-primary)',
  glow = false,
  className = ''
}: CornerBracketsProps): React.JSX.Element {
  const common: React.CSSProperties = {
    position: 'absolute',
    width: size,
    height: size,
    borderColor: color,
    borderStyle: 'solid',
    borderWidth: 0,
    filter: glow ? `drop-shadow(0 0 6px var(--j-glow))` : undefined,
    pointerEvents: 'none'
  }
  return (
    <div className={className} style={{ position: 'absolute', inset, pointerEvents: 'none' }}>
      <span style={{ ...common, top: 0, left: 0, borderTopWidth: thickness, borderLeftWidth: thickness }} />
      <span style={{ ...common, top: 0, right: 0, borderTopWidth: thickness, borderRightWidth: thickness }} />
      <span style={{ ...common, bottom: 0, left: 0, borderBottomWidth: thickness, borderLeftWidth: thickness }} />
      <span style={{ ...common, bottom: 0, right: 0, borderBottomWidth: thickness, borderRightWidth: thickness }} />
    </div>
  )
}
