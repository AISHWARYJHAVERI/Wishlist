# Wishlist

**Snap it or type it rough. Wishlist finds today's lowest price in Indian stores and keeps a running total.**

**Live:** https://wishlist.toget.workers.dev

Take a photo of something you want (or type `sony xm5 24,990`). Wishlist works out exactly what it is, cleans up the name, files it under a category, and looks up current prices on Amazon.in, Flipkart and other Indian stores. Your price sits next to the market's, so you can see at a glance whether you're paying too much. Add things to a cart for an estimated total.

No sign-up: your list is saved privately to your browser through an anonymous account.

## Features

- **Photo recognition**: take a photo with the camera, pick one from the gallery, paste or drop it. iPhone HEIC photos are converted to JPEG automatically.
- **Rough notes understood**: `iphone 16 128gb 70k`, `nike pegasus x2`, `macbook 1.2L`. Prices, quantities and lakhs are read on your device instantly.
- **Live Indian prices**: Amazon.in and Flipkart first, then Google Shopping. Each item shows lowest, average and highest price, plus your price on the range bar.
- **Accurate matching**: an AI check rejects other flavours, sizes, storage variants, accessories, used items and restaurant prices. When an imported size isn't sold in India, the nearest local size is shown and marked.
- **Cart and estimate**: running totals for the list, the cart and what you've bought, and how much you'd save against your own prices.
- **Price history** per item, refreshed whenever you refresh prices.
- **Filters**: status, category, price range, search, sort.
- **Categories** include electronics, home, fashion, beauty and cosmetics, and food: Drinks, Snacks, Chocolates, Sweets, Groceries, Dairy, Fruits & Vegetables, Bakery.
- Works on phones (bottom tab bar) and desktop, in light and dark mode.

## How it works

```mermaid
flowchart LR
  U[Browser<br/>React app] -- static files --> CF[Cloudflare Workers<br/>wishlist.toget.workers.dev]
  U -- sign-in, items, photos --> SB[(Supabase<br/>Postgres + Storage)]
  U -- "price lookup" --> EF[Supabase Edge Function<br/>price-lookup]
  EF -- read photo / note --> G[Google Gemini]
  EF -- Lens, Shopping, Amazon --> S[SerpAPI]
```

1. **The website** is a React single-page app, built with Vite into plain HTML, CSS and JS. It's hosted as static assets on **Cloudflare Workers**, served from Cloudflare's edge close to each visitor.
2. **Your data** lives in **Supabase**:
   - The first visit signs you in anonymously.
   - Items and price history go in Postgres, and photos go in a private Storage bucket.
   - Row-level security means each anonymous user can only read and write their own rows and photos.
3. **Price lookup** runs in a **Supabase Edge Function** (`supabase/functions/price-lookup`), so the API keys never reach the browser. For each item it:
   1. Starts **Google Lens** on the photo through SerpAPI. Lens returns visually similar products.
   2. Sends the photo and/or note to **Gemini** with those matches. Gemini reads the packaging (brand, flavour, size, pack count, model number) and returns a clean name, category, description and search query.
   3. Searches **Amazon.in**, **Flipkart** (through Google Shopping) and **Google Shopping India** at the same time. If too few listings match, it retries other phrasings in parallel.
   4. Filters out accessories, refurbished items and cross-border resellers, then asks Gemini to mark each listing as exact, close or different. Pack prices are converted to the quantity you want.
   5. Drops outliers and returns the offers with low, average and high prices. Amazon and Flipkart are kept first.

   A photo lookup takes about 10 seconds; a typed one about 7.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide icons |
| Images | `heic-to` (HEIC → JPEG in the browser), canvas resizing before upload |
| Backend | Supabase: Postgres with row-level security, Storage, anonymous Auth, Edge Functions (Deno) |
| AI and search | Google Gemini (vision and matching), SerpAPI (Google Lens, Google Shopping, Amazon) |
| Hosting | Cloudflare Workers static assets, deployed with the `cf` CLI |
| Tests | Vitest, Testing Library, jsdom |

