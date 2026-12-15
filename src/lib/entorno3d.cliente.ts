/**
 * Starts the hero's 3D in a worker and talks to it; where a worker can't draw (older Safari) it runs here instead.
 * Feeds it what it can't see from there: the canvas size and the pointer.
 */
import type { Medidas, MundoAtlas, MundoDef } from './entorno3d';

type Def = MundoDef | MundoAtlas;
export interface Motor3d {
  muda(id: string, def: Def): Promise<unknown>; prepara(id: string, def: Def): Promise<unknown>;
  polvo(d: number, s?: number): void; liga(v: boolean): void; destroi(): void;
}

/** local: run on the page's own thread (the dev-only reference worlds need it). Rejects if there is no usable WebGL. */
export async function creaMotor(canvas: HTMLCanvasElement, { local = false } = {}): Promise<Motor3d> {
  const mide = (): Medidas => ({ w: cv.offsetWidth, h: cv.offsetHeight, dpr: devicePixelRatio || 1, alta: innerWidth < 900, toque: !matchMedia('(hover: hover) and (pointer: fine)').matches });
  let cv = canvas;
  let llama: (que: string, args?: unknown[], mueve?: Transferable[]) => Promise<unknown>;
  let cierra = () => {}, hilo = false;

  const enHilo = async () => {
    const w = new Worker(new URL('./entorno3d.worker.ts', import.meta.url), { type: 'module' });
    const espera = new Map<number, (ok: boolean, r: unknown) => void>(); let n = 0;
    w.onmessage = ({ data: [id, ok, r] }) => { espera.get(id)?.(ok, r); espera.delete(id); };
    const roto = new Promise<never>((_, no) => { w.onerror = () => no(new Error('worker')); });
    llama = (que, args = [], mueve = []) => new Promise((ok, no) => { const id = ++n; espera.set(id, (v, r) => (v ? ok(r) : no(new Error(que)))); w.postMessage([id, que, ...args], mueve); });
    const off = cv.transferControlToOffscreen();
    try { await Promise.race([llama('crea', [off, mide()], [off]), roto]); } catch (e) { w.terminate(); throw e; }
    cierra = () => w.terminate(); hilo = true;
  };
  const aqui = async () => {
    const { motor3d } = await import('./entorno3d');
    const m = motor3d(cv, mide()) as any;
    llama = async (que, args = []) => m[que](...args);
  };

  if (local || !('transferControlToOffscreen' in canvas) || typeof Worker === 'undefined') await aqui();
  else {
    try { await enHilo(); } catch {
      // a canvas handed to a worker can't come back: a fresh copy takes its place
      cv = canvas.cloneNode() as HTMLCanvasElement; canvas.replaceWith(cv);
      await aqui();
    }
  }
  const manda = (que: string, ...args: unknown[]) => { llama(que, args).catch(() => {}); };
  const ro = new ResizeObserver(() => manda('medidas', mide())); ro.observe(cv);
  const mueve = (e: PointerEvent) => { if (e.pointerType === 'mouse') manda('puntero', (e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * -2); };
  addEventListener('pointermove', mueve, { passive: true });
  cv.style.opacity = '1';
  if (import.meta.env.DEV) (cv as any).estado = async () => ({ hilo, ...((await llama('estado')) as object) });
  return {
    muda: (id, def) => llama('muda', [id, def]),
    prepara: (id, def) => llama('prepara', [id, def]),
    polvo: (d, s) => manda('polvo', d, s),
    liga: (v) => manda('liga', v),
    destroi() { ro.disconnect(); removeEventListener('pointermove', mueve); llama('destroi').catch(() => {}).finally(() => cierra()); },
  };
}
