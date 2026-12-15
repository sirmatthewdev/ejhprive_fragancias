/**
 * Bottle cut-outs (transparent PNG) for the home scenes, keyed by product slug, plus each fragrance's
 * own world: its light, its air (particles) and the ingredients that float around the bottle in the hero.
 * A product without a cut-out (e.g. one created only in the panel) falls back to its photo.
 */
import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/img/cut/*.png', { eager: true });
const CUTS: Record<string, ImageMetadata> = Object.fromEntries(
  Object.entries(files).map(([path, mod]) => [path.split('/').pop()!.replace('.png', ''), mod.default]),
);
export const cutoutOf = (slug: string): ImageMetadata | undefined => CUTS[slug];
/** one shared size for every big cut-out on the home (hero, star, strip, close): the same URL, downloaded once */
export const CUT = { quality: 78, format: 'webp' as const, width: (img: ImageMetadata) => Math.min(600, img.width) };

// ingredient cut-outs: notes/<slug>-<n>.webp (n = 1..4), generated for EJH
const noteFiles = import.meta.glob<{ default: ImageMetadata }>('../assets/img/notes/*.webp', { eager: true });
const NOTES: Record<string, ImageMetadata[]> = {};
for (const [path, mod] of Object.entries(noteFiles).sort(([a], [b]) => a.localeCompare(b))) {
  const m = path.split('/').pop()!.match(/^(.*)-(\d)\.webp$/);
  if (m) (NOTES[m[1]] ??= []).push(mod.default);
}
export const notesOf = (slug: string): ImageMetadata[] => NOTES[slug] ?? [];

/** glow = the light behind the bottle; deep = the bottom of the stage. Always on top of onyx. */
export interface Tone { glow: string; deep: string }
/** brasas: embers rising · polvo: gold dust · nieve: ice crystals falling · luces: soft citrus bokeh · petalos: pink drifting petals */
export type Air = 'brasas' | 'polvo' | 'nieve' | 'luces' | 'petalos';
export interface World extends Tone { aura: string; mist: string; air: Air; spark: string }

const WORLDS: Record<string, World> = {
  khamrah: { glow: '#b8642a', deep: '#1a0c08', aura: '#e0a050', mist: '#2a140a', air: 'brasas', spark: '#ffb469' },
  'khamrah-qahwa': { glow: '#8a5a32', deep: '#150d09', aura: '#c08a52', mist: '#20120a', air: 'brasas', spark: '#e7a86a' },
  '9-pm': { glow: '#6a4a9c', deep: '#0e0916', aura: '#c9b6e4', mist: '#160d22', air: 'polvo', spark: '#e9d9a8' },
  'odyssey-mandarin-sky': { glow: '#d4762a', deep: '#0a1420', aura: '#3a9ad0', mist: '#0d1a26', air: 'luces', spark: '#ffb45e' },
  'odyssey-spectra': { glow: '#8a3fa0', deep: '#140a19', aura: '#e0a040', mist: '#1a0d20', air: 'luces', spark: '#f0c070' },
  'hawas-ice': { glow: '#3f7fc0', deep: '#08101a', aura: '#a8d4f0', mist: '#0e1a28', air: 'nieve', spark: '#e6f4ff' },
  'asad-clasico': { glow: '#a8873a', deep: '#14100a', aura: '#e0b860', mist: '#1c150a', air: 'brasas', spark: '#ffc870' },
  'asad-bourbon': { glow: '#9a5a2e', deep: '#170d08', aura: '#d09060', mist: '#1e1009', air: 'polvo', spark: '#f0c090' },
  'club-de-nuit-intense-man': { glow: '#5a5a66', deep: '#0b0b0e', aura: '#b0b0c0', mist: '#141418', air: 'polvo', spark: '#d8d8e4' },
  'yara-pink': { glow: '#c07898', deep: '#1a0c14', aura: '#f0b0c8', mist: '#24101a', air: 'petalos', spark: '#ffc4d8' },
  'liquid-brun': { glow: '#b06a4a', deep: '#170c09', aura: '#e8a878', mist: '#22120c', air: 'brasas', spark: '#ffbe8a' },
};
const HOUSE: World = { glow: '#5b3a8e', deep: '#120c18', aura: '#c9b6e4', mist: '#160d20', air: 'polvo', spark: '#e9d9a8' };
export const worldFor = (slug: string): World => WORLDS[slug] ?? HOUSE;
export const toneFor = (slug: string): Tone => { const w = worldFor(slug); return { glow: w.glow, deep: w.deep }; };
