/** The ingredients that float around each hero bottle (3D pieces + the two in front), in order:
 *  the first two go big beside the bottle, the next two lower (and in front of it), any extra only as the
 *  small far copies. Separate from notesOf() (product pages keep their notes); a perfume missing here falls
 *  back to notesOf.
 *
 *  Each one carries `peso`: how big it should read next to the others, by what it is. The hero sizes a piece
 *  by the square root of its cut-out's area (so a long cardamom pile or a tall lavender bunch take about the
 *  same room as a round fruit) times this weight: a whole fruit or a bouquet reads big, a spice smaller. */
import type { ImageMetadata } from 'astro';
import anis from '../assets/img/ingredientes/anis-estrellado.webp';
import canelaPolvo from '../assets/img/ingredientes/canela-en-polvo.webp';
import canela from '../assets/img/ingredientes/canela.webp';
import caramelo from '../assets/img/ingredientes/caramelo.webp';
import cardamomo from '../assets/img/ingredientes/cardamomo.webp';
import frutosSecos from '../assets/img/ingredientes/frutos-secos.webp';
import tonka from '../assets/img/ingredientes/haba-tonka.webp';
import lavanda from '../assets/img/ingredientes/lavanda.webp';
import mandarina from '../assets/img/ingredientes/mandarina.webp';
import mango from '../assets/img/ingredientes/mango.webp';
import manzana from '../assets/img/ingredientes/manzana-roja.webp';
import naranja from '../assets/img/ingredientes/naranja.webp';
import orquidea from '../assets/img/ingredientes/orquidea.webp';
import pitahaya from '../assets/img/ingredientes/pitahaya.webp';
import praline from '../assets/img/ingredientes/praline.webp';
import vainilla from '../assets/img/ingredientes/vainilla.webp';

export interface Ingrediente { img: ImageMetadata; peso: number }

// by kind (the art: Desktop/Files/Notas-perfumes-EJH-PRIVE/WebP-para-web, trimmed). Whole fruit and flowers read
// big; nuts, sweets and pods a little smaller; a single star anise smallest.
const I = {
  manzana: { img: manzana, peso: 0.95 },          // one apple with its leaf
  naranja: { img: naranja, peso: 0.86 },          // one orange with its leaf
  mandarina: { img: mandarina, peso: 0.9 },       // two segments
  mango: { img: mango, peso: 1 },                 // whole + cubed half
  pitahaya: { img: pitahaya, peso: 1 },           // whole + half
  orquidea: { img: orquidea, peso: 1.05 },        // a bloom and buds
  lavanda: { img: lavanda, peso: 1.05 },          // a bunch: thin stems, airy
  vainilla: { img: vainilla, peso: 1 },           // flower and pods
  canela: { img: canela, peso: 0.9 },             // a bundle of sticks
  canelaPolvo: { img: canelaPolvo, peso: 0.9 },   // sticks and a heap of powder
  cardamomo: { img: cardamomo, peso: 0.85 },      // pods and seeds
  tonka: { img: tonka, peso: 0.85 },              // tonka beans
  praline: { img: praline, peso: 0.74 },          // two praline bars
  frutosSecos: { img: frutosSecos, peso: 0.9 },   // a heap of nuts
  caramelo: { img: caramelo, peso: 0.85 },        // caramel cubes
  anis: { img: anis, peso: 0.75 },                // one star anise
} satisfies Record<string, Ingrediente>;

type Nota = keyof typeof I;
/** one floating note: x, y = centre as a share of the stage; tam = size as a share of its height; z = depth */
export interface Lugar { x: number; y: number; tam: number; z: number; gira?: number; vaiven?: number }
type Puesto = [Nota, Lugar];
/** grandes: the four notes around the bottle (top left, top right, bottom left, bottom right); chicas: small ones, far and
 *  turning (right, left, top, bottom); frente: the two that pass in front of the bottle (low left, mid right) */
interface Escena { grandes: [Nota, Nota, Nota, Nota]; chicas: [Nota, Nota, Nota, Nota]; frente: [Nota, Nota]; /** nudges the first note clear of a long title */ a?: Partial<Lugar> }

