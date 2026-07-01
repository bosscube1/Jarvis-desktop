/** Minimal SVG sparkline: polyline + faint area fill, scaled to its box. */

interface SparklineProps {
  values: number[]
  width: number
  height: number
  color?: string
  /** fixed value range; defaults to data min/max */
  min?: number
  max?: number
}

export default function Sparkline({
  values,
  width,
  height,
  color = 'var(--j-primary)',
  min,
  max
}: SparklineProps): React.JSX.Element | null {
  if (values.length < 2) return null
  const lo = min ?? Math.min(...values)
  const hi = max ?? Math.max(...values)
  const span = hi - lo || 1
  const pad = 2
  const stepX = (width - pad * 2) / (values.length - 1)
  const points = values.map((v, i) => {
    const x = pad + i * stepX
    const y = pad + (1 - (v - lo) / span) * (height - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const area = `${pad},${height} ${points.join(' ')} ${(pad + (values.length - 1) * stepX).toFixed(1)},${height}`

  return (
    <svg width={width} height={height} className="block">
      <polygon points={area} fill={color} opacity={0.08} />
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
