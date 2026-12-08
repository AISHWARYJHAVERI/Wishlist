import type { ReactNode } from 'react'
import { motion } from 'motion/react'

type Link = { label: string; onClick: () => void }

/** Centred headline on the forest-night backdrop: small arrow links, big title, one line, pill actions. */
export function Hero({ links, title, sub, children }: { links?: Link[]; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto flex max-w-3xl flex-col items-center px-2 pt-4 pb-2 text-center text-sand sm:pt-10"
    >
      {links && (
        <nav aria-label="Shortcuts" className="mb-6 flex flex-wrap justify-center gap-x-8 gap-y-2 text-[13px] text-sand/70">
          {links.map((l) => (
            <button key={l.label} type="button" onClick={l.onClick} className="transition-colors duration-150 hover:text-sand">
              <span aria-hidden>→ </span>
              {l.label}
            </button>
          ))}
        </nav>
      )}
      <h1 className="text-[38px] leading-[1.06] font-semibold tracking-[-0.03em] text-balance sm:text-[60px] lg:text-[68px]">{title}</h1>
      {sub && <p className="mt-5 max-w-xl text-[15px] leading-6 text-pretty text-sand/75 sm:text-[17px] sm:leading-7">{sub}</p>}
      {children && <div className="mt-7 flex flex-wrap justify-center gap-3">{children}</div>}
    </motion.section>
  )
}
