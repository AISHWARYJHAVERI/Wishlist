export type Status = 'wish' | 'cart' | 'bought'

export type Offer = {
  title: string
  source: string
  price: number
  link?: string
  thumbnail?: string
  rating?: number
  delivery?: string
  via: 'shopping' | 'lens' | 'gemini' | 'amazon'
}

export type Item = {
  id: string
  raw_input: string | null
  name: string
  brand: string | null
  category: string
  description: string | null
  specs: string[]
  image_path: string | null
  my_price: number | null
  quantity: number
  priority: 1 | 2 | 3
  status: Status
  live_low: number | null
  live_high: number | null
  live_avg: number | null
  live_currency: string
  live_checked_at: string | null
  offers: Offer[]
  notes: string | null
  created_at: string
  updated_at: string
}

export type PricePoint = { low: number | null; avg: number | null; high: number | null; checked_at: string }

export type LookupResult = {
  product: {
    name: string
    brand?: string | null
    category?: string
    description?: string
    specs?: string[]
    price?: number | null
  }
  offers: Offer[]
  stats: { low: number; high: number; avg: number; count: number; currency: string; checkedAt: string } | null
  warnings?: string[]
}

export const CATEGORIES = [
  'Phones',
  'Laptops',
  'Audio',
  'Wearables',
  'Gaming',
  'Cameras',
  'Home',
  'Kitchen',
  'Food',
  'Drinks',
  'Snacks',
  'Chocolates',
  'Sweets',
  'Groceries',
  'Dairy',
  'Fruits & Vegetables',
  'Bakery',
  'Fashion',
  'Shoes',
  'Beauty',
  'Cosmetics',
  'Books',
  'Sports',
  'Furniture',
  'Other',
] as const

/** Amazon and Flipkart are the stores most people trust, so their offers are shown first. */
export const isMajorStore = (source: string) => /amazon|flipkart/i.test(source)
