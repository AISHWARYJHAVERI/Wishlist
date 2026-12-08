import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUpRight, Check, Minus, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { Item, PricePoint } from '../types'
import { CATEGORIES, isMajorStore } from '../types'
import { formatINR, timeAgo } from '../lib/format'
import { Sheet } from './Sheet'
import { PriceRange } from './PriceRange'
import { PriceHistory } from './PriceHistory'
import { PhotoStage } from './PhotoStage'

type Props = {
  item: Item | null
  image?: string
  busy: boolean
  lookupOff: string | null
  loadHistory: (id: string) => Promise<PricePoint[]>
  onClose: () => void
  onUpdate: (id: string, patch: Partial<Item>) => void
  onRefresh: (item: Item) => void
  onDelete: (id: string) => void
  onImageError?: () => void
}

export function ItemSheet({ item, image, busy, lookupOff, loadHistory, onClose, onUpdate, onRefresh, onDelete, onImageError }: Props) {
  const [history, setHistory] = useState<PricePoint[]>([])
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [notes, setNotes] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!item) return
    setName(item.name)
    setPrice(item.my_price ? String(item.my_price) : '')
    setNotes(item.notes ?? '')
    setConfirmDelete(false)
  }, [item?.id, item?.name, item?.my_price]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!item) return
    let live = true
    loadHistory(item.id).then((h) => live && setHistory(h)).catch(() => {})
    return () => {
      live = false
    }
  }, [item?.id, item?.live_checked_at, loadHistory]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>

  const save = (patch: Partial<Item>) => onUpdate(item.id, patch)
  const sorted = [...item.offers].sort((a, b) => a.price - b.price)
  const cheapestPrice = sorted[0]?.price
  // Amazon and Flipkart first, each low to high, then every other store.
  const offers = [...sorted.filter((o) => isMajorStore(o.source)), ...sorted.filter((o) => !isMajorStore(o.source))]

  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title="Item"
      footer={
        <div className="flex gap-2">
          {item.status !== 'bought' ? (
            <button
              onClick={() => save({ status: item.status === 'cart' ? 'wish' : 'cart' })}
              className={`h-11 flex-1 rounded-[10px] text-[15px] font-medium transition-[transform,background-color] duration-150 active:scale-[0.98] ${item.status === 'cart' ? 'bg-raised text-ink hover:bg-sand/60' : 'btn-primary'}`}
            >
              {item.status === 'cart' ? 'Remove from cart' : 'Add to cart'}
            </button>
          ) : (
            <button onClick={() => save({ status: 'wish' })} className="h-11 flex-1 rounded-[10px] bg-raised text-[15px] font-medium text-ink transition-colors hover:bg-sand/60">
              Move back to wishlist
            </button>
          )}
          {item.status !== 'bought' && (
            <button
              onClick={() => save({ status: 'bought' })}
              className="btn-secondary inline-flex h-11 items-center gap-2 rounded-[10px] px-4 text-[15px] font-medium"
            >
              <Check size={16} strokeWidth={1.5} /> Bought
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {(image || offers[0]?.thumbnail) && (
          <div className="card-well h-64 overflow-hidden rounded-[20px] ring-1 ring-line sm:h-72">
            {image ? (
              <PhotoStage src={image} onError={onImageError} shade={false} />
            ) : (
              <img src={offers[0]?.thumbnail} alt="" className="h-full w-full object-contain p-6 mix-blend-multiply dark:mix-blend-normal" />
            )}
          </div>
        )}

        <div>
          <label className="sr-only" htmlFor="item-name">
            Name
          </label>
          <textarea
            id="item-name"
            value={name}
            rows={2}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== item.name && save({ name: name.trim() })}
            className="w-full resize-none rounded-lg bg-transparent text-[22px] leading-7 font-medium text-ink focus:bg-raised/60 focus:outline-none"
          />
          {item.description && <p className="mt-1 text-[14px] text-ink-2">{item.description}</p>}
          {item.specs.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {item.specs.map((s) => (
                <li key={s} className="rounded-md bg-raised px-2 py-1 text-[12px] text-ink-2">
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Your price">
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3">₹</span>
              <input
                inputMode="numeric"
                value={price}
                onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={() => {
                  const n = price ? Number(price) : null
                  if (n !== item.my_price) save({ my_price: n })
                }}
                placeholder="—"
                className="h-10 w-full rounded-[10px] border border-line bg-card pr-3 pl-7 font-mono text-[15px] num focus:border-violet/50 focus:outline-none"
              />
            </div>
          </Field>
          <Field label="Quantity">
            <div className="flex h-10 items-center justify-between rounded-[10px] border border-line bg-card px-1">
              <button onClick={() => item.quantity > 1 && save({ quantity: item.quantity - 1 })} className="grid h-8 w-8 place-items-center rounded-lg text-ink-2 hover:bg-raised" aria-label="Fewer">
                <Minus size={16} strokeWidth={1.5} />
              </button>
              <span className="font-mono text-[15px] num">{item.quantity}</span>
              <button onClick={() => save({ quantity: item.quantity + 1 })} className="grid h-8 w-8 place-items-center rounded-lg text-ink-2 hover:bg-raised" aria-label="More">
                <Plus size={16} strokeWidth={1.5} />
              </button>
            </div>
          </Field>
          <Field label="Category">
            <select
              value={item.category}
              onChange={(e) => save({ category: e.target.value })}
              className="h-10 w-full rounded-[10px] border border-line bg-card px-3 text-[14px] focus:border-violet/50 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Priority">
            <div className="flex h-10 rounded-[10px] bg-raised p-1">
              {([1, 2, 3] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => save({ priority: p })}
                  aria-pressed={item.priority === p}
                  className={`flex-1 rounded-[7px] text-[13px] transition-colors ${item.priority === p ? 'bg-card text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)]' : 'text-ink-2'}`}
                >
                  {p === 1 ? 'High' : p === 2 ? 'Mid' : 'Low'}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14px] font-medium">Market in India</h3>
            <button
              onClick={() => onRefresh(item)}
              disabled={busy || !!lookupOff}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] text-ink-2 transition-colors hover:bg-raised hover:text-ink disabled:opacity-40"
            >
              <RefreshCw size={14} strokeWidth={1.5} className={busy ? 'animate-spin' : ''} />
              {busy ? 'Checking' : `Checked ${timeAgo(item.live_checked_at)}`}
            </button>
          </div>
          {lookupOff && <p className="mb-3 rounded-[10px] bg-raised px-3 py-2 text-[13px] text-ink-2">{lookupOff}</p>}

          {item.live_low !== null ? (
            <>
              <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-[12px] bg-line">
                {[
                  ['Lowest', item.live_low],
                  ['Average', item.live_avg],
                  ['Highest', item.live_high],
                ].map(([l, v]) => (
                  <div key={l as string} className="bg-card px-3 py-2.5">
                    <dt className="text-[12px] text-ink-3">{l}</dt>
                    <dd className="mt-0.5 text-[15px] font-medium num">{formatINR(v as number | null)}</dd>
                  </div>
                ))}
              </dl>
              {item.live_high !== null && item.live_high > item.live_low && (
                <div className="mt-4">
                  <PriceRange low={item.live_low} high={item.live_high} mine={item.my_price} />
                  {item.my_price !== null && (
                    <p className="mt-2 flex items-center gap-2 text-[12px] text-ink-3">
                      <span className="inline-block h-3 w-[3px] rounded-full bg-violet" aria-hidden /> Your price
                      <span className="ml-3 inline-block h-2.5 w-2.5 rounded-full bg-good" aria-hidden /> Lowest
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            !busy && !lookupOff && <p className="text-[13px] text-ink-3">No live listings yet. Try a more exact name, like the model number.</p>
          )}
        </section>

        {offers.length > 0 && (
          <section>
            <h3 className="mb-2 text-[14px] font-medium">Where to buy · Amazon and Flipkart first</h3>
            <ul className="-mx-2">
              {offers.map((o, i) => (
                <motion.li
                  key={`${o.source}-${o.price}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(i, 6) * 0.04, ease: [0.22, 1, 0.36, 1] }}
                >
                  <a
                    href={o.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-14 items-center gap-3 rounded-[10px] px-2 py-2 transition-colors hover:bg-raised"
                  >
                    {o.thumbnail ? (
                      <img src={o.thumbnail} alt="" className="h-10 w-10 shrink-0 rounded-md bg-white object-contain p-0.5" loading="lazy" />
                    ) : (
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-raised font-mono text-[12px] text-ink-3">{o.source.slice(0, 2)}</span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-[14px] text-ink">
                        {o.source}
                        {isMajorStore(o.source) && <span className="rounded-full bg-violet/12 px-1.5 py-px text-[10px] font-semibold text-violet-ink dark:text-[#cbb8ff]">Top store</span>}
                      </span>
                      <span className="block truncate text-[12px] text-ink-3">{o.delivery ?? o.title}</span>
                    </span>
                    <span className="text-right">
                      <span className={`block text-[15px] font-medium num ${o.price === cheapestPrice ? 'text-good' : ''}`}>{formatINR(o.price)}</span>
                      {o.price === cheapestPrice && <span className="block text-[11px] text-ink-3">cheapest</span>}
                    </span>
                    <ArrowUpRight size={16} strokeWidth={1.5} className="shrink-0 text-ink-3" />
                  </a>
                </motion.li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-3 text-[14px] font-medium">Lowest price over time</h3>
          <PriceHistory points={history} mine={item.my_price} />
        </section>

        <Field label="Notes">
          <textarea
            value={notes}
            rows={2}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (item.notes ?? '') && save({ notes: notes || null })}
            placeholder="Colour, size, wait for sale"
            className="w-full resize-none rounded-[10px] border border-line bg-card px-3 py-2 text-[14px] placeholder:text-ink-3 focus:border-violet/50 focus:outline-none"
          />
        </Field>

        {item.raw_input && (
          <p className="font-mono text-[12px] text-ink-3">
            You wrote: <span className="text-ink-2">{item.raw_input}</span>
          </p>
        )}

        <button
          onClick={() => (confirmDelete ? (onDelete(item.id), onClose()) : setConfirmDelete(true))}
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-[10px] text-[14px] transition-colors ${confirmDelete ? 'bg-bad text-white' : 'text-bad hover:bg-bad/10'}`}
        >
          <Trash2 size={16} strokeWidth={1.5} />
          {confirmDelete ? 'Tap again to delete' : 'Delete item'}
        </button>
      </div>
    </Sheet>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] text-ink-3">{label}</span>
      {children}
    </label>
  )
}
