import { motion } from 'motion/react'
import { RefreshCw } from 'lucide-react'
import type { Estimate } from '../lib/estimate'
import { AnimatedNumber } from './AnimatedNumber'
import { formatINR } from '../lib/format'

type Props = {
  all: Estimate
  cart: Estimate
  bought: number
  onRefresh: () => void
  refreshing: boolean
  canRefresh: boolean
}

/** The one purple moment on the screen: a violet card with the running estimate, floating where the hero fades. */
export function EstimateCard({ all, cart, bought, onRefresh, refreshing, canRefresh }: Props) {
  const savingPct = all.mine > 0 ? Math.round((all.saving / all.mine) * 100) : 0

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="violet-card relative overflow-hidden rounded-[24px] text-white"
      aria-label="Estimate"
    >
      <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:gap-10">
        <div>
          <div className="flex items-center justify-between gap-4">
            <p className="text-[13px] text-white/75">Best market total for {all.count === 1 ? '1 item' : `${all.count} items`}</p>
            <button
              type="button"
              onClick={onRefresh}
              disabled={!canRefresh || refreshing || all.count === 0}
              className="-mr-2 inline-flex h-8 shrink-0 items-center gap-2 rounded-lg px-3 whitespace-nowrap text-[13px] text-white/85 transition-colors duration-150 hover:bg-white/15 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <RefreshCw size={14} strokeWidth={1.5} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Checking' : 'Refresh'}
              <span className="hidden sm:inline">{refreshing ? '' : ' prices'}</span>
            </button>
          </div>
          <p className="mt-3 font-display text-[52px] leading-none tracking-[-0.02em] sm:text-[68px]">
            <AnimatedNumber value={all.market} />
          </p>
          <p className="mt-3 max-w-md text-[14px] text-white/75">
            {all.count === 0
              ? 'Add a few things you want. Prices from Google Shopping India fill in here.'
              : all.saving > 0
                ? <>Your own prices add up to <span className="num text-white">{formatINR(all.mine)}</span>. Buying at the lowest listing saves <span className="num text-[#d6fbe4]">{formatINR(all.saving)}</span>, {savingPct}% of it.</>
                : <>Your own prices add up to <span className="num text-white">{formatINR(all.mine)}</span>{all.marketCovered < all.count ? `. ${all.count - all.marketCovered} still without a live price` : ''}</>}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-px self-end overflow-hidden rounded-xl bg-white/15 text-left lg:grid-cols-1">
          <Stat label="In cart" value={cart.market} sub={cart.count === 1 ? '1 item' : `${cart.count} items`} accent />
          <Stat label="Your prices" value={all.mine} sub={all.unpriced ? `${all.unpriced} unpriced` : 'as you typed them'} />
          <Stat label="Bought" value={bought} sub="spent so far" />
        </dl>
      </div>
    </motion.section>
  )
}

function Stat({ label, value, sub, accent }: { label: string; value: number; sub: string; accent?: boolean }) {
  return (
    <div className="bg-white/[0.08] px-4 py-3 lg:flex lg:items-baseline lg:justify-between lg:gap-4">
      <dt className="text-[12px] text-white/70">{label}</dt>
      <dd className="mt-1 lg:mt-0 lg:text-right">
        <AnimatedNumber value={value} className={`block text-[17px] font-medium sm:text-[20px] ${accent ? 'text-white' : ''}`} />
        <span className="block text-[11px] text-white/60">{sub}</span>
      </dd>
    </div>
  )
}
