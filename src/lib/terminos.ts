/**
 * Shipping and returns in words. The numbers come from the panel («Envíos y cambios»); src/config/site.ts only has
 * the ones used while the panel doesn't answer. Visible text and Google's structured data read the same object.
 */
import { RETURNS, SHIPPING } from '../config/site';

export interface Terms {
  carrier: string; costMin: number; costMax: number;
  /** 0 = no free shipping */
  freeOver: number;
  prepMin: number; prepMax: number; transitMin: number; transitMax: number; returnDays: number;
}
export const BUILT_IN_TERMS: Terms = {
  carrier: SHIPPING.carrier, costMin: SHIPPING.minCost, costMax: SHIPPING.maxCost, freeOver: SHIPPING.freeOver,
  prepMin: SHIPPING.prepHours[0], prepMax: SHIPPING.prepHours[1], transitMin: SHIPPING.transitDays[0], transitMax: SHIPPING.transitDays[1],
  returnDays: RETURNS.days,
};
export const termsOf = (d: any): Terms => {
  const out: Record<string, unknown> = { ...BUILT_IN_TERMS };
  for (const [k, v] of Object.entries(BUILT_IN_TERMS)) {
    const x = d?.[k];
    if (typeof v === 'number' ? typeof x === 'number' && x >= 0 : typeof x === 'string' && x.trim()) out[k] = typeof x === 'string' ? x.trim() : x;
  }
  return out as unknown as Terms;
};

const span = (a: number, b: number, sep: string) => (a === b ? `${a}` : `${a}${sep}${b}`);
const unit = (n: number, one: string, many: string) => (n === 1 ? one : many);
export const terms = (t: Terms) => ({
  ...t,
  /** «24–48 h» */
  prepShort: `${span(t.prepMin, t.prepMax, '–')} h`,
  /** «24 a 48 horas hábiles» */
  prep: `${span(t.prepMin, t.prepMax, ' a ')} ${unit(t.prepMax, 'hora hábil', 'horas hábiles')}`,
  /** «2 a 3 días» / «2–3 días» */
  transit: `${span(t.transitMin, t.transitMax, ' a ')} ${unit(t.transitMax, 'día', 'días')}`,
  transitShort: `${span(t.transitMin, t.transitMax, '–')} ${unit(t.transitMax, 'día', 'días')}`,
  /** «S/ 10–25» / «De S/ 10 a S/ 25» */
  costShort: `S/ ${span(t.costMin, t.costMax, '–')}`,
  cost: t.costMin === t.costMax ? `S/ ${t.costMin}` : `De S/ ${t.costMin} a S/ ${t.costMax}`,
  returns: `${t.returnDays} ${unit(t.returnDays, 'día', 'días')}`,
});
