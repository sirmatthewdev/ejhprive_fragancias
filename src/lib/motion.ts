/**
 * Site-wide motion layer (GSAP + ScrollTrigger + SplitText + Lenis).
 * Markup opts in with data attributes, so pages stay declarative:
 *   data-split[="load"]   line-by-line masked reveal for headings
 *   data-reveal           staggered fade-up of direct children on enter
 *   data-reveal-self      fade-up of the element itself
 *   data-clip             image curtain reveal (clip-path + inner zoom-out)
 *   data-parallax="n"     scrubbed vertical drift, n = yPercent
 *   data-magnetic         element follows the pointer a little on hover
 *   data-cursor="Label"   cursor ring expands and shows the label
 * Everything is skipped under prefers-reduced-motion; content is never hidden without JS.
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import Lenis from 'lenis';
import { $cartOpen } from './cart';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
// the house curve: fast start, long soft landing
CustomEase.create('ejh-out', '0.22,1,0.36,1');
ScrollTrigger.config({ ignoreMobileResize: true });

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const EASE = 'ejh-out';
/** one wheel gesture never travels more than this many screens */
const MAX_WHEEL_SCREENS = 1.7;

let lenis: Lenis | null = null;
let ctx: gsap.Context | null = null;

export const getLenis = () => lenis;

function initLenis() {
  if (lenis || reduced()) return;
  lenis = new Lenis({
    duration: 1.05,
    easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
    smoothWheel: true,
    touchMultiplier: 2,
    // a hard flick of the wheel moves at most MAX_WHEEL_SCREENS ahead of where the page is
    virtualScroll: (e) => {
      const { deltaY, event } = e;
      if (!lenis || event.type.includes('touch') || (event as WheelEvent).ctrlKey || !deltaY) return true;
      const target = lenis.targetScroll, dir = Math.sign(deltaY);
      const cap = lenis.animatedScroll + dir * MAX_WHEEL_SCREENS * innerHeight;
      e.deltaY = (dir > 0 ? Math.max(target, Math.min(target + deltaY, cap)) : Math.min(target, Math.max(target + deltaY, cap))) - target;
      if (Math.abs(e.deltaY) < 0.5) { if (event.cancelable) event.preventDefault(); return false; }
      return true;
    },
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis?.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  $cartOpen.subscribe((open) => (open ? lock() : unlock()));
}

// ---- scroll lock shared by the bag, the search and any dialog: counted, so nested ones don't fight ----
let locks = 0;
export function lock() {
  if (locks++ === 0) { document.documentElement.classList.add('bloqueado'); lenis?.stop(); }
}
export function unlock() {
  if (locks > 0 && --locks === 0) { document.documentElement.classList.remove('bloqueado'); lenis?.start(); }
}

/** Smooth scroll to a y position; longer distances take a little longer (max 2.2 s). */
export function scrollToY(y: number, { immediate = false } = {}) {
  const top = Math.max(0, Math.round(y));
  if (!lenis || reduced() || matchMedia('(hover: none)').matches) {
    window.scrollTo({ top, behavior: immediate || reduced() ? 'instant' : 'smooth' });
    return;
  }
  if (immediate) { lenis.scrollTo(top, { immediate: true, force: true }); return; }
  const screens = Math.abs(top - lenis.scroll) / innerHeight;
  lenis.scrollTo(top, { duration: Math.min(2.2, 0.9 + screens * 0.12), easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) });
}

/**
 * A link to the page we are already on («Inicio» or the logo on the home): no reload. Close by, it glides up;
 * from far down, a short dark fade hides an instant jump, instead of scrolling through every section on the way.
 */
function initSamePage() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target === '_blank') return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.hash) return;
    e.preventDefault();
    if (url.search !== location.search) history.replaceState(history.state, '', url.pathname + url.search);
    if (scrollY < innerHeight * 2.5 || reduced()) { scrollToY(0); return; }
    const veu = document.createElement('div');
    veu.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#0b0a0d;opacity:0;pointer-events:none;transition:opacity .2s ease-out';
    document.body.append(veu);
    requestAnimationFrame(() => { veu.style.opacity = '1'; });
    setTimeout(() => {
      scrollToY(0, { immediate: true });
      ScrollTrigger.update();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        veu.style.transition = 'opacity .45s cubic-bezier(.16,1,.3,1)'; veu.style.opacity = '0';
        setTimeout(() => veu.remove(), 500);
      }));
    }, 210);
  }, true);
}

/**
 * Zooming the browser (or turning the phone) changes every height: the same scroll position would land on another
 * section. The place is remembered as «this section, this far in» and restored once the scenes are measured again.
 */
