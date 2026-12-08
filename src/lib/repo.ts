import type { Item, LookupResult, PricePoint } from '../types'
import { supabase } from './supabase'
import { blobToDataUrl, compressImage } from './image'

export type NewItem = Partial<Omit<Item, 'id' | 'created_at' | 'updated_at'>> & { name: string }

export interface Repo {
  readonly mode: 'cloud' | 'local'
  list(): Promise<Item[]>
  create(item: NewItem): Promise<Item>
  update(id: string, patch: Partial<Item>): Promise<Item>
  remove(id: string): Promise<void>
  uploadImage(file: Blob): Promise<string>
  imageUrls(paths: string[]): Promise<Record<string, string>>
  /** Overwrites a stored photo, used to swap old HEIC uploads for JPEG. */
  replaceImage?(path: string, file: Blob): Promise<void>
  lookup(input: { raw?: string; name?: string; imagePath?: string | null }): Promise<LookupResult>
  history(itemId: string): Promise<PricePoint[]>
  addHistory(itemId: string, p: Omit<PricePoint, 'checked_at'> & { offer_count: number }): Promise<void>
}

const now = () => new Date().toISOString()

function normalize(row: Record<string, unknown>): Item {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return {
    ...(row as unknown as Item),
    my_price: num(row.my_price),
    live_low: num(row.live_low),
    live_high: num(row.live_high),
    live_avg: num(row.live_avg),
    specs: Array.isArray(row.specs) ? (row.specs as string[]) : [],
    offers: Array.isArray(row.offers) ? (row.offers as Item['offers']) : [],
  }
}

export class LookupUnavailable extends Error {}

export class CloudRepo implements Repo {
  readonly mode = 'cloud' as const
  private userId: string
  constructor(userId: string) {
    this.userId = userId
  }

  private get db() {
    if (!supabase) throw new Error('Supabase not configured')
    return supabase
  }

  async list() {
    const { data, error } = await this.db.from('items').select('*').order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map(normalize)
  }

  async create(item: NewItem) {
    const { data, error } = await this.db.from('items').insert(item).select().single()
    if (error) throw error
    return normalize(data)
  }

  async update(id: string, patch: Partial<Item>) {
    const { id: _i, created_at: _c, updated_at: _u, ...rest } = patch
    const { data, error } = await this.db.from('items').update(rest).eq('id', id).select().single()
    if (error) throw error
    return normalize(data)
  }

  async remove(id: string) {
    const { data } = await this.db.from('items').select('image_path').eq('id', id).single()
    const { error } = await this.db.from('items').delete().eq('id', id)
    if (error) throw error
    if (data?.image_path) await this.db.storage.from('item-images').remove([data.image_path])
  }

