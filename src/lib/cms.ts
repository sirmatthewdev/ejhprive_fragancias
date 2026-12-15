/**
 * Server-side bridge to the Payload CMS (prices, stock, visibility, orders).
 * The storefront authenticates with the "Tienda (API)" user's key and never exposes it to the browser.
 * If the CMS is unreachable the shop keeps working with local data and "A confirmar" prices.
 */
import { CMS_API_KEY, CMS_URL } from 'astro:env/server';
import { SITE } from '../config/site';
import { products, type Family, type FormatId, type Gender, type Meter } from '../data/products';
import { fits, type Stock } from './stock';
import { BUILT_IN_TERMS, termsOf, type Terms } from './terminos';

export interface Live {
  id: number;
  active: boolean;
  /** undefined = use the storefront default; '' / null from the CMS = no tag */
  tag?: string | null;
  /** price = what the customer pays (sale when an offer is running); regular is shown struck through */
  prices: Record<FormatId, Price>;
  available: Record<FormatId, boolean>;
  /** null when the CMS is unreachable (stock unknown) */
  stock: Stock | null;
  /** photo uploaded in the panel (absolute URL), replaces the built-in one */
  photo?: string | null;
  /** second view on the product page («Foto 2»), optional */
  photo2?: string | null;
  /** this product's decant photo; null = the shared one from «Página de producto» */
  decantPhoto?: string | null;
  /** «Orden en el catálogo»; undefined = after the ordered ones */
  order?: number;
  /** product sheet from the panel; empty fields are left out */
  details?: Details;
  /** last change in the panel (ISO date), for the sitemap */
  updatedAt?: string;
}
export interface Details {
  name: string;
  brand: string;
  gender?: Gender;
  family?: Family;
  familyLabel?: string;
  accord?: string;
  desc?: string;
  notes: { top?: string[]; heart?: string[]; base?: string[] };
  /** only the meters filled in the panel, keyed by their label */
  meters: Partial<Record<MeterLabel, Meter>>;
  /** slugs picked under «También te puede gustar» */
  related?: string[];
}
export type MeterLabel = 'Duración' | 'Proyección' | 'Dulzor' | 'Ideal para';
// bar length for each level the panel offers
const LEVEL_PCT: Record<string, number> = { Baja: 30, Media: 55, 'Media-alta': 70, Alta: 82, 'Muy alta': 92, Bajo: 30, Medio: 58, Marcado: 75, 'Muy marcado': 90 };
const meter = (label: MeterLabel, value: unknown, pct?: number): Meter | undefined => {
  const v = text(value);
  return v ? { label, value: v, pct: pct ?? LEVEL_PCT[v] ?? 70 } : undefined;
};
/** until = when the running offer ends (ISO date), if it has an end */
export interface Price { price: number | null; regular: number | null; onSale: boolean; until?: string }

const priceOf = (d: any, f: FormatId): Price => {
  const regular = d.prices?.[`p${f}`] ?? null, sale = d.prices?.[`s${f}`] ?? null;
  const running = !d.prices?.saleEndsAt || new Date(d.prices.saleEndsAt) > new Date();
  const onSale = sale != null && running && (regular == null || sale < regular);
  return { price: onSale ? sale : regular, regular, onSale, ...(onSale && d.prices?.saleEndsAt && { until: d.prices.saleEndsAt }) };
};
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const list = (v: unknown) => text(v)?.split(',').map((x) => x.trim()).filter(Boolean);
const detailsOf = (d: any): Details => {
  const x = d.details ?? {};
  return {
    name: d.name, brand: d.brand,
    gender: x.gender || undefined, family: text(x.family?.name), familyLabel: text(x.familyLabel),
    accord: text(x.accord), desc: text(x.description),
    notes: { top: list(x.notesTop), heart: list(x.notesHeart), base: list(x.notesBase) },
    meters: Object.fromEntries(([
      meter('Duración', x.duration), meter('Proyección', x.projection), meter('Dulzor', x.sweetness), meter('Ideal para', x.idealFor, 75),
    ].filter(Boolean) as Meter[]).map((m) => [m.label, m])),
    related: Array.isArray(x.related) ? x.related.map((r: any) => r?.slug?.toLowerCase()).filter(Boolean) : undefined,
  };
};
const NO_PRICE: Price = { price: null, regular: null, onSale: false };
// uploads live on Vercel Blob (absolute URL) or, locally, under the panel's /cms-api path
const mediaUrl = (m: any): string | null => {
  const u = m?.sizes?.card?.url || m?.url;
  if (!u) return null;
  return /^https?:/.test(u) ? u : `${CMS_URL}${u}`;
};

const TTL = 30_000;
let cache: { at: number; data: Map<string, Live> } | null = null;

/**
 * CDN caching for the pages rendered on demand. Vercel's edge keeps the HTML for a minute; after that it still
 * answers at once with the last copy while a fresh one is rendered in the background, so a visitor never waits
 * for a cold function (the shop's, the panel's and the database's). What can be bought is not decided by this
 * HTML: stock and prices are re-read from /api/stock when adding to the bag and the panel prices every order.
 * `live` = the panel answered; a page built from the built-in fallback must never be kept.
 */
