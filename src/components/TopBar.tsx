import { motion } from 'motion/react'
import { LayoutGrid, Moon, Plus, ShoppingBag, Sun, UserRound } from 'lucide-react'
import type { View } from '../hooks/useView'

const TABS: { key: View; label: string; icon: typeof Plus }[] = [
  { key: 'list', label: 'Wishlist', icon: LayoutGrid },
  { key: 'add', label: 'Add items', icon: Plus },
  { key: 'cart', label: 'Cart', icon: ShoppingBag },
]
// Phones never see the footer link behind the bottom bar, so the developer page gets its own tab there.
const MOBILE_TABS = [...TABS, { key: 'developer' as View, label: 'Developer', icon: UserRound }]

type Props = { view: View; onNav: (v: View) => void; cartCount: number; dark: boolean; onTheme: () => void }

/** Frosted bar over the forest hero with a pill nav in the middle; on phones the tabs move to a frosted bar at the bottom. */
export function TopBar({ view, onNav, cartCount, dark, onTheme }: Props) {
  return (
    <>
      <header className="header-glass sticky top-0 z-30 pt-[env(safe-area-inset-top)] text-sand">
        <div className="relative mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-4 sm:px-6">
          <a href="#/" onClick={() => onNav('list')} className="flex items-center gap-2.5" aria-label="Wishlist home">
            <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden>
              <rect width="32" height="32" rx="8" fill="#E8DCC4" />
              <path d="M9 10.5h9.6a1.5 1.5 0 0 1 1.06.44l3.4 3.4a1.5 1.5 0 0 1 0 2.12l-5.6 5.6a1.5 1.5 0 0 1-2.12 0l-6.78-6.78A1.5 1.5 0 0 1 8.12 14V11.4c0-.5.4-.9.88-.9Z" fill="#1F3D2B" />
              <circle cx="12.5" cy="13.9" r="1.4" fill="#8B5CF6" />
            </svg>
            <span className="font-display text-[18px] font-semibold">Wishlist</span>
          </a>

          <nav className="nav-pill absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full p-1 md:flex" aria-label="Main">
            {TABS.map((t) => {
              const on = view === t.key
              return (
                <button
                  key={t.key}
                  onClick={() => onNav(t.key)}
                  aria-current={on ? 'page' : undefined}
                  className={`relative inline-flex h-9 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors duration-150 ${on ? 'text-sand' : 'text-sand/70 hover:text-sand'}`}
                >
                  {on && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-sand/15 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]" transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />}
                  <t.icon size={16} strokeWidth={1.75} className="relative" />
                  <span className="relative">{t.label}</span>
                  {t.key === 'cart' && cartCount > 0 && <CountBadge n={cartCount} />}
                </button>
              )
            })}
          </nav>

          <button
            onClick={onTheme}
            className="ml-auto grid h-10 w-10 place-items-center rounded-full border border-sand/20 text-sand/80 transition-colors hover:bg-sand/10 hover:text-sand"
            aria-label={dark ? 'Light theme' : 'Dark theme'}
          >
            {dark ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
          </button>
        </div>
      </header>

      <nav
        className="glass fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 grid grid-cols-4 rounded-[18px] p-1.5 shadow-float md:hidden"
        aria-label="Main"
      >
        {MOBILE_TABS.map((t) => {
          const on = view === t.key
          return (
            <button
              key={t.key}
              onClick={() => onNav(t.key)}
              aria-current={on ? 'page' : undefined}
              className={`relative flex h-14 flex-col items-center justify-center gap-1 rounded-[13px] text-[12px] font-medium transition-colors duration-150 ${on ? 'text-sand dark:text-forest' : 'text-ink-2'}`}
            >
              {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-[13px] bg-forest dark:bg-sand" transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />}
              <span className="relative">
                <t.icon size={20} strokeWidth={1.75} />
                {t.key === 'cart' && cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-3 min-w-4 rounded-full bg-violet px-1 text-center text-[10px] leading-4 text-white num">{cartCount}</span>
                )}
              </span>
              <span className="relative">{t.key === 'add' ? 'Add' : t.label}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}

function CountBadge({ n }: { n: number }) {
  return (
    <motion.span
      key={n}
      initial={{ y: -4, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="relative min-w-5 rounded-md bg-violet px-1.5 text-center text-[12px] leading-5 text-white num"
    >
      {n}
    </motion.span>
  )
}
