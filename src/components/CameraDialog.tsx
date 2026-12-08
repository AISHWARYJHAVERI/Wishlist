import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, SwitchCamera, X } from 'lucide-react'

/** Live camera for laptops and desktops. Phones use the native camera through the file input instead. */
export function CameraDialog({ open, onClose, onCapture }: { open: boolean; onClose: () => void; onCapture: (b: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let s: MediaStream | null = null
    let cancelled = false
    setError(null)
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 } }, audio: false })
      .then((m) => {
        if (cancelled) return m.getTracks().forEach((t) => t.stop())
        s = m
        setStream(m)
        if (video.current) video.current.srcObject = m
      })
      .catch((e: Error) => setError(e.name === 'NotAllowedError' ? 'Camera permission was declined' : 'No camera found'))
    return () => {
      cancelled = true
      s?.getTracks().forEach((t) => t.stop())
      setStream(null)
    }
  }, [open, facing])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const snap = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob((b) => {
      if (b) {
        onCapture(b)
        onClose()
      }
    }, 'image/jpeg', 0.9)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Take a photo"
        >
          <motion.div
            className="glass shadow-float w-full max-w-xl overflow-hidden rounded-[20px]"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between px-4">
              <p className="text-[15px] font-medium">Take a photo</p>
              <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-raised" aria-label="Close">
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>
            <div className="relative mx-4 aspect-[4/3] overflow-hidden rounded-[12px] bg-black">
              {error ? (
                <p className="absolute inset-0 grid place-items-center text-[14px] text-sand/80">{error}</p>
              ) : (
                <video ref={video} autoPlay playsInline muted className="h-full w-full object-cover" />
              )}
            </div>
            <div className="flex items-center justify-between gap-3 p-4">
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3 text-[14px] text-ink-2 transition-colors hover:bg-raised"
              >
                <SwitchCamera size={16} strokeWidth={1.5} /> Flip
              </button>
              <button
                type="button"
                onClick={snap}
                disabled={!stream}
                className="inline-flex h-11 items-center gap-2 rounded-full btn-primary px-5 text-[15px] font-medium transition-[transform,background-color] duration-150 active:scale-[0.98] disabled:opacity-40"
              >
                <Camera size={16} strokeWidth={1.5} /> Capture
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
