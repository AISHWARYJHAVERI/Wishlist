// price-lookup: identifies a product (from text and/or photo) and fetches live
// Indian market prices. Gemini handles vision + parsing, SerpAPI handles
// Google Lens and Google Shopping. Either key alone still works.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
// Google retires model names often; try the configured one first, then current ones.
const GEMINI_MODELS = [
  ...(Deno.env.get("GEMINI_MODEL") ? [Deno.env.get("GEMINI_MODEL")!] : []),
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
];
let workingModel: string | null = null;
let lastVerify = "";
const noThinkingOption = new Set<string>();
let geminiLog: string[] = [];
const SERP_KEY = Deno.env.get("SERPAPI_KEY") ?? "";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Offer = {
  title: string;
  source: string;
  price: number;
  link?: string;
  thumbnail?: string;
  rating?: number;
  delivery?: string;
  via: "shopping" | "lens" | "gemini" | "amazon";
};

type Product = {
  name: string;
  brand?: string;
  category?: string;
  description?: string;
  specs?: string[];
  query?: string;
  price?: number | null;
  variant?: string | null;
  size?: string | null;
  pack?: number | null;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function toNumber(v: unknown): number | null {
  if (typeof v === "number" && isFinite(v)) return v;
  if (typeof v !== "string") return null;
  const n = Number(v.replace(/[^0-9.]/g, ""));
  return isFinite(n) && n > 0 ? n : null;
}

function extractJson(text: string): any {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[\[{]/);
  if (start < 0) throw new Error("No JSON in model output");
  return JSON.parse(body.slice(start, Math.max(body.lastIndexOf("}"), body.lastIndexOf("]")) + 1));
}

async function gemini(parts: unknown[], opts: { search?: boolean } = {}) {
  const models = workingModel ? [workingModel, ...GEMINI_MODELS.filter((m) => m !== workingModel)] : GEMINI_MODELS;
  let last = "";
  for (const model of models) {
    const call = (think: boolean) =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          ...(opts.search ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: {
            temperature: 0.2,
            ...(opts.search ? {} : { responseMimeType: "application/json" }),
            // Reading a label or matching listings needs no long reasoning; thinking was most of the wait.
            ...(think ? {} : { thinkingConfig: { thinkingLevel: "minimal" } }),
          },
        }),
      });
    const started = Date.now();
    let res = await call(noThinkingOption.has(model));
    // Models that do not know the thinking setting answer 400; ask them again without it.
    if (res.status === 400 && !noThinkingOption.has(model)) {
      const text = await res.text();
      if (/thinking/i.test(text)) {
        noThinkingOption.add(model);
        res = await call(true);
      } else throw new Error(`Gemini 400 (${model}): ${text.slice(0, 200)}`);
    }
    // Retired (404), out of free quota (429) or overloaded (503): each model has its own limits, so try the next.
    if (res.status === 404 || res.status === 429 || res.status === 503) {
      last = `Gemini ${res.status} on ${model}`;
      continue;
    }
    if (!res.ok) throw new Error(`Gemini ${res.status} (${model}): ${(await res.text()).slice(0, 200)}`);
    workingModel = model;
    geminiLog.push(`${model} ${Date.now() - started}ms`);
    const data = await res.json();
    return (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
  }
  throw new Error(last || "No Gemini model available");
}

