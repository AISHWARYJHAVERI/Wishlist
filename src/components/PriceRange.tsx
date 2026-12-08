import { formatINRShort } from '../lib/format'

/**
 * The signature detail: market low to high as a bar, with a violet tick for the user's price.
 * Green fill marks the stretch where the market is cheaper than what the user expected to pay.
 */
export function PriceRange({ low, high, mine, compact = false }: { low: number; high: number; mine: number | null; compact?: boolean }) {
  const min = Math.min(low, mine ?? low)
  const max = Math.max(high, mine ?? high)
  const span = Math.max(1, max - min)
  const pos = (v: number) => ((v - min) / span) * 100
  const left = pos(low)
  const right = pos(high)
  const minePos = mine === null ? null : pos(mine)

  return (
    <div className={compact ? '' : 'pt-1'}>
      <div className="relative h-1.5 rounded-full bg-raised" aria-hidden>
        <div className="absolute inset-y-0 rounded-full bg-forest/70 dark:bg-sand/50" style={{ left: `${left}%`, width: `${Math.max(2, right - left)}%` }} />
        <div className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-good" style={{ left: `${left}%` }} />
        {minePos !== null && (
          <div className="absolute top-1/2 h-3.5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet" style={{ left: `${minePos}%` }} />
        )}
      </div>
      {!compact && (
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-ink-3 num">
          <span>{formatINRShort(low)}</span>
          <span>{formatINRShort(high)}</span>
        </div>
      )}
      <span className="sr-only">
        Market from {formatINRShort(low)} to {formatINRShort(high)}
        {mine !== null ? `, your price ${formatINRShort(mine)}` : ''}
      </span>
    </div>
  )
}
