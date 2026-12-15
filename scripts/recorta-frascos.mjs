/**
 * Cut-outs of the clear-glass bottles from their own studio photos: node scripts/recorta-frascos.mjs
 * A colour key eats clear glass (it is the backdrop's colour), so the outline is drawn by hand on the 1200×1500 photo.
 * Inside it the clear glass gets contrast and a touch of transparency, so it sits in the dark scenes.
 */
import sharp from 'sharp';
const P = (pts, r) => `<path d="M${pts.map((p) => p.join(',')).join(' L')} Z" fill="#fff" stroke="#fff" stroke-width="${r * 2}" stroke-linejoin="round"/>`;
// points are the outline's corners moved in by r (the round stroke gives the corner radius back)
const F = {
  khamrah: { foto: 'product-khamrah', fondo: 246, forma: P([[329, 389], [869, 389], [870, 668], [328, 668]], 6) + P([[324, 679], [875, 680], [875, 1084], [520, 1111], [326, 1074]], 6), solido: '<rect x="616" y="820" width="162" height="184"/>' },
  'khamrah-qahwa': { foto: 'product-qahwa', fondo: 246, forma: P([[330, 386], [868, 386], [868, 666], [330, 666]], 6) + P([[330, 679], [870, 677], [870, 1070], [712, 1115], [331, 1092]], 6), solido: '<rect x="434" y="819" width="163" height="185"/>' },
  '9-pm': { foto: 'product-ninepm', fondo: 239, forma: '<circle cx="609" cy="379" r="90"/><rect x="553" y="446" width="113" height="32"/><path d="M470,473 H746 Q791,476 791,524 L789,1136 Q788,1185 742,1186 H474 Q428,1185 427,1136 L425,524 Q425,476 470,473 Z"/>', solido: '<circle cx="609" cy="379" r="92"/><rect x="550" y="444" width="119" height="30"/><rect x="456" y="502" width="306" height="648" rx="36"/>' },
};
const W = 1200, H = 1500;
const mascara = (s) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><g fill="#fff">${s}</g></svg>`)).blur(0.5).extractChannel(0).raw().toBuffer();
for (const [slug, f] of Object.entries(F)) {
  const [rgb, m, s] = await Promise.all([sharp(`src/assets/img/${f.foto}.jpg`).removeAlpha().raw().toBuffer(), mascara(f.forma), mascara(f.solido)]);
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]], claro = Math.min(...c) / f.fondo;
    // the closer to the backdrop, the clearer the glass; printed labels and metal stay solid
    const k = Math.min(1, Math.max(0, (claro - 0.5) / 0.5)) * (1 - s[i] / 255), a = 1 - 0.14 * k;
    // clear glass photographed on white is all light tones: deepen the mid ones so facets and sparkles read on a dark scene
    for (let n = 0; n < 3; n++) { const v = c[n] / 255; out[i * 4 + n] = 255 * (v * (1 - k) + Math.min(1, (c[n] / (f.fondo + 4)) ** 3.2) * k); }
    out[i * 4 + 3] = m[i] * a;
  }
  const r = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png({ compressionLevel: 9 }).toFile(`src/assets/img/cut/${slug}.png`);
  console.log(slug, `${r.width}x${r.height}`, Math.round(r.size / 1024) + ' KB');
}
