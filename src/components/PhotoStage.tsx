import { useState } from 'react'
import { ImageOff } from 'lucide-react'

/**
 * Shows a user's own photo filling the whole frame (cropped to fit, centred), with a soft shade
 * at the top so labels stay readable over bright photos.
 */
export function PhotoStage({ src, onError, className = '', shade = true }: { src: string; onError?: () => void; className?: string; shade?: boolean }) {
  // Tracked per src so a repaired photo (new URL) gets another try.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (failedSrc === src)
    return (
      <div className={`grid h-full w-full place-items-center text-ink-3 ${className}`}>
        <span className="flex flex-col items-center gap-1.5 text-[12px]">
          <ImageOff size={22} strokeWidth={1.25} /> Photo is loading
        </span>
      </div>
    )
  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => {
          setFailedSrc(src)
          onError?.()
        }}
        className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.05]"
      />
      {shade && <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/10" aria-hidden />}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-black/5 ring-inset" aria-hidden />
    </div>
  )
}
