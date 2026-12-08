const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'])

/** Windows often gives iPhone .heic files an empty MIME type, so the extension counts too. */
export function isImageFile(f: Blob): boolean {
  return f.type.startsWith('image/') || ('name' in f && IMAGE_EXT.test((f as File).name))
}

/** True for HEIC/HEIF photos (the iPhone default), which most browsers cannot show. */
export async function looksHeic(blob: Blob): Promise<boolean> {
  if (/hei[cf]/i.test(blob.type)) return true
  if ('name' in blob && /\.hei[cf]$/i.test((blob as File).name)) return true
  try {
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer())
    const tag = String.fromCharCode(...head.slice(4, 8))
    const brand = String.fromCharCode(...head.slice(8, 12))
    return tag === 'ftyp' && HEIC_BRANDS.has(brand)
  } catch {
    return false
  }
}

async function decodeHeic(blob: Blob): Promise<Blob> {
  // Safari can decode HEIC natively; everyone else loads the converter on demand.
  try {
    const bmp = await createImageBitmap(blob)
    const out = await drawToJpeg(bmp, 1, 0.9)
    if (out) return out
  } catch {
    /* fall through to the wasm decoder */
  }
  const { heicTo } = await import('heic-to')
  return heicTo({ blob, type: 'image/jpeg', quality: 0.9 })
}

async function drawToJpeg(bmp: ImageBitmap, scale: number, quality: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close?.()
  return new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality))
}

/** Turns any photo into something every browser can display (HEIC becomes JPEG). */
export async function toDisplayable(file: Blob): Promise<Blob> {
  if (!(await looksHeic(file))) return file
  return decodeHeic(file)
}

/** Downscales a photo to a JPEG so uploads stay small and every browser can show it. */
export async function compressImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<Blob> {
  const src = await toDisplayable(file)
  if (typeof createImageBitmap !== 'function') return src
  try {
    const bmp = await createImageBitmap(src)
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
    const blob = await drawToJpeg(bmp, scale, quality)
    if (!blob) return src
    // Keep the original only when it is already a web format and smaller.
    const webSafe = /^image\/(jpeg|png|webp)$/.test(src.type)
    return webSafe && src.size <= blob.size ? src : blob
  } catch {
    return src
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
