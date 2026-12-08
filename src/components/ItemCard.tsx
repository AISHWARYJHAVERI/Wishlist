import { forwardRef } from 'react'
import { motion } from 'motion/react'
import { ArrowUpRight, Check, Package, ShoppingBag, TrendingDown, TrendingUp } from 'lucide-react'
import { isMajorStore, type Item } from '../types'
import { formatINR } from '../lib/format'
import { PriceRange } from './PriceRange'
import { PhotoStage } from './PhotoStage'

type Props = {
  item: Item
  image?: string
  busy: boolean
  onOpen: () => void
  onToggleCart: () => void
  onImageError?: () => void
}

export const ItemCard = forwardRef<HTMLElement, Props>(function ItemCard({ item, image, busy, onOpen, onToggleCart, onImageError }, ref) {
  const best = item.live_low
  const diff = best !== null && item.my_price !== null ? item.my_price - best : null
  const inCart = item.status === 'cart'
  const bought = item.status === 'bought'
  const cheapest = item.offers[0]
  // The buy button goes to Amazon or Flipkart when either has it, otherwise to the cheapest store.
  const buy = item.offers.find((o) => isMajorStore(o.source) && o.link) ?? cheapest
  const hasRange = item.live_low !== null && item.live_high !== null && item.live_high > item.live_low

  return (
    <motion.article
      ref={ref}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={`surface group relative flex flex-col overflow-hidden rounded-[24px] transition-[border-color,box-shadow] duration-300 hover:border-violet/25 hover:shadow-[0_22px_48px_-16px_rgb(139_92_246/0.35)] dark:hover:border-violet/25 ${inCart ? 'ring-1 ring-forest/25 dark:ring-sand/20' : ''} ${bought ? 'opacity-70' : ''}`}
    >
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left focus-visible:outline-offset-[-2px]" aria-label={`Open ${item.name}`}>
        {/* Product stage */}
        <div className="card-well relative m-2 mb-0 aspect-[4/3] overflow-hidden rounded-[18px]">
          {image ? (
            <PhotoStage src={image} onError={onImageError} />
          ) : cheapest?.thumbnail ? (
            <img
              src={cheapest.thumbnail}
              alt=""
              loading="lazy"
              className="h-full w-full object-contain p-7 mix-blend-multiply transition-transform duration-500 ease-out group-hover:scale-[1.06] dark:mix-blend-normal"
            />
          ) : (
            <div className="grid h-full place-items-center text-ink-3">
              <Package size={28} strokeWidth={1.25} />
            </div>
          )}

          <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            <span className="chip-glass inline-flex h-7 min-w-0 items-center gap-1.5 truncate rounded-full px-2.5 text-[12px] font-medium text-ink-2">
              {bought ? (
                <>
                  <Check size={12} strokeWidth={2.25} className="text-good" /> Bought
                </>
              ) : (
                <>
                  {item.priority === 1 && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet" title="High priority" />}
                  {item.category}
                </>
              )}
            </span>
            {diff !== null && diff !== 0 && (
              <span
                className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-white num shadow-sm ${diff > 0 ? 'bg-good' : 'bg-bad'}`}
              >
                {diff > 0 ? <TrendingDown size={13} strokeWidth={2} /> : <TrendingUp size={13} strokeWidth={2} />}
                {diff > 0 ? `${formatINR(diff)} under` : `${formatINR(-diff)} over`}
              </span>
            )}
          </div>

          {item.quantity > 1 && (
            <span className="chip-glass absolute bottom-2.5 left-2.5 inline-flex h-6 items-center rounded-full px-2 text-[12px] font-medium text-ink-2 num">× {item.quantity}</span>
          )}

          {busy && (
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-forest/85 to-transparent px-3 pt-10 pb-3 text-[12px] font-medium text-sand">
              <span className="relative h-1 w-16 overflow-hidden rounded-full bg-sand/25">
                <motion.span
                  className="absolute inset-y-0 w-1/2 rounded-full bg-sand"
                  animate={{ x: ['-100%', '200%'] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                />
              </span>
              Checking prices
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 px-4 pt-3.5 pb-3">
          <h3 className="line-clamp-2 min-h-10 text-[15px] leading-5 font-semibold tracking-[-0.005em] text-ink">{item.name}</h3>

          <div className="mt-auto flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] text-ink-3">{best !== null ? 'Lowest now' : 'Your price'}</p>
              <p className="font-display text-[24px] leading-8 font-semibold tracking-[-0.02em] text-ink num">{formatINR(best ?? item.my_price)}</p>
            </div>
            <p className="max-w-[50%] truncate pb-1 text-right text-[12px] text-ink-3">
              {best !== null && cheapest?.source ? `at ${cheapest.source}` : item.my_price !== null && !busy ? 'no live price yet' : ''}
            </p>
          </div>

          {hasRange && (
            <div className="rounded-[14px] bg-raised/50 px-3 pt-2.5 pb-2 dark:bg-raised/60">
              <PriceRange low={item.live_low!} high={item.live_high!} mine={item.my_price} />
              {item.my_price !== null && (
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
                  <span className="h-2.5 w-[3px] rounded-full bg-violet" aria-hidden /> your price {formatINR(item.my_price)}
                </p>
              )}
            </div>
          )}
        </div>
      </button>

      {!bought && (
        <div className="flex gap-2 px-3 pb-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onToggleCart}
            aria-pressed={inCart}
            className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-[14px] font-medium transition-colors duration-150 ${inCart ? 'bg-forest text-sand shadow-[0_6px_16px_-6px_rgb(31_61_43/0.6)] dark:bg-sand dark:text-forest' : 'field text-ink'}`}
          >
            {inCart ? <Check size={16} strokeWidth={1.75} /> : <ShoppingBag size={16} strokeWidth={1.75} />}
            {inCart ? 'In cart' : 'Add to cart'}
          </motion.button>
          {buy?.link && (
            <a
              href={buy.link}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Buy at ${buy.source}`}
              title={`Buy at ${buy.source}`}
              className="field grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 hover:text-ink"
            >
              <ArrowUpRight size={17} strokeWidth={1.75} />
            </a>
          )}
        </div>
      )}
    </motion.article>
  )
})
