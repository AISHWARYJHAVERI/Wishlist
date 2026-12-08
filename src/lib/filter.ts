import type { Item, Status } from '../types'

export type SortKey = 'newest' | 'price-asc' | 'price-desc' | 'saving' | 'priority' | 'name'
export type PriceBasis = 'mine' | 'market'

export type Filters = {
  query: string
  status: Status | 'all'
  categories: string[]
  priority: 0 | 1 | 2 | 3
  sort: SortKey
  basis: PriceBasis
  maxPrice: number | null
}

export const DEFAULT_FILTERS: Filters = {
  query: '',
  status: 'all',
  categories: [],
  priority: 0,
  sort: 'newest',
  basis: 'market',
  maxPrice: null,
}

/** The price used for sorting and totals: market low when known and chosen, else the user's own. */
export function unitPrice(item: Item, basis: PriceBasis): number | null {
  if (basis === 'market') return item.live_low ?? item.my_price
  return item.my_price ?? item.live_low
}

export function saving(item: Item): number {
  if (item.my_price === null || item.live_low === null) return 0
  return Math.max(0, item.my_price - item.live_low) * item.quantity
}

export function applyFilters(items: Item[], f: Filters): Item[] {
  const q = f.query.trim().toLowerCase()
  const out = items.filter((it) => {
    if (f.status !== 'all' && it.status !== f.status) return false
    if (f.categories.length && !f.categories.includes(it.category)) return false
    if (f.priority && it.priority !== f.priority) return false
    if (f.maxPrice !== null) {
      const p = unitPrice(it, f.basis)
      if (p !== null && p > f.maxPrice) return false
    }
    if (q) {
      const hay = `${it.name} ${it.brand ?? ''} ${it.category} ${it.notes ?? ''}`.toLowerCase()
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false
    }
    return true
  })

  const price = (it: Item) => unitPrice(it, f.basis)
  const cmpPrice = (dir: 1 | -1) => (a: Item, b: Item) => {
    const pa = price(a)
    const pb = price(b)
    if (pa === null && pb === null) return 0
    if (pa === null) return 1 // unknown prices always go last
    if (pb === null) return -1
    return (pa - pb) * dir
  }

  const sorters: Record<SortKey, (a: Item, b: Item) => number> = {
    newest: (a, b) => b.created_at.localeCompare(a.created_at),
    'price-asc': cmpPrice(1),
    'price-desc': cmpPrice(-1),
    saving: (a, b) => saving(b) - saving(a),
    priority: (a, b) => a.priority - b.priority || b.created_at.localeCompare(a.created_at),
    name: (a, b) => a.name.localeCompare(b.name),
  }
  return [...out].sort(sorters[f.sort])
}

export function categoriesIn(items: Item[]): string[] {
  return [...new Set(items.map((i) => i.category))].sort()
}
