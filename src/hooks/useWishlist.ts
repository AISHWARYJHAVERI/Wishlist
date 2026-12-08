import { useCallback, useEffect, useRef, useState } from 'react'
import type { Item, LookupResult } from '../types'
import { CATEGORIES } from '../types'
import { CloudRepo, LocalRepo, LookupUnavailable, migrateLocal, type Repo } from '../lib/repo'
import { ensureSession } from '../lib/supabase'
import { compressImage, looksHeic } from '../lib/image'
import type { Parsed } from '../lib/parse'

export type Draft = { parsed?: Parsed; file?: Blob }
export type Toast = { id: number; text: string; tone: 'info' | 'error' }

export function useWishlist(injected?: Repo) {
  const [repo, setRepo] = useState<Repo | null>(injected ?? null)
  const [localReason, setLocalReason] = useState<string | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [images, setImages] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [lookupOff, setLookupOff] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = ++toastId.current
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  const markBusy = (id: string, on: boolean) =>
    setBusy((s) => {
      const n = new Set(s)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })

  const loadImages = useCallback(async (r: Repo, list: Item[]) => {
    const paths = list.map((i) => i.image_path).filter((p): p is string => !!p)
    if (!paths.length) return
    try {
      const urls = await r.imageUrls(paths)
      setImages((m) => ({ ...m, ...urls }))
    } catch {
      /* thumbnails are optional */
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let r = injected
      if (!r) {
        const s = await ensureSession()
        if (s.mode === 'cloud') {
          const cloud = new CloudRepo(s.userId)
          r = cloud
          try {
            const moved = await migrateLocal(cloud)
            if (moved) toast(`Moved ${moved} saved ${moved === 1 ? 'item' : 'items'} from this device to your list`)
          } catch {
            /* try again next visit */
          }
        } else {
          r = new LocalRepo()
          setLocalReason(s.reason)
        }
      }
      if (cancelled) return
      setRepo(r)
      try {
        const list = await r.list()
        if (cancelled) return
        setItems(list)
        loadImages(r, list)
      } catch (e) {
        toast(`Could not load your list: ${(e as Error).message}`, 'error')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [injected, loadImages, toast])

  const patchLocal = (id: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))

  const applyLookup = useCallback(
    async (r: Repo, item: Item, res: LookupResult, keepName: boolean) => {
      const p = res.product
      const category = CATEGORIES.includes(p.category as (typeof CATEGORIES)[number]) ? p.category! : item.category
      const patch: Partial<Item> = {
        name: keepName || !p.name ? item.name : p.name,
        brand: p.brand ?? item.brand,
        category,
        description: p.description ?? item.description,
        specs: p.specs?.length ? p.specs : item.specs,
        my_price: item.my_price ?? p.price ?? null,
        offers: res.offers,
      }
      if (res.stats) {
        Object.assign(patch, {
          live_low: res.stats.low,
          live_high: res.stats.high,
          live_avg: res.stats.avg,
          live_checked_at: res.stats.checkedAt,
        })
      } else {
        patch.live_checked_at = new Date().toISOString()
      }
      const saved = await r.update(item.id, patch)
      setItems((list) => list.map((i) => (i.id === item.id ? saved : i)))
      if (res.stats) {
        await r.addHistory(item.id, {
          low: res.stats.low,
          avg: res.stats.avg,
          high: res.stats.high,
          offer_count: res.stats.count,
        })
      }
      return saved
    },
    [],
  )

  const lookup = useCallback(
    async (item: Item, opts: { keepName?: boolean } = {}) => {
      if (!repo) return
      markBusy(item.id, true)
      try {
        const res = await repo.lookup({
          raw: item.raw_input ?? item.name,
          name: opts.keepName ? item.name : undefined,
          imagePath: item.image_path?.startsWith('data:') ? null : item.image_path,
        })
        await applyLookup(repo, item, res, !!opts.keepName)
        if (!res.stats) toast(`No live listings found for ${item.name}`)
        setLookupOff(null)
      } catch (e) {
        if (e instanceof LookupUnavailable) setLookupOff(e.message)
        else toast(`Price check failed: ${(e as Error).message}`, 'error')
      } finally {
        markBusy(item.id, false)
      }
    },
    [repo, applyLookup, toast],
  )

  // Photos saved before HEIC conversion existed fail to load outside Safari: convert once, re-save as JPEG, show it.
  const repairing = useRef(new Set<string>())
  const repairImage = useCallback(
    async (path: string) => {
      const url = images[path]
      if (!repo || !url || url.startsWith('blob:') || repairing.current.has(path)) return
      repairing.current.add(path)
      try {
        const blob = await (await fetch(url)).blob()
        if (!(await looksHeic(blob))) return
        const jpg = await compressImage(blob)
        setImages((m) => ({ ...m, [path]: URL.createObjectURL(jpg) }))
        if (repo.mode === 'cloud') await repo.replaceImage?.(path, jpg)
      } catch {
        /* leave the placeholder */
      }
    },
    [repo, images],
  )

  const add = useCallback(
    async (drafts: Draft[]) => {
      if (!repo || !drafts.length) return
      const created: Item[] = []
      for (const d of drafts) {
        try {
          let image_path: string | null = null
          if (d.file) {
            image_path = await repo.uploadImage(d.file)
            if (repo.mode === 'cloud') {
              const urls = await repo.imageUrls([image_path])
              setImages((m) => ({ ...m, ...urls }))
            } else setImages((m) => ({ ...m, [image_path!]: image_path! }))
          }
          const item = await repo.create({
            name: d.parsed?.name ?? 'Looking at your photo',
            raw_input: d.parsed?.raw ?? null,
            my_price: d.parsed?.price ?? null,
            quantity: d.parsed?.quantity ?? 1,
            image_path,
          })
          created.push(item)
          setItems((list) => [item, ...list])
        } catch (e) {
          toast(`Could not add ${d.parsed?.name ?? 'photo'}: ${(e as Error).message}`, 'error')
        }
      }
      // Lookups run after every card is on screen, a few at a time.
      const queue = [...created]
      const worker = async () => {
        while (queue.length) await lookup(queue.shift()!)
      }
      await Promise.all([worker(), worker()])
    },
    [repo, lookup, toast],
  )

  const update = useCallback(
    async (id: string, patch: Partial<Item>) => {
      if (!repo) return
      const before = items.find((i) => i.id === id)
      patchLocal(id, patch)
      try {
        const saved = await repo.update(id, patch)
        patchLocal(id, saved)
      } catch (e) {
        if (before) patchLocal(id, before)
        toast(`Could not save: ${(e as Error).message}`, 'error')
      }
    },
    [repo, items, toast],
  )

  const remove = useCallback(
    async (id: string) => {
      if (!repo) return
      const before = items
      setItems((list) => list.filter((i) => i.id !== id))
      try {
        await repo.remove(id)
      } catch (e) {
        setItems(before)
        toast(`Could not delete: ${(e as Error).message}`, 'error')
      }
    },
    [repo, items, toast],
  )

  const refreshAll = useCallback(async () => {
    const targets = items.filter((i) => i.status !== 'bought')
    const queue = [...targets]
    const worker = async () => {
      while (queue.length) await lookup(queue.shift()!, { keepName: true })
    }
    await Promise.all([worker(), worker()])
  }, [items, lookup])

  return {
    repo,
    mode: repo?.mode ?? null,
    localReason,
    items,
    loading,
    images,
    repairImage,
    busy,
    lookupOff,
    toasts,
    toast,
    add,
    update,
    remove,
    lookup,
    refreshAll,
  }
}