function initKeepPlace() {
  let place: { el: HTMLElement; f: number } | null = null, width = innerWidth, timer = 0, moving = false;
  const note = () => {
    if (moving || innerWidth !== width) return;
    place = null;
    for (const el of document.querySelectorAll<HTMLElement>('main > *')) {
      const r = el.getBoundingClientRect();
      if (r.height && r.top <= 1 && r.bottom > 1) place = { el, f: -r.top / r.height }; // the last one wins: it covers the previous
    }
  };
  addEventListener('scroll', () => { clearTimeout(timer); timer = window.setTimeout(note, 120); }, { passive: true });
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; moving = true; } });
  ScrollTrigger.addEventListener('refresh', () => {
    if (!moving) return;
    moving = false;
    if (!place?.el.isConnected || scrollY < 2) return;
    lenis?.resize();
    const r = place.el.getBoundingClientRect();
    scrollToY(scrollY + r.top + place.f * r.height, { immediate: true });
  });
}

/** In-page anchors (#decants…) glide there instead of jumping. */
function initAnchors() {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.defaultPrevented) return;
    const id = a.getAttribute('href')!.slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    scrollToY(el.getBoundingClientRect().top + scrollY - 20);
    history.replaceState(history.state, '', `#${id}`);
  });
}

/** Thin scrollbar of our own (desktop): shows while scrolling, can be dragged. */
function initScrollbar() {
  if (!finePointer() || document.querySelector('.barra-scroll')) return;
  const html = document.documentElement;
  const bar = document.createElement('div');
  bar.className = 'barra-scroll'; bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = '<div class="barra-scroll__alca"></div>';
  document.body.append(bar);
  const handle = bar.firstChild as HTMLElement;
  let hideT = 0, size = 0;
  const max = () => Math.max(0, html.scrollHeight - innerHeight);
  const pos = () => (lenis ? lenis.scroll : scrollY);
  const paint = () => {
    const m = max();
    bar.classList.toggle('is-nada', m < 2);
    if (m < 2) return;
    const h = bar.clientHeight;
    size = Math.max(40, h * (innerHeight / (m + innerHeight)));
    handle.style.height = `${size}px`;
    handle.style.transform = `translate3d(0, ${(h - size) * Math.min(1, Math.max(0, pos() / m))}px, 0)`;
  };
  const show = () => {
    paint(); bar.classList.add('is-on'); clearTimeout(hideT);
    hideT = window.setTimeout(() => { if (!bar.classList.contains('is-arrasto')) bar.classList.remove('is-on'); }, 900);
  };
  lenis ? lenis.on('scroll', show) : addEventListener('scroll', show, { passive: true });
  addEventListener('resize', paint);
  let raf = 0;
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }).observe(document.body);
  let startY = 0, startScroll = 0;
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); handle.setPointerCapture(e.pointerId);
    startY = e.clientY; startScroll = pos(); bar.classList.add('is-arrasto', 'is-on');
  });
  handle.addEventListener('pointermove', (e) => {
    if (!bar.classList.contains('is-arrasto')) return;
    const y = startScroll + ((e.clientY - startY) / Math.max(1, bar.clientHeight - size)) * max();
    lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
  });
  const end = () => { bar.classList.remove('is-arrasto'); show(); };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  paint();
}

// ---- per-section scenes: components register a setup; it runs inside the page's gsap.context ----
type Scene = () => void | (() => void);
const scenes: { name: string; fn: Scene }[] = [];
let cleanups: (() => void)[] = [];
/** Register a section's motion. `fn` runs on every page load (return early if the section isn't there). */
export function onScene(name: string, fn: Scene) {
  scenes.push({ name, fn });
}

function initCursor() {
  const root = document.querySelector<HTMLElement>('[data-cursor-root]');
  if (!root || root.dataset.ready || !finePointer() || reduced()) return;
  root.dataset.ready = '1';
  const ring = root.querySelector<HTMLElement>('[data-cursor-ring]')!;
  const dot = root.querySelector<HTMLElement>('[data-cursor-dot]')!;
  const label = root.querySelector<HTMLElement>('[data-cursor-label]')!;
  const rx = gsap.quickTo(ring, 'x', { duration: 0.55, ease: 'power3' });
  const ry = gsap.quickTo(ring, 'y', { duration: 0.55, ease: 'power3' });
  const dx = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power2' });
  const dy = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power2' });
  window.addEventListener('pointermove', (e) => {
    root.dataset.visible = '1';
    rx(e.clientX); ry(e.clientY); dx(e.clientX); dy(e.clientY);
  }, { passive: true });
  document.addEventListener('pointerleave', () => delete root.dataset.visible);
  document.addEventListener('pointerover', (e) => {
    const t = e.target as Element;
    const labeled = t.closest<HTMLElement>('[data-cursor]');
    const interactive = t.closest('a, button, input, select, textarea, label, [role="button"]');
    // buttons inside a labelled area (e.g. format chips on a card) get the small ring so they stay visible
    const onButton = !!interactive && interactive.matches('button, input, select, textarea, label');
    root.dataset.mode = onButton ? 'link' : labeled ? 'label' : interactive ? 'link' : '';
    label.textContent = onButton ? '' : labeled?.dataset.cursor ?? '';
  });
  document.addEventListener('pointerdown', () => gsap.to(ring, { scale: 0.85, duration: 0.2 }));
  document.addEventListener('pointerup', () => gsap.to(ring, { scale: 1, duration: 0.5, ease: 'elastic.out(1,.5)' }));
}

