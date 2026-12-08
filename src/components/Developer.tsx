import { motion } from 'motion/react'
import { ArrowLeft, ArrowUpRight, Mail, Phone } from 'lucide-react'

export const DEV = {
  name: 'Aishwary Jhaveri',
  role: 'Full-stack developer',
  bio: 'I build web apps end to end with React, Node.js, Express and MongoDB, and work on data science in Python. I designed and built this Wishlist, from photo recognition to live prices.',
  phone: '+91 81606 82897',
  phoneHref: 'tel:+918160682897',
  email: 'aishwaryzaveri@gmail.com',
  github: 'https://github.com/AISHWARYJHAVERI',
  projects: [
    { name: 'QR App', note: 'QR generation and scanning, React + Express + MongoDB', href: 'https://github.com/AISHWARYJHAVERI/QR-App' },
    { name: 'AI Crop Recommendation', note: 'Hackathon project', href: 'https://github.com/AISHWARYJHAVERI/AI-Based-Crop-Recommendation-Hackathon' },
  ],
}

export function GithubMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.7 5.38-5.27 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  )
}

export function Developer({ onBack, backLabel = 'Back' }: { onBack: () => void; backLabel?: string }) {
  const contacts = [
    { href: DEV.phoneHref, label: DEV.phone, icon: <Phone size={16} strokeWidth={1.75} /> },
    { href: `mailto:${DEV.email}`, label: DEV.email, icon: <Mail size={16} strokeWidth={1.75} /> },
    { href: DEV.github, label: 'GitHub', icon: <GithubMark />, external: true },
  ]
  return (
    <section aria-labelledby="dev-title" className="w-full pt-2">
      <button
        type="button"
        onClick={onBack}
        className="nav-pill mb-4 inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium text-sand transition-[transform,background-color] duration-150 hover:-translate-x-0.5 hover:bg-sand/10"
      >
        <ArrowLeft size={16} strokeWidth={1.75} /> {backLabel}
      </button>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="lavender-card relative overflow-hidden rounded-[28px] p-6 sm:p-10"
      >
        <div className="relative grid gap-8 md:grid-cols-[auto_1fr] md:items-start md:gap-10">
          <div className="lavender-avatar grid h-24 w-24 place-items-center rounded-[26px] font-display text-[34px] font-semibold text-white sm:h-28 sm:w-28">
            AJ
          </div>

          <div className="min-w-0">
            <p className="text-[13px] font-medium text-violet-ink dark:text-[#cbb8ff]">Meet the developer</p>
            <h2 id="dev-title" className="mt-1 font-display text-[30px] leading-tight font-semibold tracking-[-0.02em] text-ink sm:text-[36px]">
              {DEV.name}
            </h2>
            <p className="mt-0.5 text-[15px] text-ink-2">{DEV.role}</p>
            <p className="mt-4 max-w-2xl text-[15px] leading-7 text-ink-2">{DEV.bio}</p>

            <div className="mt-6 flex flex-wrap gap-2.5">
              {contacts.map((c) => (
                <a
                  key={c.href}
                  href={c.href}
                  {...(c.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="lavender-chip inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-medium text-ink transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <span className="text-violet-ink dark:text-[#cbb8ff]">{c.icon}</span>
                  {c.label}
                  {c.external && <ArrowUpRight size={14} strokeWidth={1.75} className="text-ink-3" />}
                </a>
              ))}
            </div>

            <div className="mt-8 border-t border-violet/15 pt-6">
              <p className="text-[13px] text-ink-3">Other things I've built</p>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {DEV.projects.map((p) => (
                  <li key={p.name}>
                    <a href={p.href} target="_blank" rel="noopener noreferrer" className="lavender-chip block h-full rounded-[16px] px-4 py-3 transition-transform duration-150 hover:-translate-y-0.5">
                      <p className="flex items-center gap-1 text-[14px] font-semibold text-ink">
                        {p.name} <ArrowUpRight size={13} strokeWidth={1.75} className="text-ink-3" />
                      </p>
                      <p className="mt-0.5 text-[12px] leading-5 text-ink-3">{p.note}</p>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  )
}
