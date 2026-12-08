import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Camera, CloudOff, KeyRound, ShoppingBag } from 'lucide-react'
import { useWishlist } from './hooks/useWishlist'
import { useView } from './hooks/useView'
import type { Repo } from './lib/repo'
import type { Item } from './types'
import { applyFilters, categoriesIn, DEFAULT_FILTERS, type Filters } from './lib/filter'
import { estimate } from './lib/estimate'
import { TopBar } from './components/TopBar'
import { EstimateCard } from './components/EstimateCard'
import { Composer } from './components/Composer'
import { FilterBar } from './components/FilterBar'
import { ItemCard } from './components/ItemCard'
import { ItemSheet } from './components/ItemSheet'
import { Toasts } from './components/Toasts'
import { CartPage } from './pages/CartPage'
import { Hero } from './components/Hero'
import { Developer, DEV, GithubMark } from './components/Developer'

function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('wishlist.theme')
    if (saved) return saved === 'dark'
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  const toggle = () =>
    setDark((d) => {
      localStorage.setItem('wishlist.theme', d ? 'light' : 'dark')
      return !d
    })
  return { dark, toggle }
}

const page = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: 0.12 } },
  transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] as const },
}

export default function App({ repo }: { repo?: Repo }) {
  const w = useWishlist(repo)
  const { view, go } = useView()
  // Remember where the developer page was opened from, so its back button returns there.
  const lastView = useRef<'list' | 'add' | 'cart'>('list')
  if (view !== 'developer') lastView.current = view
  const { dark, toggle } = useTheme()
  const [filters, setFilters] = useState<Filters>(() => {
    try {
      return { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem('wishlist.filters') ?? '{}'), query: '' }
    } catch {
      return DEFAULT_FILTERS
    }
  })
  const [openId, setOpenId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const { query: _q, ...rest } = filters
    localStorage.setItem('wishlist.filters', JSON.stringify(rest))
  }, [filters])

  const visible = useMemo(() => applyFilters(w.items, filters), [w.items, filters])
  const active = useMemo(() => w.items.filter((i) => i.status !== 'bought'), [w.items])
  const cartItems = useMemo(() => w.items.filter((i) => i.status === 'cart'), [w.items])
  const recent = useMemo(() => [...w.items].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8), [w.items])
  const totals = useMemo(() => estimate(active), [active])
  const cartTotals = useMemo(() => estimate(cartItems), [cartItems])
  const boughtTotal = useMemo(() => estimate(w.items.filter((i) => i.status === 'bought')).market, [w.items])
  const counts = useMemo(
    () => ({
      all: w.items.length,
      wish: w.items.filter((i) => i.status === 'wish').length,
      cart: cartItems.length,
      bought: w.items.filter((i) => i.status === 'bought').length,
    }),
    [w.items, cartItems],
  )
  const categories = useMemo(() => categoriesIn(w.items), [w.items])
  const openItem = w.items.find((i) => i.id === openId) ?? null

  const refreshAll = async () => {
    setRefreshing(true)
    await w.refreshAll()
    setRefreshing(false)
  }

  const loadHistory = useCallback((id: string) => w.repo?.history(id) ?? Promise.resolve([]), [w.repo])

  const card = (item: Item) => (
    <ItemCard
      key={item.id}
      item={item}
      image={item.image_path ? w.images[item.image_path] : undefined}
      busy={w.busy.has(item.id)}
      onOpen={() => setOpenId(item.id)}
      onToggleCart={() => w.update(item.id, { status: item.status === 'cart' ? 'wish' : 'cart' })}
      onImageError={item.image_path ? () => w.repairImage(item.image_path!) : undefined}
    />
  )

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <div className="backdrop" aria-hidden />
      <TopBar view={view} onNav={go} cartCount={cartItems.length} dark={dark} onTheme={toggle} />

      <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-3 pt-6 sm:px-6 sm:pt-8">
        <Notice localReason={w.localReason} lookupOff={w.lookupOff} />

        <AnimatePresence mode="wait" initial={false}>
          {view === 'list' && (
            <motion.div key="list" {...page} className="flex flex-col gap-6">
              <Hero
                links={[
                  { label: 'Live prices', onClick: refreshAll },
                  { label: 'Photo search', onClick: () => go('add') },
                  { label: 'Cart total', onClick: () => go('cart') },
                ]}
                title={<>Want it, price it,<br className="hidden sm:block" /> buy it for less.</>}
                sub="Snap it or type it rough. Your wishlist checks Indian stores for the lowest price and keeps a running total."
              >
                <button onClick={() => go('add')} className="btn-cream inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium">
                  <Camera size={17} strokeWidth={1.75} /> Add items
                </button>
                <button onClick={() => go('cart')} className="btn-ghost inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium">
                  <ShoppingBag size={17} strokeWidth={1.75} /> Open cart{cartItems.length ? ` · ${cartItems.length}` : ''}
                </button>
              </Hero>

              <EstimateCard all={totals} cart={cartTotals} bought={boughtTotal} onRefresh={refreshAll} refreshing={refreshing} canRefresh={w.mode === 'cloud' && !w.lookupOff} />

              <section aria-label="Your items" className="flex flex-col gap-4 pt-4">
                <div className="flex items-end justify-between gap-4 px-1">
                  <div>
                    <h2 className="text-[24px] leading-8 font-semibold tracking-[-0.02em] sm:text-[28px]">Your list</h2>
                    <p className="mt-0.5 text-[14px] text-ink-3">
                      {w.items.length === 0 ? 'Everything you add shows up here' : `${counts.wish} wanted · ${counts.cart} in cart · ${counts.bought} bought`}
                    </p>
                  </div>
                </div>
                <FilterBar filters={filters} onChange={setFilters} categories={categories} counts={counts} />
                {w.loading ? (
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                    {Array.from({ length: 4 }, (_, i) => (
                      <div key={i} className="surface aspect-[3/4] animate-pulse rounded-[22px] opacity-60" />
                    ))}
                  </div>
                ) : visible.length === 0 ? (
                  <Empty hasItems={w.items.length > 0} onReset={() => setFilters({ ...DEFAULT_FILTERS, sort: filters.sort })} onAdd={() => go('add')} />
                ) : (
                  <motion.div layout className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {visible.map(card)}
                    </AnimatePresence>
                  </motion.div>
                )}
              </section>
            </motion.div>
          )}

          {view === 'add' && (
            <motion.div key="add" {...page} className="flex flex-col gap-8">
              <Hero
                title={<>Add what you<br className="hidden sm:block" /> want to buy.</>}
                sub="Take a photo, pick one from your gallery or type it rough. Each item gets a clean name and today's lowest price from Indian stores."
              />
              <div className="mx-auto w-full max-w-2xl">
                <Composer onAdd={w.add} disabled={!w.repo} />
              </div>

              {recent.length > 0 && (
                <section aria-label="Recently added" className="flex flex-col gap-4">
                  <div className="flex items-baseline justify-between px-1">
                    <h2 className="text-[18px] font-semibold">Recently added</h2>
                    <button onClick={() => go('list')} className="inline-flex items-center gap-1 text-[14px] font-medium text-ink-2 hover:text-ink">
                      See all {w.items.length} <ArrowRight size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                  <motion.div layout className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {recent.map(card)}
                    </AnimatePresence>
                  </motion.div>
                </section>
              )}
            </motion.div>
          )}

          {view === 'cart' && (
            <motion.div key="cart" {...page}>
              <CartPage items={cartItems} images={w.images} onImageError={w.repairImage} onUpdate={w.update} onOpen={setOpenId} onBrowse={() => go('list')} />
            </motion.div>
          )}

          {view === 'developer' && (
            <motion.div key="developer" {...page}>
              <Developer onBack={() => go(lastView.current)} backLabel={BACK_LABEL[lastView.current]} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer itemCount={w.items.length} onDeveloperPage={view === 'developer'} />

      <ItemSheet
        item={openItem}
        image={openItem?.image_path ? w.images[openItem.image_path] : undefined}
        onImageError={openItem?.image_path ? () => w.repairImage(openItem.image_path!) : undefined}
        busy={openItem ? w.busy.has(openItem.id) : false}
        lookupOff={w.mode === 'local' ? 'Live prices need Supabase sign-in' : w.lookupOff}
        loadHistory={loadHistory}
        onClose={() => setOpenId(null)}
        onUpdate={w.update}
        onRefresh={(it) => w.lookup(it, { keepName: true })}
        onDelete={w.remove}
      />
      <Toasts toasts={w.toasts} />
    </div>
  )
}