const HIDDEN = '[data-split], [data-reveal] > *, [data-reveal-self], [data-clip]';

/** Safety net: show everything without animation (used if any setup step fails). */
function revealAll() {
  document.documentElement.classList.remove('js-motion');
  gsap.set(gsap.utils.toArray(HIDDEN), { clearProps: 'opacity,visibility,clipPath,transform' });
}

/** Runs one setup step; a failure in one element never leaves the rest of the page hidden. */
function safely(label: string, fn: () => void) {
  try { fn(); } catch (e) {
    console.warn(`[motion] ${label}:`, (e as Error).message);
    failed = true;
  }
}
let failed = false;

function initPage() {
  ctx?.revert();
  cleanups.forEach((c) => c()); cleanups = [];
  failed = false;
  ctx = gsap.context(() => {
    // scenes handle reduced motion themselves (they still need to show their final state)
    for (const s of scenes) safely(s.name, () => { const c = s.fn(); if (c) cleanups.push(c); });
    if (reduced()) return;

    gsap.utils.toArray<HTMLElement>('[data-split]').forEach((el) => safely('split', () => {
      const onLoad = el.dataset.split === 'load';
      SplitText.create(el, {
        type: 'lines', mask: 'lines', autoSplit: true, linesClass: 'split-line',
        onSplit(self) {
          gsap.set(el, { visibility: 'visible' });
          return gsap.from(self.lines, {
            yPercent: 112, duration: 1, ease: EASE, stagger: 0.08,
            delay: onLoad ? 0.15 : 0,
            scrollTrigger: onLoad ? undefined : { trigger: el, start: 'top 85%', once: true },
          });
        },
      });
    }));

    gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((group) => safely('reveal', () => {
      gsap.fromTo(group.children, { opacity: 0, y: 24, filter: 'blur(6px)' }, {
        opacity: 1, y: 0, filter: 'blur(0px)', duration: 1, ease: EASE, stagger: 0.08, clearProps: 'filter',
        scrollTrigger: { trigger: group, start: 'top 88%', once: true },
      });
    }));

    gsap.utils.toArray<HTMLElement>('[data-reveal-self]').forEach((el) => safely('reveal-self', () => {
      gsap.fromTo(el, { opacity: 0, y: 24, filter: 'blur(6px)' }, {
        opacity: 1, y: 0, filter: 'blur(0px)', duration: 1, ease: EASE, delay: Number(el.dataset.revealSelf || 0), clearProps: 'filter',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    }));

    gsap.utils.toArray<HTMLElement>('[data-clip]').forEach((el) => safely('clip', () => {
      const media = el.querySelector('img, video');
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
      tl.to(el, { clipPath: 'inset(0% 0 0 0)', duration: 1.5, ease: 'expo.inOut' });
      if (media) tl.from(media, { scale: 1.25, duration: 2, ease: EASE }, 0);
    }));

    gsap.utils.toArray<HTMLElement>('[data-parallax]').forEach((el) => safely('parallax', () => {
      const amt = Number(el.dataset.parallax || 12);
      gsap.fromTo(el, { yPercent: -amt / 2 }, {
        yPercent: amt / 2, ease: 'none',
        scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    }));

    if (finePointer()) {
      gsap.utils.toArray<HTMLElement>('[data-magnetic]').forEach((el) => {
        const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3' });
        const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3' });
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          x((e.clientX - r.left - r.width / 2) * 0.28);
          y((e.clientY - r.top - r.height / 2) * 0.38);
        };
        const leave = () => { x(0); y(0); };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', leave);
      });
    }
  });
  if (failed) revealAll();
}

export function bootMotion() {
  document.documentElement.dataset.motion = '1';
  initAnchors();
  initSamePage();
  initKeepPlace();
  // each navigation gets an id; work started for a page that is already gone is discarded
  let navId = 0;
  document.addEventListener('astro:page-load', async () => {
    const id = ++navId;
    initLenis();
    // keep Lenis in sync with the scroll position the router restored
    lenis?.resize();
    lenis?.scrollTo(window.scrollY, { immediate: true, force: true });
    initCursor();
    initScrollbar();
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
    if (id !== navId) return;
    try {
      initPage();
      ScrollTrigger.refresh();
    } catch (e) {
      console.warn('[motion] init:', (e as Error).message);
      revealAll();
    }
    document.documentElement.dataset.motion = '1';
  });
  document.addEventListener('astro:before-swap', () => {
    navId++;
    ctx?.revert();
    ctx = null;
    cleanups.forEach((c) => c()); cleanups = [];
    ScrollTrigger.getAll().forEach((t) => t.kill());
  });
}

export { gsap, ScrollTrigger };
