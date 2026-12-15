/**
 * Real customer testimonials for the «Del frasco a tu puerta» section (home). ONLY real ones, with the customer's
 * permission: copy them as written (WhatsApp, Instagram, a Google review), first name + initial of the surname.
 * Never invent or edit one: a made-up review is misleading advertising (and Indecopi can fine it).
 *
 * Each one hangs from a flag of the trail, in order: the first goes on step 1, the second on step 2…
 * Up to 7 (one per step). With none, the cards show only the steps.
 */
export interface Testimonio {
  /** the customer's words, as written */
  texto: string;
  /** "Andrea P." */
  nombre: string;
  /** district or city, e.g. "Miraflores, Lima" or "Arequipa" */
  lugar: string;
  /** slug of the perfume they bought (src/data/products.ts), for the «Usa:» link; optional */
  producto?: string;
}

export const TESTIMONIOS: Testimonio[] = [
  // { texto: '…', nombre: 'Andrea P.', lugar: 'Miraflores, Lima', producto: 'yara-pink' },
];