  async uploadImage(file: Blob) {
    const small = await compressImage(file)
    const ext = small.type === 'image/png' ? 'png' : small.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${this.userId}/${crypto.randomUUID()}.${ext}`
    const { error } = await this.db.storage.from('item-images').upload(path, small, {
      contentType: small.type || 'image/jpeg',
      upsert: false,
    })
    if (error) throw error
    return path
  }

  async replaceImage(path: string, file: Blob) {
    const { error } = await this.db.storage.from('item-images').upload(path, file, { contentType: 'image/jpeg', upsert: true })
    if (error) throw error
  }

  async imageUrls(paths: string[]) {
    if (!paths.length) return {}
    const { data } = await this.db.storage.from('item-images').createSignedUrls(paths, 60 * 60 * 6)
    const out: Record<string, string> = {}
    for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
    return out
  }

  async lookup(input: { raw?: string; name?: string; imagePath?: string | null }) {
    const { data, error } = await this.db.functions.invoke<LookupResult>('price-lookup', {
      body: { raw: input.raw, name: input.name, imagePath: input.imagePath ?? undefined },
    })
    if (error) {
      const ctx = (error as { context?: Response }).context
      let body: { error?: string; message?: string } = {}
      try {
        body = ctx ? await ctx.json() : {}
      } catch {
        /* not json */
      }
      if (body.error === 'missing_keys') throw new LookupUnavailable(body.message ?? 'Price search keys are missing')
      throw new Error(body.message ?? body.error ?? error.message)
    }
    return data!
  }

  async history(itemId: string) {
    const { data, error } = await this.db
      .from('price_history')
      .select('low, avg, high, checked_at')
      .eq('item_id', itemId)
      .order('checked_at', { ascending: true })
      .limit(60)
    if (error) throw error
    return (data ?? []).map((r) => ({
      low: r.low === null ? null : Number(r.low),
      avg: r.avg === null ? null : Number(r.avg),
      high: r.high === null ? null : Number(r.high),
      checked_at: r.checked_at,
    }))
  }

  async addHistory(itemId: string, p: Omit<PricePoint, 'checked_at'> & { offer_count: number }) {
    await this.db.from('price_history').insert({ item_id: itemId, ...p })
  }
}

/** Moves items saved on this device into Supabase once sign-in works, then clears them locally. */
export async function migrateLocal(cloud: CloudRepo): Promise<number> {
  const local = new LocalRepo()
  const items = await local.list()
  let moved = 0
  for (const it of items.reverse()) {
    let image_path: string | null = null
    if (it.image_path?.startsWith('data:')) {
      try {
        image_path = await cloud.uploadImage(await (await fetch(it.image_path)).blob())
      } catch {
        /* keep the item without its photo */
      }
    }
    const { id: _id, created_at: _c, updated_at: _u, ...rest } = it
    await cloud.create({ ...rest, image_path })
    await local.remove(it.id)
    moved++
  }
  return moved
}

const KEY = 'wishlist.items.v1'
const HKEY = 'wishlist.history.v1'

/** Keeps everything in this browser when Supabase sign-in is not available. */
export class LocalRepo implements Repo {
  readonly mode = 'local' as const

  private read(): Item[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '[]')
    } catch {
      return []
    }
  }
  private write(items: Item[]) {
    localStorage.setItem(KEY, JSON.stringify(items))
  }

  async list() {
    return this.read().sort((a, b) => b.created_at.localeCompare(a.created_at))
  }

  async create(item: NewItem) {
    const full: Item = {
      raw_input: null,
      brand: null,
      category: 'Other',
      description: null,
      specs: [],
      image_path: null,
      my_price: null,
      quantity: 1,
      priority: 2,
      status: 'wish',
      live_low: null,
      live_high: null,
      live_avg: null,
      live_currency: 'INR',
      live_checked_at: null,
      offers: [],
      notes: null,
      ...item,
      id: crypto.randomUUID(),
      created_at: now(),
      updated_at: now(),
    }
    this.write([full, ...this.read()])
    return full
  }

  async update(id: string, patch: Partial<Item>) {
    const items = this.read()
    const i = items.findIndex((x) => x.id === id)
    if (i < 0) throw new Error('Item not found')
    items[i] = { ...items[i], ...patch, id, updated_at: now() }
    this.write(items)
    return items[i]
  }

  async remove(id: string) {
    this.write(this.read().filter((x) => x.id !== id))
  }

  async uploadImage(file: Blob) {
    return blobToDataUrl(await compressImage(file, 720, 0.72))
  }

  async imageUrls(paths: string[]) {
    return Object.fromEntries(paths.map((p) => [p, p]))
  }

  async lookup(_input?: { raw?: string; name?: string; imagePath?: string | null }): Promise<LookupResult> {
    throw new LookupUnavailable('Live prices need Supabase sign-in')
  }

  async history(itemId: string) {
    const all = JSON.parse(localStorage.getItem(HKEY) ?? '{}') as Record<string, PricePoint[]>
    return all[itemId] ?? []
  }

  async addHistory(itemId: string, p: Omit<PricePoint, 'checked_at'>) {
    const all = JSON.parse(localStorage.getItem(HKEY) ?? '{}') as Record<string, PricePoint[]>
    all[itemId] = [...(all[itemId] ?? []), { low: p.low, avg: p.avg, high: p.high, checked_at: now() }]
    localStorage.setItem(HKEY, JSON.stringify(all))
  }
}
