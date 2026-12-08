// Turns rough notes like "airpods pro 2 - 24k x2" into a name, price and quantity.
// Runs instantly on the device; the edge function refines it later.

export type Parsed = { name: string; price: number | null; quantity: number; raw: string }

const UNIT: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  l: 100_000,
  lac: 100_000,
  lakh: 100_000,
  lakhs: 100_000,
  cr: 10_000_000,
  crore: 10_000_000,
}

// A price either carries a currency mark, a unit (k, L, lakh) or is a bare number of 3+ digits.
const PRICE_RE =
  /(?:₹|rs\.?|inr|mrp)\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|lakhs?|lac|l|cr|crore)?\b|([\d,]*\.?\d+)\s*(k|thousand|lakhs?|lac|l|cr|crore)\b|(?:^|[\s:=@-])([\d,]{4,}(?:\.\d+)?|\d{3,}(?:\.\d+)?)(?:\s*(?:\/-|rs|inr|rupees))?\s*$/i

export function parsePriceToken(num: string, unit?: string): number | null {
  const n = Number(num.replace(/,/g, ''))
  if (!isFinite(n) || n <= 0) return null
  const mult = unit ? (UNIT[unit.toLowerCase()] ?? 1) : 1
  return Math.round(n * mult)
}

export function parseLine(input: string): Parsed | null {
  let text = input.trim().replace(/^[-*•\d]+[.)]\s+/, '')
  if (!text) return null
  const raw = text

  let quantity = 1
  const qty = text.match(/(?:^|\s)(?:x\s?(\d{1,2})|(\d{1,2})\s?x|qty:?\s?(\d{1,2})|(\d{1,2})\s?(?:pcs|pieces|units))(?=\s|$|[,;])/i)
  if (qty) {
    quantity = Number(qty[1] ?? qty[2] ?? qty[3] ?? qty[4]) || 1
    text = text.replace(qty[0], ' ')
  }

  let price: number | null = null
  const m = text.match(PRICE_RE)
  if (m) {
    price = m[1] ? parsePriceToken(m[1], m[2]) : m[3] ? parsePriceToken(m[3], m[4]) : parsePriceToken(m[5])
    if (price !== null) text = text.replace(m[0], m[0].match(/^[\s:=@-]/) ? ' ' : ' ')
  }

  const name = text
    .replace(/\s*[-–—:=@,|]+\s*$/g, '')
    .replace(/^\s*[-–—:=@,|]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  if (!name) return price === null ? null : { name: 'Untitled item', price, quantity, raw }
  return { name: name.charAt(0).toUpperCase() + name.slice(1), price, quantity, raw }
}

/** Splits pasted text into items: one per line, or comma separated when it is all on one line. */
export function parseNotes(input: string): Parsed[] {
  const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const parts = lines.length === 1 && /;/.test(lines[0]) ? lines[0].split(';') : lines
  return parts.map(parseLine).filter((p): p is Parsed => p !== null)
}
