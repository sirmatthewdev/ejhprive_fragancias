/**
 * The hero's 3D air: the ingredients of each fragrance float around the bottle as real 3D pieces.
 * Each piece is a subdivided plane pushed out by a relief map made from its own cut-out (a dome from the
 * silhouette plus a little of the photo's light), lit by a light that moves with the pointer and the clock,
 * with a rim light on the edges. The camera leans with the pointer; pieces sway and turn on X/Y, and when a
 * world arrives they fly in from deep behind.
 * It runs in its own thread (entorno3d.worker.ts, started by entorno3d.cliente.ts): nothing the page does — a slide
 * change, the scroll, a script — can hold its frames. So no DOM here: size, pointer and colours come in as messages.
 */
import * as THREE from 'three';

/** tam: share of the stage height. With peso, the piece is sized by the square root of its area times peso
 *  (same room for a long, a tall or a round cut-out); without it, by its height (older art). */
export interface Pieza { src: string; x: number; y: number; tam: number; z: number; gira?: number; vaiven?: number; peso?: number }
export interface MundoDef { pecas: { ancha: Pieza[]; alta: Pieza[] }; borde: [number, number, number]; /** relief depth, share of the piece's short side (default .22) */ relevo?: number }
/** a world drawn from one atlas + relief map + backdrop (local reference set, public/_ref/mundos.json) */
export interface Flota { x: number; y: number; tam: number; z: number; gira?: number; vaiven?: number; con?: string }
export interface MundoAtlas {
  img: string; atlas: [number, number]; original: [number, number]; base: number; horizonte: number;
  luz: { humo: number[]; brillo: number[]; borde: number[]; agua: number; titila: number };
  piezas: Record<string, [number, number, number, number, number, number, number]>;
  ancha: { flotan: [string, Flota][]; orillas: [string, number, number][]; escalaOrillas?: number };
  alta: { flotan: [string, Flota][]; orillas: [string, number, number][]; escalaOrillas?: number };
  base_url: string;
  /** the page already shows a backdrop photo: draw only the pieces */
  semFundo?: boolean;
}

const DIST = 1300; // camera distance: at z = 0 one unit is one CSS pixel
const MARGEM = 72; // the canvas overflows the stage by this much on each side (parallax room)