export function cachePage(response: { headers: Headers }, live: unknown, staleSeconds = 86400) {
  if (live) response.headers.set('Cache-Control', `public, max-age=0, s-maxage=60, stale-while-revalidate=${staleSeconds}`);
}
const auth = () => ({ Authorization: `users API-Key ${CMS_API_KEY}` });
const ML: Record<FormatId, number> = { '3': 3, '5': 5, '100': 100 };

let inflight: Promise<Map<string, Live> | null> | null = null;

/**
 * Development without the panel's key: the live store's own public prices and stock (GET /api/stock/, read only), so
 * local pages show what the panel says instead of «A confirmar». No key, no orders: those still need CMS_API_KEY.
 */
async function fetchPublic(): Promise<Map<string, Live> | null> {
  try {
    const r = await fetch(`${SITE.url}/api/stock/?slugs=${products.map((p) => p.slug).join(',')}`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(`tienda ${r.status}`);
    const data = new Map<string, Live>();
    for (const [slug, d] of Object.entries((await r.json()) as Record<string, any>)) {
      if (!d.offers) continue;
      const ml = d.stock?.decantMl ?? 0;
      data.set(slug, { id: 0, active: d.active, prices: d.offers, stock: d.stock, available: { '3': ml >= 3, '5': ml >= 5, '100': (d.stock?.sealed ?? 0) > 0 } });
    }
    if (!data.size) return cache?.data ?? null;
    cache = { at: Date.now(), data };
    return data;
  } catch (e) {
    console.warn('[cms] precios públicos no disponibles:', (e as Error).message);
    return cache?.data ?? null;
  }
}

async function fetchCatalog(): Promise<Map<string, Live> | null> {
  if (!CMS_API_KEY) { const d = import.meta.env.DEV ? await fetchPublic() : null; inflight = null; return d; } // CMS not configured (e.g. first deploy): local data only
  try {
    const r = await fetch(`${CMS_URL}/cms-api/products?limit=100&depth=1`, { headers: auth(), signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error(`CMS ${r.status}`);
    const { docs } = (await r.json()) as { docs: any[] };
    const data = new Map<string, Live>();
    for (const d of docs) {
      const sealed = d.stock?.sealed ?? 0, ml = d.stock?.decantMl ?? 0;
      const can = (f: FormatId) => (f === '100' ? sealed > 0 : ml >= ML[f]);
      // slugs are case-insensitive: «Vulcan-Feu» in the panel is /productos/vulcan-feu/
      data.set(String(d.slug).toLowerCase(), {
        id: d.id, active: d.active !== false, tag: d.tag || null, order: typeof d.order === 'number' ? d.order : undefined,
        prices: { '3': priceOf(d, '3'), '5': priceOf(d, '5'), '100': priceOf(d, '100') },
        available: { '3': can('3'), '5': can('5'), '100': can('100') },
        stock: { sealed, decantMl: ml },
        photo: mediaUrl(d.photo),
        photo2: mediaUrl(d.photo2),
        decantPhoto: mediaUrl(d.decantPhoto),
        details: detailsOf(d),
        updatedAt: d.updatedAt,
      });
    }
    cache = { at: Date.now(), data };
    return data;
  } catch (e) {
    console.warn('[cms] catálogo no disponible, uso datos locales:', (e as Error).message);
    return cache?.data ?? null;
  } finally {
    inflight = null;
  }
}

/**
 * Prices shown are never older than TTL: a recent cache is returned as is, an older one waits for a
 * single shared refresh (falling back to the old data if the CMS is down). Serving stale data while
 * revalidating would let the first visitor after a price edit — often the admin checking it — see the old price.
 */
export async function getCatalog(opts: { fresh?: boolean } = {}): Promise<Map<string, Live> | null> {
  // fresh: pages and endpoints that decide what can be bought always ask the CMS (falls back to cache if it's down)
  if (!opts.fresh && cache && Date.now() - cache.at < TTL) return cache.data;
  inflight ??= fetchCatalog();
  return inflight;
}

/** Live info for one product, with safe defaults when the CMS is down. */
/** true once the panel has answered (what is shown is not the built-in fallback) */
export const catalogIsLive = () => cache !== null;
export const liveOf = (cat: Map<string, Live> | null, slug: string): Live =>
  cat?.get(slug) ?? { id: 0, active: !cat /* the panel answered and doesn't have it: deleted there, gone here */, tag: undefined, prices: { '3': NO_PRICE, '5': NO_PRICE, '100': NO_PRICE }, available: { '3': true, '5': true, '100': true }, stock: null };

export interface OrderInput {
  customer: { name: string; phone: string; email?: string; delivery: 'envio' | 'retiro'; department?: string; province?: string; district?: string; address?: string; reference?: string; message?: string };
  items: { slug: string; fmt: FormatId; qty: number }[];
}

export interface FamilyInfo { id: string; blurb: string; tone: string }
export interface PageTexts {
  format3?: string; format5?: string; format100?: string;
  badge1?: string; badge2?: string; badge3?: string;
  decantKicker?: string; decantTitle?: string; decantTitleAccent?: string; decantText?: string; decantButton?: string;
  aboutTitle?: string; fallbackDescription?: string; relatedTitle?: string;
  decantPhoto?: string | null; placeholderPhoto?: string | null;
}
export interface Settings { families: FamilyInfo[] | null; page: PageTexts; terms: Terms }

// families and the «Página de producto» texts: public, same 30 s freshness as prices
let settingsCache: { at: number; data: Settings } | null = null;
let settingsInflight: Promise<Settings> | null = null;
async function fetchSettings(): Promise<Settings> {
  try {
    if (!CMS_URL) throw new Error('sin CMS_URL');
    const get = (path: string) => fetch(`${CMS_URL}/cms-api/${path}`, { signal: AbortSignal.timeout(2500) }).then((r) => { if (!r.ok) throw new Error(`CMS ${r.status}`); return r.json(); });
    const [fams, page, ship] = await Promise.all([
      get('families?limit=100&sort=order&depth=0'), get('globals/product-page?depth=1'),
      get('globals/shipping?depth=0').catch(() => null), // a panel without «Envíos y cambios» yet: its absence must not drop the rest
    ]);
    const families = (fams.docs as any[]).map((f) => ({ id: f.name, blurb: f.blurb ?? '', tone: /^#[0-9a-f]{6}$/i.test(f.color ?? '') ? f.color : '#5B3A8E' }));
    const texts: PageTexts = {};
    for (const k of ['format3', 'format5', 'format100', 'badge1', 'badge2', 'badge3', 'decantKicker', 'decantTitle', 'decantTitleAccent', 'decantText', 'decantButton', 'aboutTitle', 'fallbackDescription', 'relatedTitle'] as const) texts[k] = text(page?.[k]);
    texts.decantPhoto = mediaUrl(page?.decantPhoto);
    texts.placeholderPhoto = mediaUrl(page?.placeholderPhoto);
    const data = { families: families.length ? families : null, page: texts, terms: ship ? termsOf(ship) : settingsCache?.data.terms ?? BUILT_IN_TERMS };
    settingsCache = { at: Date.now(), data };
    return data;
  } catch (e) {
    console.warn('[cms] ajustes no disponibles, uso los de la tienda:', (e as Error).message);
    return settingsCache?.data ?? { families: null, page: {}, terms: BUILT_IN_TERMS };
  } finally {
    settingsInflight = null;
  }
}
export async function getSettings(): Promise<Settings> {
  if (settingsCache && Date.now() - settingsCache.at < TTL) return settingsCache.data;
  settingsInflight ??= fetchSettings();
  return settingsInflight;
}

export async function createOrder(input: OrderInput): Promise<{ number: string }> {
  const cat = await getCatalog({ fresh: true });
  if (!cat) throw new Error('CMS no disponible');
  const items = input.items.map((i) => {
    const p = cat.get(i.slug);
    if (!p?.active) throw new Error(`Producto no disponible: ${i.slug}`);
    return { product: p.id, format: i.fmt, qty: i.qty };
  });
  // the whole order, per fragrance, must fit in its stock (formats share the same bottles)
  for (const slug of new Set(input.items.map((i) => i.slug))) {
    const p = cat.get(slug)!;
    const lines = input.items.filter((i) => i.slug === slug).map((i) => ({ fmt: i.fmt, qty: i.qty }));
    if (p.stock && !fits(p.stock, lines)) throw new Error(`Sin stock: ${slug}`);
  }
  const r = await fetch(`${CMS_URL}/cms-api/orders`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer: input.customer, items }),
    signal: AbortSignal.timeout(6000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.errors?.[0]?.message ?? `CMS ${r.status}`);
  if (cache) cache.at = 0; // stock may change soon after: refresh on the next render
  return { number: body.doc.number };
}

export interface ComplaintInput {
  consumer: { name: string; docType: string; docNumber: string; phone: string; email: string; address: string; guardian?: string };
  item: { type: 'producto' | 'servicio'; amount?: number; order?: string; description: string };
  kind: 'reclamo' | 'queja';
  detail: string;
  request: string;
}

/** Registers a Libro de Reclamaciones sheet; returns its correlative number and response deadline. */
export async function createComplaint(input: ComplaintInput): Promise<{ number: string; dueAt: string; createdAt: string }> {
  if (!CMS_URL || !CMS_API_KEY) throw new Error('CMS no disponible');
  const r = await fetch(`${CMS_URL}/cms-api/complaints`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(6000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.errors?.[0]?.message ?? `CMS ${r.status}`);
  return { number: body.doc.number, dueAt: body.doc.dueAt, createdAt: body.doc.createdAt };
}
