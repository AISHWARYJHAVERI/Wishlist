import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Minus, Package, Plus, ShoppingBag, X } from 'lucide-react'
import type { Item } from '../types'
import { estimate } from '../lib/estimate'
import { formatINR } from '../lib/format'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { Hero } from '../components/Hero'
import { PhotoStage } from '../components/PhotoStage'

type Props = {
  items: Item[]
  images: Record<string, string>
  onUpdate: (id: string, patch: Partial<Item>) => void
  onOpen: (id: string) => void
  onBrowse: () => void
  onImageError?: (path: string) => void
}

export function CartPage({ items, images, onUpdate, onOpen, onBrowse, onImageError }: Props) {
  const e = estimate(items)

  return (
    <div className="flex flex-col gap-6">
      <Hero
        title="Your cart."
        sub={items.length === 0 ? 'Nothing here yet' : `${e.units} ${e.units === 1 ? 'piece' : 'pieces'} across ${items.length} ${items.length === 1 ? 'item' : 'items'}, priced at today's lowest listing`}
      />

      {items.length === 0 ? (
        <div className="surface grid place-items-center rounded-[28px] px-6 py-16 text-center sm:py-20">
          <div className="mb-5 grid h-16 w-16 place-items-center rounded-full bg-violet/10 ring-1 ring-violet/20">
            <ShoppingBag size={26} strokeWidth={1.5} className="text-accent-text" />
          </div>
          <p className="text-[20px] font-semibold tracking-[-0.01em] text-ink">Your cart is empty</p>
          <p className="mt-1 max-w-72 text-[13px] text-ink-3">Pick things from your wishlist to see what the order would cost today</p>
          <button onClick={onBrowse} className="btn-primary mt-6 h-11 rounded-full px-6 text-[14px] font-medium">
            Go to wishlist
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
          <ul className="surface flex flex-col rounded-[24px] px-4 sm:px-6">
            <AnimatePresence initial={false}>
              {items.map((it) => {
                const unit = it.live_low ?? it.my_price
                const best = it.offers[0]
                const own = it.image_path ? images[it.image_path] : undefined
                return (
                  <motion.li
                    key={it.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 16, transition: { duration: 0.18 } }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="flex gap-4 border-b border-line py-4 last:border-0"
                  >
                    <button
                      onClick={() => onOpen(it.id)}
                      className="card-well group relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-[16px] ring-1 ring-line sm:h-24 sm:w-24"
                      aria-label={`Open ${it.name}`}
                    >
                      {own ? (
                        <PhotoStage src={own} shade={false} onError={() => onImageError?.(it.image_path!)} />
                      ) : best?.thumbnail ? (
                        <img src={best.thumbnail} alt="" className="h-full w-full object-contain p-2.5 mix-blend-multiply dark:mix-blend-normal" />
                      ) : (
                        <Package size={22} strokeWidth={1.25} className="text-ink-3" />
                      )}
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12px] text-ink-3">{it.category}</p>
                          <button onClick={() => onOpen(it.id)} className="line-clamp-2 text-left text-[15px] leading-5 font-medium text-ink hover:underline">
                            {it.name}
                          </button>
                        </div>
                        <button
                          onClick={() => onUpdate(it.id, { status: 'wish' })}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-raised hover:text-ink"
                          aria-label={`Remove ${it.name} from cart`}
                        >
                          <X size={16} strokeWidth={1.5} />
                        </button>
                      </div>
                      <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                        <div className="flex h-9 items-center rounded-full border border-line bg-card">
                          <button onClick={() => it.quantity > 1 && onUpdate(it.id, { quantity: it.quantity - 1 })} className="grid h-full w-9 place-items-center text-ink-2" aria-label="Fewer">
                            <Minus size={14} strokeWidth={1.5} />
                          </button>
                          <span className="w-6 text-center text-[14px] num">{it.quantity}</span>
                          <button onClick={() => onUpdate(it.id, { quantity: it.quantity + 1 })} className="grid h-full w-9 place-items-center text-ink-2" aria-label="More">
                            <Plus size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                        <div className="text-right">
                          <p className="text-[17px] font-semibold num">{formatINR(unit === null ? null : unit * it.quantity)}</p>
                          {best?.link ? (
                            <a href={best.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[12px] text-accent-text hover:underline">
                              Cheapest at {best.source} <ArrowUpRight size={12} strokeWidth={1.5} />
                            </a>
                          ) : (
                            <p className="text-[12px] text-ink-3">{it.live_low !== null ? 'lowest listing' : 'your price'}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>

          <aside className="surface flex flex-col gap-4 rounded-[24px] p-6 lg:sticky lg:top-24" aria-label="Order summary">
            <h2 className="text-[16px] font-semibold">Summary</h2>
            <dl className="flex flex-col gap-2 text-[14px]">
              <Row label="At your prices" value={formatINR(e.mine)} />
              {e.saving > 0 && <Row label="Saved at lowest listing" value={`− ${formatINR(e.saving)}`} tone="good" />}
              {e.unpriced > 0 && <Row label="Still without a price" value={String(e.unpriced)} />}
              <div className="mt-2 flex items-baseline justify-between border-t border-line pt-4">
                <dt className="text-[15px] font-medium">Estimated total</dt>
                <dd className="font-display text-[26px] font-semibold">
                  <AnimatedNumber value={e.market} />
                </dd>
              </div>
            </dl>
            <button onClick={() => items.forEach((i) => onUpdate(i.id, { status: 'bought' }))} className="btn-primary h-12 rounded-full text-[15px] font-medium">
              Mark all as bought
            </button>
            <p className="text-[12px] text-ink-3">Prices come from Google Shopping India. Confirm on the store before paying</p>
          </aside>
        </div>
      )}
    </div>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'good' }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-ink-2">{label}</dt>
      <dd className={`num ${tone === 'good' ? 'text-good' : 'text-ink'}`}>{value}</dd>
    </div>
  )
}