const VS = `
  uniform sampler2D uVol; uniform float uAlto; uniform vec4 uRect; varying vec2 vUv; varying mat3 vR;
  void main() {
    vUv = uRect.xy + uv * uRect.zw;
    mat3 r = mat3(modelViewMatrix); vR = mat3(normalize(r[0]), normalize(r[1]), normalize(r[2]));
    vec3 p = position; p.z += (texture2D(uVol, vUv).b - 0.5) * uAlto;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const FS = `
  uniform sampler2D uCor; uniform sampler2D uVol; uniform float uAlfa; uniform float uSombra; uniform float uBorra; uniform vec3 uLuz; uniform vec3 uBorde; uniform float uBordeK; uniform float uTono; varying vec2 vUv; varying mat3 vR;
  void main() {
    vec4 c = texture2D(uCor, vUv, uBorra);
    if (c.a < 0.02) discard;
    vec2 xy = texture2D(uVol, vUv).rg * 2.0 - 1.0;
    vec3 n = vec3(xy, sqrt(max(0.05, 1.0 - dot(xy, xy))));
    vec3 g = normalize(vR * n);
    // at rest the piece keeps the light of its photo; as it turns, the change of light runs over it
    vec3 l = normalize(vec3(-0.45, 0.6, 0.66));
    float dif = dot(g, normalize(uLuz)) - dot(n, l);
    vec3 cor = c.rgb * clamp(1.0 + 0.6 * dif, 0.66, 1.22); // above that the pale petals burn out
    cor *= mix(vec3(1.0), uBorde, uTono); // a little of the scene's light over every piece
    cor += uBorde * pow(1.0 - clamp(g.z, 0.0, 1.0), 3.0) * uBordeK * smoothstep(0.6, 1.0, c.a);
    gl_FragColor = vec4(cor * uSombra, c.a * uAlfa);
  }`;

const VS_FUNDO = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS_FUNDO = `
  uniform sampler2D uCor; uniform float uT; uniform float uAlfa; uniform float uAlta; uniform vec3 uHumo; uniform vec3 uBrillo; uniform float uAgua; uniform float uTitila; varying vec2 vUv;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y); }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { v += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
  void main() {
    vec2 u = vUv;
    float agua = smoothstep(uAgua, uAgua * 0.37, u.y);
    u.x += agua * sin(u.y * 260.0 + uT * 2.2) * 0.0016 + agua * sin(u.y * 90.0 - uT * 1.3) * 0.0012;
    vec3 c = texture2D(uCor, u).rgb;
    float luma = max(c.r, max(c.g, c.b));
    c *= 1.12 + 0.3 * uTitila * smoothstep(0.4, 0.85, luma) * smoothstep(uAgua - 0.03, uAgua + 0.03, vUv.y) * sin(uT * 2.2 + n(vUv * vec2(90.0, 50.0)) * 14.0);
    vec2 q = vec2(vUv.x * 4.2, vUv.y * 3.0);
    float f = fbm(q + vec2(-uT * 0.07, -uT * 0.05) + 0.8 * fbm(q * 0.8 + uT * 0.03));
    float humo = smoothstep(0.44, 0.88, f) * smoothstep(0.6, 0.05, vUv.y) * (0.45 + 0.55 * smoothstep(0.5, 0.12, vUv.y));
    c += uHumo * humo * 0.3;
    vec2 d = (vUv - vec2(0.5, 0.52)) * vec2(1.78, 1.0);
    c += uBrillo * exp(-dot(d, d) * 14.0) * (0.3 + 0.05 * sin(uT * 0.9));
    c *= mix(1.0, smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.8, vUv.y), uAlta);
    c = clamp(c, 0.0, 1.0) * uAlfa;
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;

/** where each piece of an atlas world goes for a canvas of w x h (pieces on the floor edges + floating ones) */
function arruma(e: MundoAtlas, w: number, h: number, alta: boolean) {
  const iw = w - 2 * MARGEM, ih = h - 2 * MARGEM, s = alta ? e.alta : e.ancha, [ow, oh] = e.original;
  const d = Math.max(iw / ow, ih / oh) * (s.escalaOrillas || 1);
  const pecas: { nome: string; x: number; y: number; esc: number; z: number; orilla?: number; gira?: number; vaiven?: number; con?: string }[] = [];
  for (const [nome, lado, z] of s.orillas) {
    const [, , pw, ph, px, py] = e.piezas[nome], cx = px + pw / 2, cy = py + ph / 2;
    pecas.push({ nome, x: MARGEM + (lado > 0 ? iw - (ow - cx) * d : cx * d) + lado * 34 * d, y: MARGEM + ih * 0.965 + (cy - e.base) * d, esc: d, z, orilla: lado });
  }
  for (const [nome, f] of s.flotan) pecas.push({ ...f, nome, x: MARGEM + f.x * iw, y: MARGEM + f.y * ih, esc: (f.tam * ih) / e.piezas[nome][3] });
  const k = alta ? (iw * 2.3) / ow : Math.max(iw / ow, ih / oh) * 1.12;
  return { pecas, fundo: { w: ow * k, h: oh * k, x: w / 2, y: alta ? MARGEM + ih * 0.6 - (e.horizonte / oh - 0.5) * oh * k : MARGEM + ih - (oh * k) / 2 + ih * 0.03, alta } };
}

/** one box-blur pass over `filas` lines of `n` values (paso: between values, salto: between lines) */
function desenfoca(a: Float32Array, n: number, filas: number, r: number, paso: number, salto: number) {
  const linea = new Float32Array(n), d = 2 * r + 1;
  for (let f = 0; f < filas; f++) {
    const o = f * salto; let s = 0;
    for (let i = 0; i < n; i++) linea[i] = a[o + i * paso];
    for (let i = -r; i <= r; i++) if (i >= 0 && i < n) s += linea[i];
    for (let i = 0; i < n; i++) { a[o + i * paso] = s / d; s += (i + r + 1 < n ? linea[i + r + 1] : 0) - (i - r >= 0 ? linea[i - r] : 0); }
  }
}

/** relief map from a cut-out: rg = normal, b = height (a soft dome from the silhouette + some of the photo's light) */
const lienzo = (w: number, h: number) => {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return { cv, c: cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D };
};
function volumen(img: ImageBitmap): THREE.CanvasTexture {
  const S = 112, k = S / Math.max(img.width, img.height);
  const w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
  const { cv, c } = lienzo(w, h);
  c.drawImage(img, 0, 0, w, h);
  const foto = c.getImageData(0, 0, w, h).data;
  // the silhouette, blurred: the further from the edge, the higher
  // blurred here, not with ctx.filter: Safari ignores it and the relief would be a cliff
  const dome = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) dome[i] = foto[i * 4 + 3] / 255;
  const radio = Math.max(2, Math.round(Math.min(w, h) * 0.1));
  for (let paso = 0; paso < 3; paso++) { desenfoca(dome, w, h, radio, 1, w); desenfoca(dome, h, w, radio, w, 1); }
  const H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = foto[i * 4 + 3] / 255;
    const luma = (foto[i * 4] * 0.3 + foto[i * 4 + 1] * 0.59 + foto[i * 4 + 2] * 0.11) / 255;
    H[i] = a * (Math.pow(dome[i], 0.6) * 0.85 + (luma - 0.5) * 0.15);
  }
  const out = c.createImageData(w, h), K = 6;
  const at = (x: number, y: number) => H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = -(at(x + 1, y) - at(x - 1, y)) * K, ny = (at(x, y + 1) - at(x, y - 1)) * K;
    const l = Math.hypot(nx, ny); if (l > 0.95) { nx *= 0.95 / l; ny *= 0.95 / l; }
    const i = (y * w + x) * 4;
    out.data[i] = (nx * 0.5 + 0.5) * 255; out.data[i + 1] = (ny * 0.5 + 0.5) * 255; out.data[i + 2] = (0.5 + dome[y * w + x] * 0.45) * 255; /* only the soft dome moves the mesh: a step at the silhouette tears the edges */ out.data[i + 3] = 255;
  }
  c.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv as HTMLCanvasElement);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// decoded off the thread, once upright (for the relief) and once flipped (textures from a bitmap can't be flipped on upload)
