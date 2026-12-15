/** Facts about the shop, counted from the panel: houses, fragrances and formats that can be bought now, and its terms. */
import { SITE } from '../config/site';
import { getProducts, getSettings, hasStock, housesOf } from './catalog';
import { liveOf } from './cms';
import { getHome } from './home';
import { joinAnd } from './seo';
import { terms } from './terminos';

export async function getFacts() {
  const [{ catalog, products }, home, settings] = await Promise.all([getProducts(), getHome(), getSettings()]);
  const sold = products.map((p) => liveOf(catalog, p.slug).available);
  const decants = (['3', '5'] as const).filter((f) => sold.some((a) => a[f]));
  const bottles = products.some((p) => hasStock(liveOf(catalog, p.slug), 'frasco'));
  const houses = housesOf(products, home.brandList);
  const list = joinAnd(houses);
  const decantText = decants.length ? `decants de ${decants.join(' y ')} ml` : '';
  const bottleText = bottles ? 'frascos de 100 ml' : '';
  const formatText = [decantText, bottleText].filter(Boolean).join(' y ');
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    houses, houseList: list,
    fragrances: products.length,
    formats: decants.length + Number(bottles),
    formatText: cap(formatText), decantText: cap(decantText),
    terms: terms(settings.terms),
    /** default description of every page and of the shop in Google's data */
    description: list ? `Perfumería árabe 100% original en Perú: ${list}${formatText ? `, en ${[bottleText, decantText].filter(Boolean).join(' y ')}` : ''}.` : SITE.description,
  };
}
export type Facts = Awaited<ReturnType<typeof getFacts>>;
