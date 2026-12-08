import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, ImagePlus, X, CornerDownLeft } from 'lucide-react'
import { parseNotes } from '../lib/parse'
import { formatINR } from '../lib/format'
import type { Draft } from '../hooks/useWishlist'
import { CameraDialog } from './CameraDialog'
import { isImageFile, toDisplayable } from '../lib/image'

type Photo = { id: string; file: Blob; url: string }

/** Pairs typed lines with photos in order; leftovers become their own items. */
export function buildDrafts(text: string, files: Blob[]): Draft[] {
  const lines = parseNotes(text)
  const n = Math.max(lines.length, files.length)
  if (lines.length === 1 && files.length > 1) {
    return files.map((file) => ({ parsed: lines[0], file }))
  }
  return Array.from({ length: n }, (_, i) => ({ parsed: lines[i], file: files[i] }))
}

const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

export function Composer({ onAdd, disabled }: { onAdd: (d: Draft[]) => Promise<void> | void; disabled?: boolean }) {
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [camOpen, setCamOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [preparing, setPreparing] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const urls = useRef(new Set<string>())
  const gallery = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  const parsed = useMemo(() => parseNotes(text), [text])
  const count = Math.max(parsed.length, photos.length) && buildDrafts(text, photos.map((p) => p.file)).length

  // Free preview URLs only when the composer goes away; earlier this ran on every change and blanked older previews.
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [text])

  const addFiles = (files: Iterable<Blob>) => {
    const next = [...files].filter(isImageFile).slice(0, 12)
    setError(null)
    setPreparing((n) => n + next.length)
    for (const raw of next) {
      // iPhone HEIC photos are converted to JPEG here so the preview, the card and the cart can all show them.
      toDisplayable(raw)
        .then((file) => {
          const url = URL.createObjectURL(file)
          urls.current.add(url)
          setPhotos((p) => [...p, { id: crypto.randomUUID(), file, url }])
        })
        .catch(() => setError('One photo could not be read. Try a JPEG or PNG'))
        .finally(() => setPreparing((n) => n - 1))
    }
  }

  const removePhoto = (ph: Photo) => {
    URL.revokeObjectURL(ph.url)
    urls.current.delete(ph.url)
    setPhotos((ps) => ps.filter((x) => x.id !== ph.id))
  }

  const submit = async () => {
    if (!count || disabled || preparing) return
    const drafts = buildDrafts(text, photos.map((p) => p.file))
    setText('')
    setPhotos([])
    await onAdd(drafts)
  }

  return (
    <section
      className={`surface relative rounded-[24px] p-2.5 transition-[border-color,box-shadow] duration-150 ${dragging ? 'border-violet! ring-4 ring-violet/15' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        addFiles(e.dataTransfer.files)
      }}
      aria-label="Add items"
    >
      <label htmlFor="composer" className="sr-only">
        What do you want to buy
      </label>
      <textarea
        id="composer"
        ref={area}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const imgs = [...e.clipboardData.files].filter(isImageFile)
          if (imgs.length) addFiles(imgs)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            submit()
          }
        }}
        rows={2}
        placeholder="What do you want to buy?"
        className="block w-full resize-none bg-transparent px-3 pt-3 pb-2 text-[16px] leading-6 text-ink placeholder:text-ink-3 focus:outline-none"
      />

      <AnimatePresence initial={false}>
        {(parsed.length > 0 || photos.length > 0 || preparing > 0 || error) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="scroll-x flex gap-2 overflow-x-auto px-3 pb-2">
              {photos.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[16px] bg-raised shadow-[0_6px_16px_-8px_rgb(31_61_43/0.5)] ring-1 ring-line"
                >
                  <img src={p.url} alt="" className="h-full w-full object-cover" />
                  <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[16px] ring-1 ring-white/30 ring-inset" />
                  <button
                    type="button"
                    onClick={() => removePhoto(p)}
                    className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
                    aria-label="Remove photo"
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                </motion.div>
              ))}
              {Array.from({ length: preparing }, (_, i) => (
                <div key={`prep-${i}`} className="grid h-20 w-20 shrink-0 animate-pulse place-items-center rounded-[16px] bg-raised text-center text-[11px] leading-4 text-ink-3 ring-1 ring-line">
                  Preparing
                  <br />
                  photo
                </div>
              ))}
              {parsed.map((p, i) => (
                <div key={i} className="flex h-20 shrink-0 flex-col justify-center rounded-[16px] bg-raised px-3.5">
                  <span className="max-w-48 truncate text-[13px] text-ink">{p.name}</span>
                  <span className="font-mono text-[12px] text-ink-3 num">
                    {p.price ? formatINR(p.price) : 'price from market'}
                    {p.quantity > 1 ? ` × ${p.quantity}` : ''}
                  </span>
                </div>
              ))}
            </div>
            {error && <p className="px-3 pb-2 text-[13px] text-bad">{error}</p>}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-1 px-1 pb-1">
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <input
          ref={gallery}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          data-testid="gallery-input"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <ToolButton
          label="Camera"
          onClick={() => (isTouch() || !navigator.mediaDevices?.getUserMedia ? camera.current?.click() : setCamOpen(true))}
        >
          <Camera size={18} strokeWidth={1.5} />
        </ToolButton>
        <ToolButton label="Gallery" onClick={() => gallery.current?.click()}>
          <ImagePlus size={18} strokeWidth={1.5} />
        </ToolButton>
        <span className="ml-2 hidden truncate font-mono text-[12px] text-ink-3 xl:inline">
          {dragging ? 'Drop photos to add them' : 'Paste or drop photos too'}
        </span>
        <button
          type="button"
          onClick={submit}
          disabled={!count || disabled || preparing > 0}
          className="ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-full whitespace-nowrap btn-primary px-4 text-[15px] font-medium transition-[transform,background-color,opacity] duration-150 active:scale-[0.98] disabled:opacity-35"
        >
          {count > 1 ? `Add ${count} items` : 'Add to list'}
          <kbd className="hidden rounded-[4px] bg-white/15 px-1.5 py-0.5 font-mono text-[11px] sm:inline-flex sm:items-center sm:gap-0.5">
            Ctrl <CornerDownLeft size={10} strokeWidth={2} />
          </kbd>
        </button>
      </div>

      <CameraDialog open={camOpen} onClose={() => setCamOpen(false)} onCapture={(b) => addFiles([b])} />
    </section>
  )
}

function ToolButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3 text-[14px] text-ink-2 transition-colors duration-150 hover:bg-raised hover:text-ink"
    >
      {children}
      <span className="hidden sm:inline">{label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </button>
  )
}