function Notice({ localReason, lookupOff }: { localReason: string | null; lookupOff: string | null }) {
  return (
    <AnimatePresence>
      {(localReason || lookupOff) && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
          <div className="toolbar flex items-start gap-3 rounded-[18px] px-4 py-3 text-[13px] text-ink-2">
            {localReason ? <CloudOff size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" /> : <KeyRound size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" />}
            <p>
              {localReason ? (
                <>
                  Saving on this device only. {localReason}: turn on <span className="text-ink">Authentication → Sign In / Providers → Anonymous</span> in Supabase and press Save
                </>
              ) : (
                <>
                  Live prices are off. {lookupOff}. Add <span className="font-medium text-ink">GEMINI_API_KEY</span> and <span className="font-medium text-ink">SERPAPI_KEY</span> under Supabase → Edge Functions → Secrets
                </>
              )}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Empty({ hasItems, onReset, onAdd }: { hasItems: boolean; onReset: () => void; onAdd: () => void }) {
  return (
    <div className="surface relative grid place-items-center overflow-hidden rounded-[28px] px-6 py-16 text-center sm:py-20">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_0%,rgb(139_92_246/0.12),transparent_70%)]" />
      {hasItems ? (
        <div className="relative flex flex-col items-center">
          <p className="text-[17px] font-medium text-ink">Nothing matches these filters</p>
          <p className="mt-1 text-[14px] text-ink-3">Try another word or clear the filters</p>
          <button onClick={onReset} className="btn-primary mt-5 h-11 rounded-full px-6 text-[14px] font-medium">
            Show everything
          </button>
        </div>
      ) : (
        <div className="relative flex flex-col items-center">
          <div className="mb-5 grid h-16 w-16 place-items-center rounded-full bg-violet/10 ring-1 ring-violet/20">
            <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
              <path d="M9 10.5h9.6a1.5 1.5 0 0 1 1.06.44l3.4 3.4a1.5 1.5 0 0 1 0 2.12l-5.6 5.6a1.5 1.5 0 0 1-2.12 0l-6.78-6.78A1.5 1.5 0 0 1 8.12 14V11.4c0-.5.4-.9.88-.9Z" fill="none" stroke="currentColor" strokeWidth="1.4" className="text-accent-text" />
              <circle cx="12.5" cy="13.9" r="1.5" fill="#8B5CF6" />
            </svg>
          </div>
          <p className="text-[20px] font-semibold tracking-[-0.01em] text-ink">Your list is empty</p>
          <p className="mt-2 max-w-80 text-[14px] leading-6 text-ink-3">Add a photo or type something like "sony wh-1000xm5 24k". We'll find today's lowest price.</p>
          <button onClick={onAdd} className="btn-primary mt-6 inline-flex h-11 items-center gap-2 rounded-full px-6 text-[14px] font-medium">
            Add your first item
          </button>
        </div>
      )}
    </div>
  )
}

const BACK_LABEL = { list: 'Back to your list', add: 'Back to Add items', cart: 'Back to your cart' } as const

function Footer({ itemCount, onDeveloperPage }: { itemCount: number; onDeveloperPage: boolean }) {
  // On the developer page the footer leads back into the app; everywhere else it introduces the developer.
  const appLinks = [
    { href: '#/', label: 'Wishlist' },
    { href: '#/add', label: 'Add items' },
    { href: '#/cart', label: 'Cart' },
  ]
  const devLinks = [{ href: DEV.github, label: 'GitHub', github: true }, ...DEV.projects.map((p) => ({ href: p.href, label: p.name, github: false }))]
  return (
    <footer className="footer-band mt-20 pt-28 pb-32 md:pb-10">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-10 px-6">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-md">
            <div className="flex items-center gap-2.5">
              <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
                <rect width="32" height="32" rx="8" fill="#E8DCC4" />
                <path d="M9 10.5h9.6a1.5 1.5 0 0 1 1.06.44l3.4 3.4a1.5 1.5 0 0 1 0 2.12l-5.6 5.6a1.5 1.5 0 0 1-2.12 0l-6.78-6.78A1.5 1.5 0 0 1 8.12 14V11.4c0-.5.4-.9.88-.9Z" fill="#1F3D2B" />
                <circle cx="12.5" cy="13.9" r="1.4" fill="#8B5CF6" />
              </svg>
              <span className="font-display text-[19px] font-semibold">Wishlist</span>
            </div>
            <p className="mt-4 font-display text-[26px] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[32px]">
              Want it, price it,
              <br />
              buy it for less.
            </p>
            <p className="mt-3 text-[14px] leading-6 text-sand/65">
              {itemCount > 0 ? `${itemCount} ${itemCount === 1 ? 'thing' : 'things'} on your list. Prices are checked again whenever you refresh.` : 'Snap a photo or type it rough to start your list.'}
            </p>
          </div>

          <div className="flex flex-col items-start gap-5 md:items-end">
            {onDeveloperPage ? (
              <>
                <a href="#/add" className="btn-cream inline-flex h-11 items-center rounded-full px-6 text-[15px] font-medium">
                  Add something new
                </a>
                <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-sand/70 md:justify-end">
                  {appLinks.map((l) => (
                    <a key={l.href} href={l.href} className="transition-colors duration-150 hover:text-sand">
                      {l.label}
                    </a>
                  ))}
                </nav>
              </>
            ) : (
              <>
                <a href="#/developer" className="btn-cream inline-flex h-11 items-center rounded-full px-6 text-[15px] font-medium">
                  Meet the developer
                </a>
                <nav aria-label="Developer's work" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-sand/70 md:justify-end">
                  {devLinks.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 transition-colors duration-150 hover:text-sand">
                      {l.github && <GithubMark size={14} />}
                      {l.label}
                    </a>
                  ))}
                </nav>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 border-t border-sand/10 pt-6 text-[13px] text-sand/50 sm:flex-row sm:justify-between">
          <p>Prices from Google Shopping and Google Lens, India</p>
          <p>Saved privately in this browser</p>
        </div>
      </div>
    </footer>
  )
}
