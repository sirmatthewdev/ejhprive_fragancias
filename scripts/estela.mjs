import { createRequire } from 'module'; const sharp = createRequire(new URL('../package.json', import.meta.url))('sharp');
// node scripts/estela.mjs src/assets/img/estela.webp
// an original "perfume trail": luminous powder rising along the same curve the section draws (viewBox 1800×1200)
const W = 1800, H = 1200, out = process.argv[2];
let seed = 0x9e3779b9; const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // mulberry32
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
// the curve: same formula as Trazo.astro (keep in step)
const Y = (t) => 1040 - (t ** 1.08) * 750 - Math.sin(t * Math.PI * 2) * 14;
const P = (t) => { if (t <= 1) return [20 + t * 1522, Y(t)]; const u = t - 1; return [20 + t * 1522, Y(1) - 898 * u + 3000 * u * u]; };
const acc = new Float32Array(W * H);
const splat = (x, y, w) => { const xi = x | 0, yi = y | 0; if (x < 2 || y < 2 || xi >= W - 1 || yi >= H - 1) return; const fx = x - xi, fy = y - yi, i = yi * W + xi;
  acc[i] += w * (1 - fx) * (1 - fy); acc[i + 1] += w * fx * (1 - fy); acc[i + W] += w * (1 - fx) * fy; acc[i + W + 1] += w * fx * fy; };
const N = 4_200_000;
for (let k = 0; k < N; k++) {
  const t = Math.pow(rnd(), 0.8) * 1.16; // a bit denser toward the top, and past the summit
  const [x, y] = P(t), [x2, y2] = P(t + 0.002); let tx = x2 - x, ty = y2 - y; const L = Math.hypot(tx, ty); tx /= L; ty /= L;
  const nx = ty, ny = -tx; // normal pointing up-left (y down in image space → this points up)
  const fade = t > 1 ? Math.max(0, 1 - (t - 1) / 0.16) : Math.min(1, t / 0.08);
  const streak = 1 + 0.45 * Math.sin(t * 37 + Math.sin(t * 11) * 2) + 0.25 * Math.sin(t * 91);
  const up = rnd() < 0.78;
  const sig = up ? (18 + 150 * Math.pow(Math.min(t, 1.05), 1.25)) * streak : 7 + 30 * t;
  let o = Math.abs(gauss()) * sig; if (!up) o = -o;
  const drift = gauss() * (10 + 30 * t) + (up ? o * 0.55 : 0); // the powder leans back, like a cloud blown up the slope
  const px = x + nx * o - tx * drift, py = y + ny * o - ty * drift;
  const w = 0.055 * fade * (up ? Math.exp(-Math.abs(o) / (sig * 1.4)) : 1.1);
  splat(px, py, w);
}
// sparkles
for (let k = 0; k < 2600; k++) { const t = rnd() * 1.1, [x, y] = P(t); const o = Math.abs(gauss()) * (40 + 160 * t); splat(x - o * 0.35 + gauss() * 30, y - o, 0.5 + rnd() * 1.2); }
// tone map to a warm white; glow from a blurred copy
const base = Buffer.alloc(W * H); for (let i = 0; i < W * H; i++) base[i] = Math.round(255 * (1 - Math.exp(-acc[i] * 0.95)));
const glow = await sharp(base, { raw: { width: W, height: H, channels: 1 } }).blur(30).extractChannel(0).raw().toBuffer();
// EJH palette as a gradient map: night (the section's own background) → plum → violet → lilac → cream gold
const RAMP = [[0, [11, 9, 14]], [0.16, [38, 22, 52]], [0.38, [91, 58, 142]], [0.66, [201, 182, 228]], [1, [244, 233, 214]]];
const mapa = (v) => { for (let k = 1; k < RAMP.length; k++) { const [a, ca] = RAMP[k - 1], [b, cb] = RAMP[k]; if (v <= b) { const f = (v - a) / (b - a); return ca.map((c, j) => c + (cb[j] - c) * f); } } return RAMP.at(-1)[1]; };
const rgb = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) { const v = Math.min(1, base[i] / 255 + glow[i] / 255 * 0.3); const col = mapa(v); for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.max(0, Math.min(255, Math.round(col[c] + (rnd() - 0.5) * 3))); }
// a soft focus, baked in (a CSS blur would be redrawn while the section scrolls)
await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).blur(2.2).webp({ quality: 80 }).toFile(out);
console.log('ok');