// by each perfume's own notes. No note sits next to a copy of itself
const HERO: Record<string, Escena> = {
  // manzana, canela, lavanda · vainilla, haba tonka
  '9-pm': { grandes: ['manzana', 'lavanda', 'canela', 'vainilla'], chicas: ['tonka', 'vainilla', 'canelaPolvo', 'manzana'], frente: ['tonka', 'canelaPolvo'] },
  // canela, nuez moscada · praliné · vainilla, haba tonka
  khamrah: { grandes: ['praline', 'canela', 'frutosSecos', 'vainilla'], chicas: ['frutosSecos', 'vainilla', 'tonka', 'canelaPolvo'], frente: ['canelaPolvo', 'tonka'] },
  // mandarina, naranja · caramelo · haba tonka
  'odyssey-mandarin-sky': { grandes: ['mandarina', 'naranja', 'caramelo', 'tonka'], chicas: ['caramelo', 'naranja', 'tonka', 'mandarina'], frente: ['naranja', 'mandarina'] },
  // canela, cardamomo · praliné · vainilla
  'liquid-brun': { grandes: ['praline', 'cardamomo', 'canela', 'vainilla'], chicas: ['canelaPolvo', 'cardamomo', 'anis', 'praline'], frente: ['cardamomo', 'anis'], a: { x: 0.412, y: 0.25 } },
  // orquídea, mandarina · frutas tropicales · vainilla
  'yara-pink': { grandes: ['orquidea', 'pitahaya', 'mango', 'mandarina'], chicas: ['vainilla', 'mandarina', 'mango', 'orquidea'], frente: ['vainilla', 'orquidea'], a: { x: 0.4 } },
};

export interface NotaPuesta extends Lugar, Ingrediente {}
/** the hero's floating notes for a perfume: wide and tall stage, and the two front ones */
export function escenaHero(slug: string): { ancha: NotaPuesta[]; alta: NotaPuesta[]; frente: [Ingrediente, Ingrediente] } | undefined {
  const e = HERO[slug];
  if (!e) return undefined;
  const [a, b, c, d] = e.grandes, [k1, k2, k3, k4] = e.chicas;
  const pon = (l: Puesto[]) => l.map(([n, p]) => ({ ...p, ...I[n] }));
  return {
    ancha: pon([
      [a, { x: 0.39, y: 0.3, tam: 0.25, z: -90, vaiven: 0.16, ...e.a }],
      [b, { x: 0.652, y: 0.31, tam: 0.24, z: -200, vaiven: 0.2 }],
      [c, { x: slug === 'yara-pink' ? 0.37 : 0.362, y: 0.755, tam: 0.205, z: 30, vaiven: 0.25 }],
      [d, { x: 0.655, y: 0.7, tam: 0.19, z: 30, vaiven: 0.3 }],
      [k1, { x: 0.715, y: 0.5, tam: 0.07, z: -40, gira: 0.12 }],
      [k2, { x: 0.33, y: 0.53, tam: 0.06, z: 10, gira: -0.1 }],
      [k3, { x: 0.59, y: 0.2, tam: 0.06, z: -170, gira: -0.12 }],
      [k4, { x: 0.585, y: 0.88, tam: 0.055, z: 50, gira: 0.12 }],
    ]),
    // phone: the bottle switcher runs down the right edge to 43% of the height, the notes stay under it
    alta: pon([
      [a, { x: 0.13, y: 0.42, tam: 0.16, z: -90, vaiven: 0.16 }],
      [b, { x: 0.87, y: 0.535, tam: 0.135, z: -200, vaiven: 0.2 }],
      [c, { x: 0.15, y: 0.69, tam: 0.11, z: 20 }],
      [d, { x: 0.86, y: 0.7, tam: 0.11, z: 30 }],
      [k2, { x: 0.09, y: 0.56, tam: 0.042, z: 10, gira: 0.14 }],
      [k3, { x: 0.27, y: 0.31, tam: 0.038, z: -160, gira: -0.12 }],
    ]),
    frente: [I[e.frente[0]], I[e.frente[1]]],
  };
}
