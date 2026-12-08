const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  return inr.format(Math.round(value))
}

/** Compact form for tight places: ₹1.2L, ₹24K. */
export function formatINRShort(value: number | null | undefined): string {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  const v = Math.round(value)
  if (v >= 10_000_000) return `₹${trim(v / 10_000_000)}Cr`
  if (v >= 100_000) return `₹${trim(v / 100_000)}L`
  if (v >= 1_000) return `₹${trim(v / 1_000)}K`
  return `₹${v}`
}

function trim(n: number) {
  return n.toFixed(n >= 10 ? 1 : 2).replace(/\.?0+$/, '')
}

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 30) return `${d} d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
