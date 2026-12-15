/**
 * The product list the shop shows: the fragrances written in code (src/data/products.ts) plus any
 * product created in the panel, which appears on its own with the sheet and photo filled in there.
 * For a code product, every field filled in the panel's «Ficha en la tienda» replaces the built-in one.
 */
import { products as builtIn, relatedOf as builtInRelated, decantPhoto, FAMILIES, type Product } from '../data/products';
import placeholder from '../assets/img/product-placeholder.jpg';
import { getCatalog, getSettings, liveOf, type Details, type FamilyInfo, type Live, type MeterLabel, type PageTexts } from './cms';
export { getSettings };

const withDetails = (p: Product, d?: Details): Product => {
  if (!d) return p;
  const familyChanged = d.family && d.family !== p.family;
  return {
    ...p,
    name: d.name || p.name,
    brand: d.brand || p.brand,
    gender: d.gender ?? p.gender,
    family: d.family ?? p.family,
    familyLabel: d.familyLabel ?? (familyChanged ? d.family! : p.familyLabel),
    accord: d.accord ?? p.accord,
    desc: d.desc ?? p.desc,
    notes: { top: d.notes.top ?? p.notes.top, heart: d.notes.heart ?? p.notes.heart, base: d.notes.base ?? p.notes.base },
    meters: mergeMeters(p.meters, d),
    panelRelated: d.related,
  };
};

const ORDER: MeterLabel[] = ['Duración', 'Proyección', 'Dulzor', 'Ideal para'];
// panel values win; a meter left empty keeps the built-in one (if any)
const mergeMeters = (base: Product['meters'], d: Details) =>
  ORDER.map((l) => d.meters[l] ?? base.find((m) => m.label === l)).filter((m): m is Product['meters'][number] => !!m);

const fromPanel = (slug: string, d: Details): Product => ({
  slug, brand: d.brand, name: d.name, gender: d.gender ?? 'Unisex',
  family: d.family, familyLabel: d.familyLabel ?? d.family ?? '',
  accord: d.accord ?? '', desc: d.desc ?? '',
  notes: { top: d.notes.top ?? [], heart: d.notes.heart ?? [], base: d.notes.base ?? [] },
  meters: mergeMeters([], d), img: placeholder, decant: decantPhoto, related: [], panelRelated: d.related,
});

const houseKey = (b: string) => b.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
/**
 * The brand is free text in the panel: «FRENCH AVENUE» and «French Avenue» are the same house and must not become two
 * filters. The first spelling that is not all capitals wins; a house written only in capitals stays as it is.
 */
function oneSpelling(list: Product[]): Product[] {
  const best = new Map<string, string>();
  for (const { brand } of list) {
    const k = houseKey(brand), had = best.get(k);
    if (!had || (had === had.toUpperCase() && brand !== brand.toUpperCase())) best.set(k, brand.trim());
  }
  return list.map((p) => ({ ...p, brand: best.get(houseKey(p.brand))! }));
}
/** Houses with something to sell: in the order of the panel's «Marcas», then any other. */
export function housesOf(products: Product[], brands: { name: string }[]): string[] {
  const sells = new Set(products.map((p) => houseKey(p.brand)));
  const out = new Map(brands.filter((b) => sells.has(houseKey(b.name))).map((b) => [houseKey(b.name), b.name]));
  for (const { brand } of products) if (!out.has(houseKey(brand))) out.set(houseKey(brand), brand);
  return [...out.values()];
}

/**
 * Every product, active or not, in display order: «Orden en el catálogo» from the panel first
 * (lowest first), then the rest as they come (code products, then panel-only ones).
 */
export function allProducts(cat: Map<string, Live> | null): Product[] {
  const known = new Set(builtIn.map((p) => p.slug));
  const extra = cat ? [...cat].filter(([slug, l]) => !known.has(slug) && l.details?.name).map(([slug, l]) => fromPanel(slug, l.details!)) : [];
  const list = oneSpelling([...builtIn.map((p) => withDetails(p, cat?.get(p.slug)?.details)), ...extra]);
  const rank = (p: Product) => cat?.get(p.slug)?.order ?? Infinity;
  return list.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(({ p }) => p);
}

/** Families from the panel (or the built-in four if it is unreachable). */
export async function getFamilies(): Promise<FamilyInfo[]> {
  return (await getSettings()).families ?? FAMILIES;
}
export const toneOf = (families: FamilyInfo[], family?: string) => families.find((f) => f.id === family)?.tone ?? '#5B3A8E';

/**
 * Photo URL to show instead of the built-in image: the product's own upload, else (for a panel
 * product with no built-in image) the placeholder uploaded under «Página de producto».
 */
export const photoOf = (p: Product, live: Live, page: PageTexts): string | null =>
  live.photo ?? (p.img === placeholder ? page.placeholderPhoto ?? null : null);

/** Fills {nombre} in the panel's shared texts. */
export const withName = (t: string, name: string) => t.replaceAll('{nombre}', name);

/** A sheet with its own text (description or notes): without it the page is not worth indexing. */
export const hasContent = (p: Product) => !!p.desc || p.notes.top.length + p.notes.heart.length + p.notes.base.length > 0;

/** Can it be bought now? In any format, or only as a bottle / as a decant. Unknown stock (panel down) counts as yes. */
export const hasStock = (live: Live, as?: 'frasco' | 'decant') => {
  const a = live.available, decant = a['3'] || a['5'];
  return as === 'frasco' ? a['100'] : as === 'decant' ? decant : a['100'] || decant;
};
/**
 * What the shop lists: a fragrance with no stock leaves the home, the catalogue, the menu, the search and the
 * suggestions until it is back. Its own page stays up (shared links, Google) with the buy button saying «Sin stock».
 */
export const inStock = (list: Product[], cat: Map<string, Live> | null, as?: 'frasco' | 'decant') => list.filter((p) => hasStock(liveOf(cat, p.slug), as));

/** Products visible in the shop, with or without stock: the ones that have a page. For lists use `inStock`. */
export const visibleProducts = (cat: Map<string, Live> | null) => allProducts(cat).filter((p) => liveOf(cat, p.slug).active);

/** What can be bought now, fetching the catalogue (30 s cache). */
export async function getProducts() {
  const catalog = await getCatalog();
  return { catalog, products: inStock(visibleProducts(catalog), catalog) };
}

/** Up to three suggestions: the hand-picked ones, else same family, then same audience. */
export function relatedTo(p: Product, list: Product[]): Product[] {
  const others = list.filter((o) => o.slug !== p.slug);
  if (p.panelRelated?.length) {
    const chosen = p.panelRelated.map((s) => others.find((o) => o.slug === s)).filter((o): o is Product => !!o);
    if (chosen.length) return chosen.slice(0, 3);
  }
  const picked = builtInRelated(p).filter((r) => others.some((o) => o.slug === r.slug)).map((r) => others.find((o) => o.slug === r.slug)!);
  const rest = [
    ...others.filter((o) => p.family && o.family === p.family),
    ...others.filter((o) => o.gender === p.gender || o.gender === 'Unisex' || p.gender === 'Unisex'),
    ...others,
  ];
  const out = [...picked];
  for (const o of rest) { if (out.length >= 3) break; if (!out.includes(o)) out.push(o); }
  return out.slice(0, 3);
}
