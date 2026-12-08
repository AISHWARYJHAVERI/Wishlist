import type { PricePoint } from '../types'
import { formatINRShort } from '../lib/format'

/** Small line of the lowest market price over time, with the user's price as a dashed reference. */
export function PriceHistory({ points, mine }: { points: PricePoint[]; mine: number | null }) {
  const data = points.filter((p) => p.low !== null) as (PricePoint & { low: number })[]
  if (data.length < 2) {
    return <p className="text-[13px] text-ink-3">The trend appears after the second price check</p>
  }
  const W = 360
  const H = 96
  const pad = 4
  const values = data.map((d) => d.low).concat(mine !== null ? [mine] : [])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(1, max - min)
  const x = (i: number) => pad + (i / (data.length - 1)) * (W - pad * 2)
  const y = (v: number) => pad + (1 - (v - min) / span) * (H - pad * 2)

  // Smooth the line with a simple cardinal curve.
  const pts = data.map((d, i) => [x(i), y(d.low)] as const)
  let path = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[Math.max(0, i - 1)]
    const [x1, y1] = pts[i]
    const [x2, y2] = pts[i + 1]
    const [x3, y3] = pts[Math.min(pts.length - 1, i + 2)]
    path += ` C${x1 + (x2 - x0) / 6},${y1 + (y2 - y0) / 6} ${x2 - (x3 - x1) / 6},${y2 - (y3 - y1) / 6} ${x2},${y2}`
  }
  const first = data[0].low
  const last = data[data.length - 1].low
  const change = last - first

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="font-mono text-[12px] text-ink-3 num">{data.length} checks</span>
        <span className={`font-mono text-[12px] num ${change < 0 ? 'text-good' : change > 0 ? 'text-bad' : 'text-ink-3'}`}>
          {change === 0 ? 'no change' : `${change < 0 ? '−' : '+'}${formatINRShort(Math.abs(change))} since first check`}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full overflow-visible" role="img" aria-label="Lowest price over time">
        {[0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1={0} x2={W} y1={H * t} y2={H * t} stroke="currentColor" className="text-ink/[0.06]" />
        ))}
        {mine !== null && <line x1={0} x2={W} y1={y(mine)} y2={y(mine)} stroke="#8b5cf6" strokeDasharray="3 4" strokeWidth={1.25} />}
        <path d={path} fill="none" stroke="currentColor" strokeWidth={1.75} className="text-forest dark:text-sand" strokeLinecap="round" />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={3.5} className="fill-forest dark:fill-sand" />
      </svg>
    </div>
  )
}
