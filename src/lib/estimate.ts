import type { Item } from '../types'
import { saving } from './filter'

export type Estimate = {
  count: number
  units: number
  mine: number // what the user expects to pay
  market: number // cheapest live price, falling back to the user's price
  marketCovered: number // how many items have a live price
  saving: number // where the market beats the user's price
  unpriced: number
}

export function estimate(items: Item[]): Estimate {
  let mine = 0
  let market = 0
  let covered = 0
  let save = 0
  let unpriced = 0
  let units = 0
  for (const it of items) {
    units += it.quantity
    const own = it.my_price ?? it.live_low
    const best = it.live_low ?? it.my_price
    if (own === null && best === null) unpriced++
    mine += (own ?? 0) * it.quantity
    market += (best ?? 0) * it.quantity
    if (it.live_low !== null) covered++
    save += saving(it)
  }
  return { count: items.length, units, mine, market, marketCovered: covered, saving: save, unpriced }
}
