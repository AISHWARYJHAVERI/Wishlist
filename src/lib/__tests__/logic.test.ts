import { describe, expect, it } from 'vitest'
import { parseLine, parseNotes } from '../parse'
import { applyFilters, DEFAULT_FILTERS, saving } from '../filter'
import { estimate } from '../estimate'
import { formatINR, formatINRShort, timeAgo } from '../format'
import { buildDrafts } from '../../components/Composer'
import type { Item } from '../../types'

describe('parseLine', () => {
  it.each([
    ['iphone 16 128gb 70k', 'Iphone 16 128gb', 70000, 1],
    ['Sony WH-1000XM5 - 24,990', 'Sony WH-1000XM5', 24990, 1],
    ['nike pegasus 41 x2 ₹11,995', 'Nike pegasus 41', 11995, 2],
    ['macbook air m3 1.2L', 'Macbook air m3', 120000, 1],
    ['Rs. 3499 boat airdopes', 'Boat airdopes', 3499, 1],
    ['kindle paperwhite', 'Kindle paperwhite', null, 1],
    ['ps5 slim: 44990/-', 'Ps5 slim', 44990, 1],
    ['- dyson v12 @ 45k', 'Dyson v12', 45000, 1],
    ['3 pcs socks 499', 'Socks', 499, 3],
  ])('%s', (input, name, price, qty) => {
    const p = parseLine(input)!
    expect(p.name).toBe(name)
    expect(p.price).toBe(price)
    expect(p.quantity).toBe(qty)
    expect(p.raw).toBeTruthy()
  })

  it('keeps model numbers that are part of the name', () => {
    expect(parseLine('samsung s24 ultra')!.price).toBeNull()
    expect(parseLine('iphone 15')!.name).toBe('Iphone 15')
  })

  it('ignores empty lines', () => {
    expect(parseLine('   ')).toBeNull()
  })
})

describe('parseNotes', () => {
  it('splits lines and semicolons', () => {
    expect(parseNotes('a 1k\n\nb 2k')).toHaveLength(2)
    expect(parseNotes('a 1k; b 2k; c')).toHaveLength(3)
  })
})

describe('buildDrafts', () => {
  const f = new Blob(['x'], { type: 'image/jpeg' })
  it('pairs lines with photos in order', () => {
    const d = buildDrafts('one 1k\ntwo 2k', [f])
    expect(d).toHaveLength(2)
    expect(d[0].file).toBe(f)
    expect(d[1].file).toBeUndefined()
  })
  it('a photo alone becomes an item', () => {
    expect(buildDrafts('', [f, f])).toHaveLength(2)
  })
})

function item(p: Partial<Item>): Item {
  return {
    id: crypto.randomUUID(),
    raw_input: null,
    name: 'Thing',
    brand: null,
    category: 'Other',
    description: null,
    specs: [],
    image_path: null,
    my_price: null,
    quantity: 1,
    priority: 2,
    status: 'wish',
    live_low: null,
    live_high: null,
    live_avg: null,
    live_currency: 'INR',
    live_checked_at: null,
    offers: [],
    notes: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...p,
  }
}

describe('filters and sorting', () => {
  const a = item({ name: 'Alpha phone', category: 'Phones', my_price: 50000, live_low: 45000, created_at: '2026-01-01' })
  const b = item({ name: 'Beta buds', category: 'Audio', my_price: 3000, created_at: '2026-01-03', status: 'cart', priority: 1 })
  const c = item({ name: 'Gamma lamp', category: 'Home', created_at: '2026-01-02' })
  const all = [a, b, c]

  it('sorts low to high with unknown prices last', () => {
    expect(applyFilters(all, { ...DEFAULT_FILTERS, sort: 'price-asc' }).map((i) => i.name)).toEqual(['Beta buds', 'Alpha phone', 'Gamma lamp'])
    expect(applyFilters(all, { ...DEFAULT_FILTERS, sort: 'price-desc' }).map((i) => i.name)).toEqual(['Alpha phone', 'Beta buds', 'Gamma lamp'])
  })

  it('market basis uses live low, mine uses typed price', () => {
    const x = item({ my_price: 100, live_low: 900 })
    const y = item({ my_price: 500 })
    expect(applyFilters([x, y], { ...DEFAULT_FILTERS, sort: 'price-asc', basis: 'market' })[0]).toBe(y)
    expect(applyFilters([x, y], { ...DEFAULT_FILTERS, sort: 'price-asc', basis: 'mine' })[0]).toBe(x)
  })

  it('filters by status, category, priority, search and max price', () => {
    expect(applyFilters(all, { ...DEFAULT_FILTERS, status: 'cart' })).toEqual([b])
    expect(applyFilters(all, { ...DEFAULT_FILTERS, categories: ['Phones', 'Home'] })).toHaveLength(2)
    expect(applyFilters(all, { ...DEFAULT_FILTERS, priority: 1 })).toEqual([b])
    expect(applyFilters(all, { ...DEFAULT_FILTERS, query: 'lamp' })).toEqual([c])
    expect(applyFilters(all, { ...DEFAULT_FILTERS, maxPrice: 10000 }).map((i) => i.name)).toEqual(['Beta buds', 'Gamma lamp'])
  })

  it('sorts by saving and newest', () => {
    expect(applyFilters(all, { ...DEFAULT_FILTERS, sort: 'saving' })[0]).toBe(a)
    expect(applyFilters(all, { ...DEFAULT_FILTERS, sort: 'newest' })[0]).toBe(b)
  })

  it('saving counts quantity and never goes negative', () => {
    expect(saving(item({ my_price: 1000, live_low: 800, quantity: 3 }))).toBe(600)
    expect(saving(item({ my_price: 500, live_low: 800 }))).toBe(0)
  })
})

describe('estimate', () => {
  it('adds up totals', () => {
    const e = estimate([
      item({ my_price: 1000, live_low: 900, quantity: 2 }),
      item({ my_price: 500 }),
      item({ live_low: 300 }),
      item({}),
    ])
    expect(e.mine).toBe(2000 + 500 + 300)
    expect(e.market).toBe(1800 + 500 + 300)
    expect(e.saving).toBe(200)
    expect(e.marketCovered).toBe(2)
    expect(e.unpriced).toBe(1)
    expect(e.units).toBe(5)
  })
})

describe('format', () => {
  it('formats rupees the Indian way', () => {
    expect(formatINR(123456)).toBe('₹1,23,456')
    expect(formatINR(null)).toBe('—')
    expect(formatINRShort(120000)).toBe('₹1.2L')
    expect(formatINRShort(24990)).toBe('₹25K')
  })
  it('relative time', () => {
    const now = Date.parse('2026-12-03T12:00:00Z')
    expect(timeAgo('2026-12-03T11:58:00Z', now)).toBe('2 min ago')
    expect(timeAgo(null)).toBe('never')
  })
})