const carrega = async (src: string) => {
  const blob = await (await fetch(src)).blob();
  return Promise.all([createImageBitmap(blob), createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })]);
};

/** the stage: canvas size in CSS px, device pixel ratio, phone layout, touch (no pointer to follow) */
export interface Medidas { w: number; h: number; dpr: number; alta: boolean; toque: boolean }

export function motor3d(canvas: HTMLCanvasElement | OffscreenCanvas, inicio: Medidas) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvas as HTMLCanvasElement, alpha: true, antialias: false /* the edges come from each cut-out's alpha: multisampling only cost GPU time */, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.setClearColor(0, 0);
  const cena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 1, 10, 4000);
  const luz = { value: new THREE.Vector3(-0.45, 0.6, 0.66) };
  const geo = new THREE.PlaneGeometry(1, 1, 28, 28);
  const loader = new THREE.TextureLoader();
  const RECT_TODO = new THREE.Vector4(0, 0, 1, 1);
  const cache = new Map<string, Promise<{ cor: THREE.Texture; vol: THREE.Texture; w: number; h: number }>>();
  // reliefs are computed one per task, so a world being built never holds a frame for long
  let turno: Promise<unknown> = Promise.resolve();
  const enTurno = () => (turno = turno.then(() => new Promise((r) => setTimeout(r, 12))));
  const peca = (src: string) => {
    if (!cache.has(src)) cache.set(src, carrega(src).then(async ([img, girada]) => {
      await enTurno();
      const cor = new THREE.Texture(girada as unknown as HTMLImageElement); cor.flipY = false; cor.anisotropy = 4; cor.needsUpdate = true;
      return { cor, vol: volumen(img), w: img.width, h: img.height };
    }));
    return cache.get(src)!;
  };

  /** one floating or floor piece, in canvas pixels (x, y = centre; esc = px per source px) */
  interface Lugar { x: number; y: number; esc: number; z: number; orilla?: number; gira?: number; vaiven?: number }
  interface Malha { m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; w: number; h: number; f: number; v: number; i: number; lugar: Lugar; par?: Malha }
  interface Grupo { id: string; g: THREE.Group; malhas: Malha[]; fundo?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; alfa: number; alvo: number; entrada: number; arruma: () => void }
  const grupos = new Map<string, Grupo>();
  let W = 0, H = 0, alta = false, semilla = 5;
  const rnd = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;

  const material = (cor: THREE.Texture, vol: THREE.Texture, rect: THREE.Vector4, alto: number, borde: number[], bordeK: number) => new THREE.ShaderMaterial({
    uniforms: {
      uCor: { value: cor }, uVol: { value: vol }, uRect: { value: rect }, uAlto: { value: alto }, uAlfa: { value: 0 },
      uSombra: { value: 1 }, uBorra: { value: 0 }, uLuz: luz, uBorde: { value: new THREE.Vector3(...borde) }, uBordeK: { value: bordeK }, uTono: { value: bordeK > 0.2 ? 0.16 : 0 },
    },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: false,
  });
  const profundidade = (mm: Malha, ordem: number) => {
    const { z, orilla } = mm.lugar, u = mm.m.material.uniforms;
    mm.m.renderOrder = orilla ? ordem : 100 + z;
    u.uSombra.value = (orilla ?? 0) < 0 ? 0.68 : z < -150 ? 0.72 : z < -50 ? 0.9 : 1;
    u.uBorra.value = z < -150 ? 0.6 : 0;
  };

  // our worlds: one cut-out per piece, relief made in the browser
  async function montaSimples(id: string, def: MundoDef): Promise<Grupo> {
    const g = new THREE.Group();
    const T = Object.fromEntries(await Promise.all([...new Set([...def.pecas.ancha, ...def.pecas.alta].map((p) => p.src))].map(async (s) => [s, await peca(s)] as const)));
    const malhas: Malha[] = [];
    const gr: Grupo = { id, g, malhas, alfa: 0, alvo: 0, entrada: 0, arruma: () => {
      for (const mm of malhas) g.remove(mm.m);
      malhas.length = 0;
      const iw = W - 2 * MARGEM, ih = H - 2 * MARGEM;
      (alta ? def.pecas.alta : def.pecas.ancha).forEach((p, i) => {
        const t = T[p.src];
        const m = new THREE.Mesh(geo, material(t.cor, t.vol, RECT_TODO, Math.min(t.w, t.h) * (def.relevo ?? 0.22), def.borde, 0.5));
        m.frustumCulled = false; g.add(m);
        const mm: Malha = { m, w: t.w, h: t.h, f: rnd() * 6.28, v: 0.75 + rnd() * 0.5, i, lugar: { x: MARGEM + p.x * iw, y: MARGEM + p.y * ih, esc: p.peso ? (p.tam * ih * p.peso) / Math.sqrt(t.w * t.h) : (p.tam * ih) / t.h, z: p.z, gira: p.gira, vaiven: p.vaiven } };
        profundidade(mm, i); malhas.push(mm);
      });
    } };
    gr.arruma(); cena.add(g); grupos.set(id, gr);
    return gr;
  }

  // atlas worlds: backdrop with water, smoke and glow, pieces from one atlas + relief map, floor pieces on the edges
  async function montaAtlas(id: string, e: MundoAtlas): Promise<Grupo> {
    const url = (k: string) => `${e.base_url}${e.img}-${k}.webp`;
    const [cor, vol, fundoTex] = await Promise.all([url('piezas'), url('volumen'), ...(e.semFundo ? [] : [url('fondo')])].map((u) => loader.loadAsync(u)));
    cor.anisotropy = 4; // used as stored, like the reference: no sRGB decode
    const conFundo = !e.semFundo && !!fundoTex;
    const g = new THREE.Group();
    const fundo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uCor: { value: fundoTex }, uT: { value: 0 }, uAlfa: { value: 0 }, uAlta: { value: 0 }, uHumo: { value: new THREE.Vector3(...e.luz.humo) }, uBrillo: { value: new THREE.Vector3(...e.luz.brillo) }, uAgua: { value: e.luz.agua }, uTitila: { value: e.luz.titila } },
      vertexShader: VS_FUNDO, fragmentShader: FS_FUNDO, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    }));
    fundo.renderOrder = -1000; if (conFundo) g.add(fundo);
    const [aw, ah] = e.atlas;
    const porNome: Record<string, Malha> = {};
    for (const [nome, [rx, ry, rw, rh, , , alto]] of Object.entries(e.piezas)) {
      const m = new THREE.Mesh(geo, material(cor, vol, new THREE.Vector4(rx / aw, 1 - (ry + rh) / ah, rw / aw, rh / ah), alto * 0.9, e.luz.borde, 0.07));
      m.frustumCulled = false; m.visible = false; g.add(m);
      porNome[nome] = { m, w: rw, h: rh, f: rnd() * 6.28, v: 0.75 + rnd() * 0.5, i: 0, lugar: { x: 0, y: 0, esc: 0, z: 0 } };
    }
    const malhas: Malha[] = [];
    const gr: Grupo = { id, g, malhas, fundo, alfa: 0, alvo: 0, entrada: 0, arruma: () => {
      const r = arruma(e, W, H, alta);
      for (const mm of Object.values(porNome)) mm.m.visible = false;
      malhas.length = 0;
      r.pecas.forEach((p, i) => {
        const base = porNome[p.nome];
        const mm: Malha = { ...base, i, lugar: { x: p.x, y: p.y, esc: p.esc, z: p.z, orilla: p.orilla, gira: p.gira, vaiven: p.vaiven }, par: p.con ? porNome[p.con] : undefined };
        mm.m.visible = true; profundidade(mm, i); malhas.push(mm);
      });
      const k = 1720 / DIST;
      fundo.position.set((r.fundo.x - W / 2) * k, (H / 2 - r.fundo.y) * k, -420);
      fundo.scale.set(r.fundo.w * k, r.fundo.h * k, 1);
      fundo.material.uniforms.uAlta.value = r.fundo.alta ? 1 : 0;
    } };
    gr.arruma(); cena.add(g); grupos.set(id, gr);
    return gr;
  }

  // ---- gold dust: one draw call, moved entirely by the vertex shader (it was a full-screen 2D canvas redrawn and
  // uploaded on every frame)
  const polvo = { uT: { value: 0 }, uDens: { value: 0 }, uTam: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 } };
  const polvoMat = new THREE.ShaderMaterial({
    uniforms: polvo, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      attribute vec4 aD; attribute vec2 aE; uniform float uT; uniform float uDens; uniform vec2 uTam; uniform float uPx; varying float vA; varying float vS;
      void main() {
        float y = fract(aD.y + uT * aD.z / uTam.y), x = fract(aD.x + sin(uT * aE.x + aD.w * 6.28) * 18.0 / uTam.x);
        gl_Position = vec4(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
        vA = position.y * smoothstep(0.0, 0.08, uDens - aE.y); vS = step(2.0, position.x);
        gl_PointSize = max(1.5, position.x * 2.0 * uPx);
      }`,
    fragmentShader: `varying float vA; varying float vS;
      void main() { if (vA <= 0.0) discard; float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(0.925, 0.84, 0.667, vA * mix(smoothstep(1.0, 0.6, d), pow(max(0.0, 1.0 - d), 1.6), vS)); }`,
  });
  let granos: THREE.Points | null = null;
  const ponPolvo = () => {
    if (granos) { cena.remove(granos); granos.geometry.dispose(); }
    const n = Math.round((W * H) / 7600), pos = new Float32Array(n * 3), d = new Float32Array(n * 4), e = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const perto = Math.random() < 0.06, q = (a: number, b: number) => a + Math.random() * (b - a);
      pos[i * 3] = perto ? q(3.4, 5.4) : q(0.6, 1.6); pos[i * 3 + 1] = perto ? q(0.25, 0.5) : q(0.45, 0.95);
      d.set([Math.random(), Math.random(), perto ? q(40, 62) : q(14, 42), Math.random()], i * 4); e.set([q(0.3, 1.2), Math.random()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(d, 4)); g.setAttribute('aE', new THREE.BufferAttribute(e, 2));
    granos = new THREE.Points(g, polvoMat); granos.frustumCulled = false; granos.renderOrder = -900; cena.add(granos);
    polvo.uTam.value.set(W, H); polvo.uPx.value = renderer.getPixelRatio();
  };

  let medidas = inicio, calidad = 1;
  const nitidez = () => Math.min(1.5, medidas.dpr, Math.sqrt(2.6e6 / (W * H))) * calidad;
  const mede = () => {
    const { w, h } = medidas;
    if (!w || (w === W && Math.abs(h - H) < 120)) return !!W;
    W = w; H = h; alta = medidas.alta;
    // a pixel budget: on a dense or very large screen the pieces don't need every physical pixel, the frame rate does
    renderer.setPixelRatio(nitidez());
    renderer.setSize(W, H, false);
    ponPolvo();
    cam.aspect = W / H; cam.fov = (2 * Math.atan(H / 2 / DIST) * 180) / Math.PI; cam.updateProjectionMatrix();
    for (const g of grupos.values()) g.arruma();
    return true;
  };

  const alvoPtr = new THREE.Vector2(), ptr = new THREE.Vector2();
  let reloj = 0, antes = 0;

  function anima(gr: Grupo, t: number) {
    const r = t - gr.entrada, alto = H - 144;
    if (gr.fundo) { gr.fundo.material.uniforms.uT.value = t; gr.fundo.material.uniforms.uAlfa.value = gr.alfa; }
    for (const n of gr.malhas) {
      const { m } = n, L = n.lugar, u = m.material.uniforms;
      const c = Math.min(1, Math.max(0, (r - 0.1 - n.i * 0.055) / 1.5)), l = 1 - (1 - c) ** 4;
      u.uAlfa.value = Math.min(1, c * 3) * gr.alfa;
      const a = (DIST - L.z) / DIST;
      const x = (L.x - W / 2) * a, y = (H / 2 - L.y) * a, esc = L.esc * a;
      if (L.orilla) {
        m.position.set(x + L.orilla * (1 - l) * 220, y - (1 - l) * 120, L.z);
        m.rotation.set(0, Math.sin(t * 0.5 + n.f) * 0.05 - ptr.x * 0.05, 0);
      } else {
        const f = (n.par ?? n).f, v = (n.par ?? n).v;
        const oy = Math.sin(t * 0.8 * v + f) * 0.02 + Math.sin(t * 0.37 * v + f * 2) * 0.011, ox = Math.cos(t * 0.5 * v + f) * 0.011;
        m.position.set(x * (0.25 + 0.75 * l) + ox * alto, y * (0.4 + 0.6 * l) + oy * alto, L.z + Math.sin(t * 0.45 * v + f) * 45 - (1 - l) * 700);
        m.rotation.set(
          Math.sin(t * 0.55 * v + f) * 0.26 - ptr.y * 0.16,
          Math.sin(t * 0.62 * v + f + 1.3) * (L.vaiven ?? 0.4) + ptr.x * 0.2 + (1 - l) * 1.4,
          L.gira ? f + t * L.gira * 2.2 : Math.sin(t * 0.4 * v + f) * 0.12 + (1 - l) * 0.8,
        );
      }
      m.scale.set(n.w * esc, n.h * esc, esc);
    }
  }

  // Always every frame. When the machine can't keep up the picture gets a little softer (fewer pixels), never choppier:
  // the average over the last frames decides, one step at a time, and what was given up is not asked for again.
  let cuenta = { n: 0, peor: 0, lentos: 0 };
  let media = 16.7, seguidos = 0, dens = 0, densA = 0, densS = 1;
  const ajusta = (ms: number) => {
    media += (Math.min(60, ms) - media) * 0.06;
    if (++seguidos < 50 || media < 21 || calidad < 0.55) return;
    calidad *= 0.8; seguidos = 0; media = 16.7;
    renderer.setPixelRatio(nitidez()); polvo.uPx.value = renderer.getPixelRatio();
  };
  const quadro = (agora: number) => {
    if (!ligado) return;
    pedido = requestAnimationFrame(quadro);
    const ms = antes ? agora - antes : 16.7; antes = agora;
    if (!listo || !mede()) return;
    cuenta.n++; cuenta.peor = Math.max(cuenta.peor, ms); if (ms > 25) cuenta.lentos++;
    if (ms < 250) ajusta(ms); // longer gaps are a hidden tab or a sleeping machine, not load
    // the clock never jumps: after a pause the pieces go on from where they were instead of leaping ahead
    const dt = Math.min(0.034, ms / 1000), t = (reloj += dt), suave = (k: number) => 1 - Math.exp(-dt * k);
    if (medidas.toque) alvoPtr.set(Math.sin(t * 0.45) * 0.6, Math.cos(t * 0.37) * 0.4);
    ptr.lerp(alvoPtr, suave(3));
    cam.position.set(ptr.x * 60, ptr.y * 34, DIST); cam.lookAt(0, 0, 0);
    luz.value.x = -0.45 + ptr.x * 0.7 + Math.sin(t * 0.6) * 0.18; luz.value.y = 0.6 + ptr.y * 0.4;
    dens += (densA - dens) * suave(3 / densS);
    polvo.uT.value = t; polvo.uDens.value = dens;
    for (const gr of grupos.values()) {
      const s = dt / (gr.alvo ? 0.7 : 0.35);
      gr.alfa = gr.alvo ? Math.min(1, gr.alfa + s) : Math.max(0, gr.alfa - s);
      gr.g.visible = gr.alfa > 0;
      if (gr.g.visible) anima(gr, t);
    }
    renderer.render(cena, cam);
  };

  let atual = '', ligado = false, listo = false, pedido = 0;
  const montando = new Map<string, Promise<Grupo>>();
  const constroi = (id: string, def: MundoDef | MundoAtlas) => {
    if (!montando.has(id)) montando.set(id, 'atlas' in def ? montaAtlas(id, def) : montaSimples(id, def));
    return montando.get(id)!;
  };
  return {
    async muda(id: string, def: MundoDef | MundoAtlas) {
      atual = id;
      mede();
      for (const g of grupos.values()) g.alvo = 0;
      const gr = await constroi(id, def);
      // the shaders compile in the background before the first frame is drawn
      if (!listo) { try { await renderer.compileAsync(cena, cam); } catch {} listo = true; }
      if (atual === id) { gr.alvo = 1; gr.entrada = reloj; }
    },
    /** builds a world ahead of time (relief maps, meshes) and uploads its textures to the GPU, hidden:
     *  the first switch to it then costs nothing. Call it while the page is idle. */
    async prepara(id: string, def: MundoDef | MundoAtlas) {
      if (!mede()) return;
      const gr = await constroi(id, def);
      const vistas = new Set<THREE.Texture>();
      gr.g.traverse((o) => {
        const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms;
        if (u) for (const v of Object.values(u)) if (v.value instanceof THREE.Texture && !vistas.has(v.value)) { vistas.add(v.value); renderer.initTexture(v.value); }
      });
    },
    /** how much gold dust falls, 0..1 */
    polvo(d: number, s = 0.9) { densA = d; densS = Math.max(0.05, s); },
    /** frames since the last call, for tests: how many, the longest gap, how many over 25 ms, picture quality */
    estado() { const r = { ...cuenta, calidad, px: nitidez() }; cuenta = { n: 0, peor: 0, lentos: 0 }; return r; },
    medidas(m: Medidas) { medidas = m; },
    puntero(x: number, y: number) { alvoPtr.set(x, y); },
    liga(v: boolean) {
      if (v === ligado) return;
      ligado = v; antes = 0;
      if (v) pedido = requestAnimationFrame(quadro); else cancelAnimationFrame(pedido);
    },
    destroi() {
      ligado = false; cancelAnimationFrame(pedido);
      renderer.dispose(); geo.dispose();
    },
  };
}
