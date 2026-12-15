/**
 * Bakes the hero backdrop in each fragrance's tone: src/assets/img/fondo/hero-<slug>.webp.
 * The same photo filter + «color» blend that used to run live in CSS; baked, the GPU no longer recomputes it per frame.
 * Needs playwright (not a dependency of this project): node scripts/fondos-hero.mjs <path to a folder with node_modules/playwright>
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const { chromium } = createRequire(resolve(process.argv[2], 'x.js'))('playwright');
const sharp = createRequire(resolve('package.json'))('sharp');
const DIR = 'src/assets/img/fondo/';
const TONOS = {
  '9-pm': ['saturate(1.08) brightness(.84)', 'linear-gradient(180deg, rgb(120 80 200), rgb(150 100 220) 55%, rgb(226 170 80))', 0.18],
  khamrah: ['sepia(.35) saturate(1.3) hue-rotate(-12deg) brightness(.82)', 'linear-gradient(180deg, rgb(150 40 30), rgb(210 90 40) 60%, rgb(230 140 60))', 0.5],
  'odyssey-mandarin-sky': ['saturate(1.2) brightness(.86)', 'linear-gradient(180deg, rgb(30 95 140), rgb(40 120 160) 45%, rgb(242 138 30) 72%)', 0.5],
  'liquid-brun': ['sepia(.5) saturate(.95) brightness(.8)', 'linear-gradient(180deg, rgb(120 60 40), rgb(200 120 90) 60%, rgb(220 150 110))', 0.5],
  'yara-pink': ['saturate(1.1) brightness(.86)', 'linear-gradient(180deg, rgb(200 90 150), rgb(240 150 180) 55%, rgb(230 140 70))', 0.42],
};
const foto = readFileSync(DIR + 'hero-base.jpg'), m = await sharp(foto).metadata();
const w = Math.min(1920, m.width), h = Math.round((w * m.height) / m.width);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: w, height: h } });
for (const [slug, [filtro, tinte, forca]] of Object.entries(TONOS)) {
  await p.setContent(`<body style="margin:0"><div style="position:relative;isolation:isolate;width:${w}px;height:${h}px"><img style="display:block;width:100%;height:100%;filter:${filtro}" src="data:image/jpeg;base64,${foto.toString('base64')}"><span style="position:absolute;inset:0;mix-blend-mode:color;background:${tinte};opacity:${forca}"></span></div>`);
  await p.waitForFunction(() => document.images[0].complete);
  const r = await sharp(await p.screenshot()).webp({ quality: 88 }).toFile(`${DIR}hero-${slug}.webp`);
  console.log(slug, `${w}x${h}`, Math.round(r.size / 1024) + ' KB');
}
await b.close();