/** Drop prices and quantities from a rough note so it works as a search query. */
function stripPrice(raw: string): string {
  return raw
    .replace(/(\u20b9|\brs\.?|\binr)\s*[\d,.]+\s*(k|l|lakh|cr)?\b/gi, " ")
    .replace(/(^|\s)\d[\d,]*(\.\d+)?\s*(k|l|lakh|cr)\b/gi, " ")
    .replace(/(^|\s)\d{1,3}(,\d{2,3})+(?=\s|$)|(^|\s)(?!(19|20)\d{2}(?=\s|$))\d{4,}(?=\s|$)/g, " ")
    .replace(/(^|\s)(qty\s*\d+|x\s*\d+|\d+\s*x|\d+\s*pcs)(?=\s|$)/gi, " ")
    .replace(/[\s\-:\u2013\u2014]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CATEGORIES =
  "Phones, Laptops, Audio, Wearables, Gaming, Cameras, Home, Kitchen, Food (ready meals, instant food, spreads, sauces), Drinks (soft drinks, juice, tea, coffee, energy drinks, water), Snacks (chips, namkeen, biscuits), Chocolates (chocolate bars, boxes), Sweets (mithai, candy, ice cream), Groceries (atta, rice, dal, oil, spices), Dairy (milk, curd, paneer, cheese, butter), Fruits & Vegetables, Bakery (bread, cakes, cookies), Fashion, Shoes, Beauty (skincare, haircare, perfume, grooming), Cosmetics (makeup: lipstick, foundation, kajal, eyeliner, nail polish, compact), Books, Sports, Furniture, Other";

async function identify(raw: string, image?: { mime: string; data: string }, candidates: string[] = []): Promise<Product> {
  const hints = candidates.length
    ? `\nGoogle Lens found these visually similar listings for the photo. Some are look-alikes (other flavours, sizes, packs or brands), so use them only to confirm names and spellings, never over what the photo shows:\n${candidates.slice(0, 12).map((c) => `- ${c}`).join("\n")}\n`
    : "";
  const prompt = `You turn a rough wishlist note and/or a photo into an exact product record for an Indian shopper.
Note: """${raw || "(none, use the photo)"}"""
${image ? `First read every word printed on the product or its packaging in the photo (brand, product line, flavour or variant, size or volume or weight, pack count, model number). Colour matters: for example a silver can of Coca-Cola is Diet Coke, a black one is Coke Zero, a red one is regular Coca-Cola.` : ""}${hints}
If the note names the product, the note wins on identity; the photo fills in details.
Return only JSON:
{"name": "full product name with brand, line, variant and size, e.g. \"Diet Coke Soft Drink Can 300 ml\"",
 "brand": "brand or null", "variant": "flavour, edition or storage that changes what the product is (Diet, Zero Sugar, Pro Max, 256 GB); not a plain colour like black or white; or null", "size": "size, volume or weight as printed, e.g. \"300 ml\", \"128 GB\", \"UK 9\", or null",
 "pack": number of units in one purchase as shown (1 for a single can or a single phone, 6 for a 6-pack),
 "category": one of [${CATEGORIES}],
 "description": "one plain sentence, max 22 words, what it is and who it suits", "specs": ["3-5 short key specs"],
 "query": "the words a shopper would type to find exactly this: brand + line + variant + size, e.g. \"Diet Coke 300 ml can\" or \"Sony WH-1000XM5\"; no words like price, buy, India, online",
 "price": number in INR the user wrote in the note or null}
Notes like "70k" mean 70000, "1.2L" means 120000.`;
  const parts: unknown[] = [{ text: prompt }];
  if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.data } });
  return extractJson(await gemini(parts));
}

