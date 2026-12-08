import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { Filters, SortKey } from '../lib/filter'
import { DEFAULT_FILTERS } from '../lib/filter'
import type { Status } from '../types'

const STATUSES: { key: Status | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'wish', label: 'Wishlist' },
  { key: 'cart', label: 'Cart' },
  { key: 'bought', label: 'Bought' },
]

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'price-asc', label: 'Price, low to high' },
  { key: 'price-desc', label: 'Price, high to low' },
  { key: 'saving', label: 'Biggest saving' },
  { key: 'priority', label: 'Priority' },
  { key: 'newest', label: 'Newest' },
  { key: 'name', label: 'Name' },
]

type Props = {
  filters: Filters
  onChange: (f: Filters) => void
  categories: string[]
  counts: Record<Status | 'all', number>
}

export function FilterBar({ filters, onChange, categories, counts }: Props) {
  const [more, setMore] = useState(false)
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  const active =
    filters.categories.length + (filters.priority ? 1 : 0) + (filters.maxPrice !== null ? 1 : 0) + (filters.basis !== 'market' ? 1 : 0)

  return (
    <div className="flex flex-col gap-3">
      <div className="toolbar flex flex-wrap items-center gap-2 rounded-[24px] p-1.5 sm:rounded-full">
        <div role="tablist" aria-label="Status" className="scroll-x flex h-10 max-w-full items-center overflow-x-auto rounded-full">
          {STATUSES.map((s) => {
            const on = filters.status === s.key
            return (
              <button
                key={s.key}
                role="tab"
                aria-selected={on}
                onClick={() => set({ status: s.key })}
                className={`relative h-10 shrink-0 rounded-full px-4 text-[14px] font-medium transition-colors duration-150 ${on ? 'text-sand dark:text-forest' : 'text-ink-2 hover:text-ink'}`}
              >
                {on && (
                  <motion.span
                    layoutId="status-pill"
                    className="absolute inset-0 rounded-full bg-forest shadow-[0_4px_14px_-4px_rgb(31_61_43/0.5)] dark:bg-sand"
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                <span className="relative">
                  {s.label}
                  <span className={`ml-1.5 text-[12px] num ${on ? 'text-sand/60 dark:text-forest/60' : 'text-ink-3'}`}>{counts[s.key]}</span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="relative order-last w-full sm:order-none sm:ml-auto sm:w-60">
          <Search size={16} strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="Search"
            aria-label="Search items"
            className="field h-10 w-full rounded-full pr-4 pl-10 text-[15px] text-ink placeholder:text-ink-3"
          />
        </div>

        <label className="relative">
          <span className="sr-only">Sort</span>
          <select
            value={filters.sort}
            onChange={(e) => set({ sort: e.target.value as SortKey })}
            className="field h-10 appearance-none rounded-full pr-9 pl-4 text-[14px] text-ink"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          <svg className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-3" width="10" height="6" viewBox="0 0 10 6" aria-hidden>
            <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </label>

        <button
          type="button"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          className={`field inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] ${more || active ? '!border-violet/40 text-accent-text' : 'text-ink-2 hover:text-ink'}`}
        >
          <SlidersHorizontal size={16} strokeWidth={1.5} />
          Filters
          {active > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-violet px-1 text-[11px] text-white num">{active}</span>}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {more && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="toolbar grid gap-5 rounded-[24px] p-5 sm:p-6 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
              <Group label="Category">
                <div className="flex flex-wrap gap-1.5">
                  {categories.length === 0 && <span className="text-[13px] text-ink-3">Categories appear as you add items</span>}
                  {categories.map((c) => {
                    const on = filters.categories.includes(c)
                    return (
                      <button
                        key={c}
                        onClick={() => set({ categories: on ? filters.categories.filter((x) => x !== c) : [...filters.categories, c] })}
                        aria-pressed={on}
                        className={`h-8 rounded-full border px-3.5 text-[13px] transition-colors duration-150 ${on ? 'border-forest bg-forest text-sand dark:border-sand dark:bg-sand dark:text-forest' : 'border-line text-ink-2 hover:bg-raised hover:text-ink'}`}
                      >
                        {c}
                      </button>
                    )
                  })}
                </div>
              </Group>

              <Group label="Priority">
                <Segmented
                  value={filters.priority}
                  options={[
                    [0, 'Any'],
                    [1, 'High'],
                    [2, 'Mid'],
                    [3, 'Low'],
                  ]}
                  onChange={(v) => set({ priority: v as Filters['priority'] })}
                />
              </Group>

              <Group label="Sort and total by">
                <Segmented
                  value={filters.basis}
                  options={[
                    ['market', 'Market'],
                    ['mine', 'My price'],
                  ]}
                  onChange={(v) => set({ basis: v as Filters['basis'] })}
                />
              </Group>

              <Group label="Up to">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] text-ink-3">₹</span>
                  <input
                    inputMode="numeric"
                    value={filters.maxPrice ?? ''}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/[^\d]/g, ''))
                      set({ maxPrice: n > 0 ? n : null })
                    }}
                    placeholder="Any price"
                    aria-label="Maximum price"
                    className="field h-9 w-full rounded-full pr-3 pl-8 text-[14px] text-ink num placeholder:text-ink-3"
                  />
                </div>
              </Group>

              {active > 0 && (
                <button
                  onClick={() => onChange({ ...DEFAULT_FILTERS, query: filters.query, status: filters.status, sort: filters.sort })}
                  className="inline-flex items-center gap-1.5 justify-self-start text-[13px] text-ink-2 hover:text-ink sm:col-span-2 lg:col-span-4"
                >
                  <X size={14} strokeWidth={1.5} /> Clear filters
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[12px] font-medium text-ink-3">{label}</p>
      {children}
    </div>
  )
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="field flex h-9 rounded-full p-0.5">
      {options.map(([v, l]) => (
        <button
          key={String(v)}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`flex-1 rounded-full px-2 text-[13px] transition-colors duration-150 ${value === v ? 'bg-card text-ink shadow-[0_1px_3px_rgb(0_0_0/0.1)]' : 'text-ink-2 hover:text-ink'}`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