## Run it locally

```powershell
git clone https://github.com/AISHWARYJHAVERI/Wishlist.git
cd Wishlist
npm install
copy .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev
```

Open http://localhost:5173.

## Make your own live copy

### 1. Supabase (database, photos, price lookup)

1. Create a free project at https://supabase.com.
2. Run [`supabase/migrations/20261203111425_wishlist_schema.sql`](supabase/migrations/20261203111425_wishlist_schema.sql) in the SQL editor. It creates the tables, security rules and the photo bucket.
3. Turn on anonymous sign-in: **Authentication → Sign In / Providers → Allow anonymous sign-ins**.
4. Deploy the price function with the [Supabase CLI](https://supabase.com/docs/guides/cli):

   ```powershell
   npx supabase login
   npx supabase functions deploy price-lookup --project-ref YOUR-PROJECT-REF
   ```

5. Add its secrets in **Edge Functions → Secrets**:
   - `GEMINI_API_KEY` from https://aistudio.google.com/apikey
   - `SERPAPI_KEY` from https://serpapi.com
   - optional `GEMINI_MODEL` to pin a model; otherwise it tries current Gemini Flash models in turn

   Either key alone works; both give the best results. Each lookup uses about 3–7 SerpAPI searches, so check your plan's monthly allowance.

### 2. Cloudflare (the website)

1. Put your Supabase URL and publishable key in `.env.production` (same format as `.env.example`). They're public values and are built into the site.
2. Sign in and deploy:

   ```powershell
   npx cf auth login
   npm run deploy
   ```

`cloudflare.config.ts` holds the Worker settings: a static single-page app, so every path serves `index.html`. `public/_headers` makes browsers always fetch the latest page, while the hashed JS and CSS files are cached for a year.

Any static host (Netlify, Vercel, GitHub Pages) also works: run `npm run build` and serve the `dist` folder with a fallback to `index.html`.

## Project structure

| Path | What it does |
| --- | --- |
| `src/App.tsx` | Pages (list, add, cart, developer), footer, layout |
| `src/components/Composer.tsx` | Camera, gallery, paste and drop; HEIC conversion; rough-note preview |
| `src/components/ItemCard.tsx`, `ItemSheet.tsx` | Item cards and the detail sheet with offers and price history |
| `src/pages/CartPage.tsx` | Cart with quantities and totals |
| `src/hooks/useWishlist.ts` | Loads items, adds them, runs price lookups, repairs old photos |
| `src/lib/repo.ts` | Supabase storage, with an on-device fallback behind one interface |
| `src/lib/parse.ts` | Instant parsing of notes like `nike pegasus x2 11k`, `macbook 1.2L` |
| `src/lib/image.ts` | HEIC detection and conversion, resizing before upload |
| `src/lib/filter.ts`, `estimate.ts` | Filters, sorting, totals and savings |
| `supabase/functions/price-lookup` | Edge function: identify, search, verify, price |
| `supabase/migrations` | Database schema, security rules and photo bucket |

## Tests

```powershell
npm test
```

Unit tests cover parsing, filters, totals and formatting. App tests run the full add → price → filter → cart → delete flow against a fake backend.

## Design

Forest green `#1F3D2B`, sand `#E8DCC4`, electric purple `#8B5CF6` with soft lavender light. Fonts: Instrument Sans for the interface, Instrument Serif for headlines, Geist Mono for figures. Spacing, type and motion follow [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (@heydamir), CC BY 4.0, installed for Claude Code at `.claude/skills/unslop`.

## Developer

Built by **Aishwary Jhaveri**, full-stack developer.

- GitHub: [@AISHWARYJHAVERI](https://github.com/AISHWARYJHAVERI)
- Email: aishwaryzaveri@gmail.com
