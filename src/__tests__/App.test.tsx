import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { LocalRepo } from '../lib/repo'
import type { LookupResult } from '../types'

/** In-memory repo with a fake market so the full add → price → cart flow runs without network. */
class FakeRepo extends LocalRepo {
  // @ts-expect-error widen the readonly mode for the test double
  readonly mode = 'cloud'
  async uploadImage() {
    return 'data:image/png;base64,AAAA'
  }
  async lookup({ raw }: { raw?: string }): Promise<LookupResult> {
    const text = (raw ?? '').toLowerCase()
    const low = text.includes('sony') ? 22990 : 999
    return {
      product: {
        name: text.includes('sony') ? 'Sony WH-1000XM5 Wireless Headphones' : 'Generic thing',
        brand: text.includes('sony') ? 'Sony' : null,
        category: 'Audio',
        description: 'Noise cancelling over-ear headphones',
        specs: ['30 h battery'],
      },
      offers: [
        { title: 'XM5', source: 'Amazon.in', price: low, via: 'shopping', link: 'https://example.com/a' },
        { title: 'XM5', source: 'Croma', price: low + 2000, via: 'shopping' },
      ],
      stats: { low, high: low + 2000, avg: low + 1000, count: 2, currency: 'INR', checkedAt: new Date().toISOString() },
    }
  }
}

describe('App', () => {
  it('adds rough notes, fetches market prices, filters and fills the cart', async () => {
    const user = userEvent.setup()
    render(<App repo={new FakeRepo()} />)

    await screen.findByText("Your list is empty")
    await user.click(screen.getByRole("button", { name: "Add your first item" }))
    const box = await screen.findByLabelText('What do you want to buy')
    await user.type(box, 'sony xm5 - 24,990{enter}desk lamp 1500')

    // Live preview of what was understood
    expect(screen.getByText('₹24,990')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Add 2 items/ }))

    // The lookup renames the item and fills in the market price
    let card = await screen.findByRole("button", { name: /Open Sony WH-1000XM5/ })
    expect(within(card).getByText('₹22,990')).toBeInTheDocument()
    expect(within(card).getByText(/₹2,000 under/)).toBeInTheDocument()

    // Status counts and search
    await user.click(screen.getAllByRole("button", { name: /^Wishlist$/ })[0])
    await user.type(await screen.findByLabelText("Search items"), "sony")
    await waitFor(() => expect(screen.queryByRole('button', { name: /Open Generic thing/ })).not.toBeInTheDocument())
    await user.clear(screen.getByLabelText('Search items'))

    // Add to cart and open the cart page
    card = await screen.findByRole("button", { name: /Open Sony WH-1000XM5/ })
    const article = card.closest('article')!
    await user.click(within(article).getByRole('button', { name: 'Add to cart' }))
    await user.click(screen.getAllByRole("button", { name: /^Cart/ })[0])
    const dialog = await screen.findByRole("complementary", { name: "Order summary" }).then((el) => el.parentElement!)
    expect(within(dialog).getByText('Sony WH-1000XM5 Wireless Headphones')).toBeInTheDocument()
    expect(within(dialog).getByText('Estimated total')).toBeInTheDocument()
  })

  it('opens an item, shows offers low to high and deletes it', async () => {
    const user = userEvent.setup()
    const repo = new FakeRepo()
    render(<App repo={repo} />)
    await screen.findByText('Your list is empty')
    await user.click(screen.getByRole("button", { name: "Add your first item" }))
    await user.type(await screen.findByLabelText('What do you want to buy'), 'sony xm5')
    await user.click(screen.getByRole('button', { name: /^Add to list/ }))
    await user.click(await screen.findByRole('button', { name: /Open Sony/ }))

    const dialog = await screen.findByRole('dialog', { name: 'Item' })
    const links = within(dialog).getAllByRole('link')
    expect(links[0]).toHaveTextContent('Amazon.in')
    expect(links[0]).toHaveTextContent('cheapest')

    await user.click(within(dialog).getByRole('button', { name: /Delete item/ }))
    await user.click(within(dialog).getByRole('button', { name: /Tap again to delete/ }))
    await waitFor(() => expect(screen.queryByRole("button", { name: /Open Sony/ })).not.toBeInTheDocument())
    expect(await repo.list()).toHaveLength(0)
  })
})