/** Second opinion on every listing: keep only the exact product (same line, variant and size) and say how many units each listing holds. */
async function verify(product: Product, offers: Offer[]): Promise<Offer[] | null> {
  if (!GEMINI_KEY || offers.length === 0) return null;
  const seen = new Set<string>();
  const unique = offers.filter((o) => {
      const k = `${(o.title ?? "").toLowerCase()}|${o.source.toLowerCase()}|${o.price}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
  const list = majorFirst(unique).slice(0, 30);
  const lines = list.map((o, i) => `${i}. ${o.title} | ${o.source} | Rs ${o.price}`).join("\n");
  const target = [product.name, product.variant && `variant: ${product.variant}`, product.size && `size: ${product.size}`, `units per purchase: ${product.pack ?? 1}`]
    .filter(Boolean)
    .join("; ");
  const text = await gemini([{
    text: `Product the shopper wants: ${target}
Store listings:
${lines}
Give every listing one verdict:
- "exact": same brand, product line, variant or flavour, and same size or capacity. Colour alone does not matter (a white or silver WH-1000XM5 is still exact for a black one) unless the colour is the variant itself, like a Diet Coke can vs a Coke Zero can.
- "close": same brand, product line and variant or flavour in a different size of the same kind, e.g. a 300 ml or 330 ml can or tin when the shopper's can is 355 ml. Imported sizes are often not sold in India, so the same item in local sizes is "close", not "different".
- "different": another flavour or variant (Diet Coke vs Coke Zero vs regular Coke vs Caffeine Free vs Cherry), another storage or generation (128 GB vs 256 GB, iPhone 15 vs 16), a clearly different format (a can vs a 2 litre bottle), an accessory or merchandise, used or refurbished, or a restaurant or food-delivery menu price.
Also give units: how many of the product the listing contains (a pack of 6 is 6, a single item is 1, a "combo 1800 ml" of 300 ml cans is 6).
Return only JSON with one entry per listing: {"verdicts": [{"i": 0, "verdict": "exact", "units": 1}]}`,
  }]);
  lastVerify = text.slice(0, 1500);
  const parsed = extractJson(text);
  const rows: { i: number | string; verdict?: string; match?: string; units?: number | string }[] =
    (Array.isArray(parsed) ? parsed : parsed?.verdicts ?? parsed?.keep) ?? [];
  const keep = rows
    .map((k) => ({ ...k, match: String(k.verdict ?? k.match ?? "").toLowerCase() }))
    .filter((k) => k.match === "exact" || k.match === "close");
  const want = Math.max(1, Number(product.pack) || 1);
  const all = keep
    .map((k) => ({ ...k, i: Number(k.i) }))
    .filter((k) => Number.isInteger(k.i) && list[k.i])
    .map((k) => ({ offer: list[k.i], exact: k.match === "exact", units: Math.max(1, Math.round(Number(k.units) || 1)) }));
  // Exact size first; the nearest local size only when the exact one is not on sale here.
  const exact = all.filter((p) => p.exact);
  const picked = (exact.length ? exact : all).map((p) =>
    p.exact ? p : { ...p, offer: { ...p.offer, title: `${p.offer.title} (nearest size)` } }
  );
  // Prefer listings with the same pack size; otherwise price the wanted quantity from bigger or smaller packs.
  const same = picked.filter((p) => p.units === want);
  if (same.length) return same.map((p) => p.offer);
  return picked.map(({ offer, units }) => ({
    ...offer,
    price: Math.round((offer.price / units) * want),
    title: `${offer.title} (priced for ${want} from a pack of ${units})`,
  }));
}

async function serp(params: Record<string, string>) {
  const url = new URL("https://serpapi.com/search.json");
  for (const [k, v] of Object.entries({ ...params, api_key: SERP_KEY })) url.searchParams.set(k, v);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`SerpAPI ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function shopping(q: string, fresh = false): Promise<Offer[]> {
  // SerpAPI caches answers for a while; a cached look-alike page can hide the real listings, so retries ask for fresh ones.
  const data = await serp({ engine: "google_shopping", q, gl: "in", hl: "en", location: "India", google_domain: "google.co.in", ...(fresh ? { no_cache: "true" } : {}) });
  return (data.shopping_results ?? [])
    .map((r: any): Offer | null => {
      const price = toNumber(r.extracted_price ?? r.price);
      if (!price) return null;
      return {
        title: r.title,
        source: r.source ?? "Store",
        price,
        link: r.product_link ?? r.link,
        thumbnail: r.thumbnail,
        rating: r.rating,
        delivery: r.delivery,
        via: "shopping",
      };
    })
    .filter(Boolean) as Offer[];
}

const MAJOR = /amazon|flipkart/i;
/** Amazon.in and Flipkart are the stores most shoppers trust, so their listings are searched directly and kept first. */
const majorFirst = (list: Offer[]) => [...list.filter((o) => MAJOR.test(o.source)), ...list.filter((o) => !MAJOR.test(o.source))];

async function amazon(q: string): Promise<Offer[]> {
  const data = await serp({ engine: "amazon", k: q, amazon_domain: "amazon.in" });
  return (data.organic_results ?? [])
    .slice(0, 12)
    .map((r: any): Offer | null => {
      const price = toNumber(r.extracted_price ?? r.price);
      if (!price || r.sponsored) return null;
      const delivery = Array.isArray(r.delivery) ? r.delivery.join(", ") : r.delivery;
      return { title: r.title, source: "Amazon.in", price, link: r.link_clean ?? r.link, thumbnail: r.thumbnail, rating: r.rating, delivery, via: "amazon" };
    })
    .filter(Boolean) as Offer[];
}

/** Flipkart has no search API, so ask Google Shopping for Flipkart's own listings. */
async function flipkart(q: string): Promise<Offer[]> {
  const found = await shopping(`${q} flipkart`);
  return found.filter((o) => /flipkart/i.test(o.source)).map((o) => ({ ...o, source: "Flipkart" }));
}

async function lens(imageUrl: string): Promise<{ offers: Offer[]; guess?: string; titles: string[] }> {
  const data = await serp({ engine: "google_lens", url: imageUrl, country: "in", hl: "en" });
  const matches = data.visual_matches ?? [];
  const offers = matches
    .map((m: any): Offer | null => {
      const price = toNumber(m.price?.extracted_value ?? m.price?.value);
      if (!price || (m.price?.currency && m.price.currency !== "₹" && m.price.currency !== "INR")) return null;
      return { title: m.title, source: m.source ?? "Store", price, link: m.link, thumbnail: m.thumbnail, via: "lens" };
    })
    .filter(Boolean) as Offer[];
  const titles = [
    ...(data.knowledge_graph ?? []).map((k: any) => k.title),
    ...matches.map((m: any) => (m.source ? `${m.title} (${m.source})` : m.title)),
  ].filter(Boolean);
  return { offers, guess: data.knowledge_graph?.[0]?.title ?? matches[0]?.title, titles };
}

async function geminiPrices(q: string): Promise<Offer[]> {
  const text = await gemini(
    [{
      text: `Search Google for current prices in India (INR) of: "${q}". Look at Amazon.in, Flipkart, Croma, Reliance Digital, the brand store and others.
Return only a JSON array of up to 8 offers: [{"title": "...", "source": "store name", "price": number in INR, "link": "url"}]. Use real current listings only.`,
    }],
    { search: true },
  );
  const arr = extractJson(text);
  return (Array.isArray(arr) ? arr : [])
    .map((o: any): Offer | null => {
      const price = toNumber(o.price);
      return price ? { title: o.title ?? q, source: o.source ?? "Store", price, link: o.link, via: "gemini" } : null;
    })
    .filter(Boolean) as Offer[];
}

const ACCESSORY_WORD =
  /\b(case|cover|pouch|skin|sticker|protector|tempered|glass|ear ?pads?|cushions?|ear ?tips|strap|cable|charger|adapter|stand|holder|mount|replacement|spare|refill)\b/i;
const SECONDHAND = /\b(refurbished|renewed|pre-?owned|used|open box|second hand)\b/i;
const IMPORTER = /desertcart|ubuy|microless|wafuu|ibhejo|tradeindia|indiamart|aliexpress|temu/i;
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");

/** An accessory names itself first ("Case for ...") or says it is for/compatible with something. */
function isAccessory(title: string, brand = ""): boolean {
  const head = title.split(/\s+/).slice(0, 4).join(" ");
  const b = brand.replace(/[^a-z0-9]/gi, "");
  return ACCESSORY_WORD.test(head) || (b.length > 1 && new RegExp(`\\b(for|compatible with|fits)\\s+(the\\s+)?${b}`, "i").test(title));
}

/** Keep listings that are the product itself: naming the model number when we know one, new, not an accessory,
 * sold in India rather than shipped in by a cross-border reseller. `matched` says whether the model number was found. */
function relevant(offers: Offer[], product: Product): { offers: Offer[]; matched: number } {
  let out = offers;
  let matched = 0;
  // Only real model numbers narrow the list; sizes (355 ml, 128 GB) are judged by verify(), since titles write them many ways.
  const models = strictModel(product);
  if (models.length) {
    const hit = out.filter((o) => models.some((m) => norm(o.title ?? "").includes(m)));
    matched = hit.length;
    if (hit.length) out = hit;
  } else {
    // No model number: keep listings naming most of the product's distinctive words (all but one).
    const keys = keyTokens(product);
    const need = keys.length <= 2 ? keys.length : keys.length - 1;
    const hit = keys.length ? out.filter((o) => keys.filter((k) => norm(o.title ?? "").includes(k)).length >= need) : out;
    matched = hit.length;
    if (hit.length) out = hit;
  }
  const pick = (keep: (o: Offer) => boolean) => {
    const next = out.filter(keep);
    if (next.length) out = next;
  };
  const brand = product.brand || product.name.split(/\s+/)[0] || "";
  if (!isAccessory(product.name)) pick((o) => !isAccessory(o.title ?? "", brand));
  if (!SECONDHAND.test(product.name)) pick((o) => !SECONDHAND.test(o.title ?? ""));
  pick((o) => !IMPORTER.test(o.source));
  return { offers: out, matched };
}

function modelTokens(product: Product): string[] {
  return [...new Set(`${product.name} ${product.query ?? ""}`
    .split(/\s+/)
    .filter((w) => /\d/.test(w))
    .map(norm)
    .filter((w) => w.length >= 3))];
}

/** Real model numbers (WH-1000XM5, A2337), not sizes like 300ml or 128gb that titles often write differently. */
const SIZE_TOKEN = /^\d+(\.\d+)?(ml|l|ltr|litre|g|gm|kg|gb|tb|mb|mm|cm|in|inch|w|mah|pcs|pack)?$/;
function strictModel(product: Product): string[] {
  return modelTokens(product).filter((t) => /[a-z]/.test(t) && !SIZE_TOKEN.test(t));
}

/** Drops sizes so a search can find the local pack size (a 355 ml photo, 300 ml on Indian shelves). */
function stripSize(q: string): string {
  return q.replace(/\b\d+(\.\d+)?\s*(ml|l|ltr|litres?|fl\.? ?oz|oz|g|gm|kg|gb|tb)\b/gi, " ").replace(/\s+/g, " ").trim();
}

const GENERIC = new Set(["soft", "drink", "drinks", "can", "cans", "tin", "bottle", "bottles", "pack", "with", "and", "the", "for", "new", "original", "edition", "flavour", "flavor", "sparkling", "carbonated", "beverage"]);
/** Distinctive words of the product line and variant ("diet", "coke"), for products without a model number. */
function keyTokens(product: Product): string[] {
  // Brand words are left out: shops write "Diet Coke" as often as "Coca-Cola Diet Coke".
  const brand = new Set((product.brand ?? "").toLowerCase().split(/[^a-z]+/));
  const source = product.variant && product.variant.length > 2 ? product.variant : product.name;
  const words = source.toLowerCase().split(/[^a-z]+/);
  return [...new Set(words.filter((w) => w.length >= 3 && !GENERIC.has(w) && !brand.has(w)))].slice(0, 4);
}

// Drop outliers (EMI amounts, bundles) far from the median, or far below the price the user wrote.
function clean(offers: Offer[], ref?: number | null): Offer[] {
  const seen = new Set<string>();
  const unique = offers.filter((o) => {
    const key = `${o.source.toLowerCase()}|${Math.round(o.price)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const floor = ref ? ref * 0.3 : 0;
  const kept = unique.filter((o) => o.price >= floor);
  if (kept.length < 4) return kept.sort((a, b) => a.price - b.price);
  const sorted = [...kept].sort((a, b) => a.price - b.price);
  const median = sorted[Math.floor(sorted.length / 2)].price;
  return sorted.filter((o) => o.price >= median * 0.35 && o.price <= median * 3);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return json({ error: "Not signed in" }, 401);

  if (!GEMINI_KEY && !SERP_KEY) {
    return json({ error: "missing_keys", message: "Add GEMINI_API_KEY and/or SERPAPI_KEY in Supabase Edge Function secrets" }, 503);
  }

  let body: { raw?: string; name?: string; imagePath?: string; mode?: "identify" | "prices" | "full"; debug?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const mode = body.mode ?? "full";
  const warnings: string[] = [];
  geminiLog = [];

  // Lens only needs a URL, so it starts right away while the photo downloads for Gemini.
  const t0 = Date.now();
  const timing: Record<string, number> = {};
  const mark = (k: string) => (timing[k] = Date.now() - t0);
  let image: { mime: string; data: string } | undefined;
  let signedUrl: string | undefined;
  if (body.imagePath) {
    if (!body.imagePath.startsWith(`${userData.user.id}/`)) return json({ error: "Forbidden image" }, 403);
    const signed = await supabase.storage.from("item-images").createSignedUrl(body.imagePath, 600);
    signedUrl = signed.data?.signedUrl;
  }
  const lensP: Promise<Awaited<ReturnType<typeof lens>> | null> = SERP_KEY && signedUrl
    ? lens(signedUrl).then((l) => (mark("lens"), l)).catch((e) => (warnings.push(`lens: ${(e as Error).message}`), null))
    : Promise.resolve(null);
  if (signedUrl && GEMINI_KEY) {
    const r = await fetch(signedUrl);
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    image = { mime: r.headers.get("content-type") ?? "image/jpeg", data: btoa(bin) };
  }

  // Gemini reads the photo with Lens's matches beside it, but waits for Lens at most a couple of seconds.
  const early = await Promise.race([lensP, new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
  const lensTitles = early?.titles ?? [];
  let product: Product = { name: body.name || stripPrice(body.raw ?? "") };
  if (GEMINI_KEY && mode !== "prices") {
    try {
      product = await identify(body.raw ?? body.name ?? "", image, lensTitles);
      if (product.category) product.category = product.category.split(" (")[0].trim();
    } catch (e) {
      warnings.push(`identify: ${(e as Error).message}`);
    }
  }
  mark("identify");

  const query = body.name || product.query || product.name || early?.guess || "";
  if (!product.name) product.name = query;
  if (mode === "identify" || !query) return json({ product, offers: [], stats: null, warnings });

  // Google Shopping, Amazon.in and Flipkart are searched at the same time; Amazon and Flipkart come first in the results.
  const safe = (name: string, p: Promise<Offer[]>) => p.catch((e) => (warnings.push(`${name}: ${(e as Error).message}`), [] as Offer[]));
  const [shop, amz, fk, lensRes] = await Promise.all([
    SERP_KEY ? safe("shopping", shopping(query)) : [],
    SERP_KEY ? safe("amazon", amazon(query)) : [],
    SERP_KEY ? safe("flipkart", flipkart(query)) : [],
    lensP,
  ]);
  mark("search");
  const lensOffers = lensRes?.offers ?? [];
  let offers: Offer[] = [...amz, ...fk, ...shop];
  let rel = relevant([...offers, ...lensOffers], product);

  // Google Shopping sometimes answers one phrasing with look-alikes and another with the real thing,
  // so when too few listings match, try other phrasings, all at once rather than one after another.
  const key = (q: string) => q.toLowerCase().replace(/\s+/g, " ").trim();
  const enough = strictModel(product).length ? 3 : 5;
  const modelWord = `${product.name} ${product.query ?? ""}`.split(/\s+/).find((w) => strictModel(product).includes(norm(w)));
  if (rel.matched < enough && SERP_KEY) {
    const seen = new Set([key(query)]);
    const alts: { q: string; fresh?: boolean }[] = [{ q: query, fresh: true }];
    for (const q of [modelWord ? `"${modelWord}"` : "", stripSize(query), stripPrice(body.raw ?? ""), product.name]) {
      if (q.trim() && !seen.has(key(q))) (seen.add(key(q)), alts.push({ q }));
    }
    const more = await Promise.all(alts.slice(0, 3).map(({ q, fresh }) => safe(`shopping (${q})`, shopping(q, fresh))));
    offers = [...offers, ...more.flat()];
    rel = relevant([...offers, ...lensOffers], product);
    mark("retry");
  }
  // Shopping often answers a model search with look-alikes; ask Gemini (with Google Search) when few real matches came back.
  if (rel.matched < 2 && GEMINI_KEY) {
    try {
      offers = [...offers, ...(await geminiPrices(product.name || query))];
      rel = relevant([...offers, ...lensOffers], product);
    } catch (e) {
      warnings.push(`gemini prices: ${(e as Error).message}`);
    }
  }
  // A model-numbered product with no listing naming that model: better no price than a wrong one.
  if (strictModel(product).length && rel.matched === 0) {
    warnings.push("no listings matched the exact model");
    rel = { offers: [], matched: 0 };
  }

  // Gemini checks each listing against the exact product; if it cannot answer, the rule-based filter stands.
  let verified = rel.offers;
  try {
    const v = await verify(product, rel.offers);
    if (v && v.length) verified = v;
    else if (v && rel.offers.length) {
      // Nothing confirmed. Trust strong model-number matches; otherwise show no price rather than a wrong one.
      warnings.push("no listing was confirmed as the exact product");
      if (!(strictModel(product).length && rel.matched >= 3)) verified = [];
    }
  } catch (e) {
    warnings.push(`verify: ${(e as Error).message}`);
  }

  const userPrice = toNumber(product.price);
  mark("verify");
  // Keep every Amazon and Flipkart listing that survived, then fill up with other stores, cheapest first.
  const cleaned = clean(verified, userPrice);
  const all = majorFirst(cleaned).slice(0, 24).sort((a, b) => a.price - b.price);
  const prices = all.map((o) => o.price);
  const stats = prices.length
    ? {
      low: Math.min(...prices),
      high: Math.max(...prices),
      avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      count: prices.length,
      currency: "INR",
      checkedAt: new Date().toISOString(),
    }
    : null;

  return json({
    product,
    offers: all,
    stats,
    warnings,
    ...(body.debug ? { debug: { timing, gemini: geminiLog, query, lensTitles: lensTitles.slice(0, 12), relevant: rel.offers.length, verified: verified.length, verifyRaw: lastVerify, raw: [...offers, ...lensOffers].map((o) => `${o.price} | ${o.source} | ${o.title}`) } } : {}),
  });
});
