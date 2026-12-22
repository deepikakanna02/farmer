import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Frames } from './frames';
import type { Star } from './crops';

gsap.registerPlugin(ScrollTrigger);

const SPIN = 36;
const POUR = 38;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Fits the canvas to its box on sharp screens, without spending memory on more than 2 pixels per point. */
function fit(canvas: HTMLCanvasElement) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const { clientWidth: w, clientHeight: h } = canvas;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  return { ctx, w, h };
}

const stamp = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, x: number, y: number, height: number, turn: number) => {
  if (!img || height <= 0) return;
  const width = height * (img.naturalWidth / img.naturalHeight);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.drawImage(img, -width / 2, -height / 2, width, height);
  ctx.restore();
};

/** Small vegetables that fall past the big one. x and speed are fixed so the picture is the same on every visit. */
const FALLING = [
  { x: 0.40, at: 0.05, size: 0.15, speed: 0.62, front: false }, { x: 0.93, at: 0.35, size: 0.13, speed: 0.75, front: true },
  { x: 0.50, at: 0.62, size: 0.11, speed: 0.85, front: true }, { x: 0.82, at: 0.80, size: 0.16, speed: 0.55, front: false },
  { x: 0.60, at: 0.28, size: 0.09, speed: 0.95, front: false }, { x: 0.30, at: 0.88, size: 0.10, speed: 0.70, front: false },
  { x: 0.97, at: 0.02, size: 0.09, speed: 0.90, front: false }, { x: 0.45, at: 0.45, size: 0.08, speed: 1.05, front: true },
];

export type Landing = { show: (crop: Star) => void; stop: () => void };

/** Smooth scrolling and everything that moves with it. Never loaded when the visitor asked for less motion. */
export function startMotion(root: HTMLElement, first: Star): Landing {
  const small = window.matchMedia('(max-width: 760px)');
  const lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);

  const spinOf = (crop: Star) => new Frames((i) => `/spin/${crop}/${small.matches ? 's' : 'l'}/${String(i).padStart(2, '0')}.webp`, SPIN);
  let spin = spinOf(first);
  let next: Frames | null = null;
  let wanted = first;
  const swap = { t: 1 };

  const stage = root.querySelector<HTMLElement>('.stage')!;
  const stageCanvas = root.querySelector<HTMLCanvasElement>('.stage-canvas')!;
  const pour = root.querySelector<HTMLElement>('.pour-reel')!;
  const pourCanvas = root.querySelector<HTMLCanvasElement>('.pour-canvas')!;
  const footer = root.querySelector<HTMLElement>('.closing')!;
  const footerCanvas = root.querySelector<HTMLCanvasElement>('.closing-canvas')!;
  const pointer = { x: 0, y: 0, px: -999, py: -999 };
  const ease = { x: 0, y: 0, s: 0 };

  void spin.ready.then(() => root.classList.add('is-moving'));

  const drawStage = (time: number) => {
    const box = stage.getBoundingClientRect();
    if (box.bottom < 0) return;
    const { ctx, w, h } = fit(stageCanvas);
    const narrow = w <= 760;
    const s = Math.max(0, -box.top / h);
    ease.x += (pointer.x - ease.x) * 0.06;
    ease.y += (pointer.y - ease.y) * 0.06;
    const into = smooth(s / 0.95);
    const pinned = clamp((s - 1) / 1.1);

    // While a crop is being swapped the old one is thrown up and the new one lands from above.
    const leaving = swap.t < 0.5;
    const hop = leaving ? smooth(swap.t * 2) : 1 - smooth((swap.t - 0.5) * 2);
    const x = mix(0.5, narrow ? 0.54 : 0.69, into) * w + ease.x * 26;
    const y = mix(narrow ? 0.72 : 0.80, narrow ? 0.45 : 0.50, into) * h + ease.y * 18 + Math.sin(time * 1.1) * 5 - hop * h * 1.05 * (leaving ? 1 : 1);
    const height = mix(narrow ? 0.60 : 0.98, narrow ? 0.62 : 1.04, into) * h;
    const position = (s * 0.72 + time * 0.018 + ease.x * 0.10 + hop * 0.5) * SPIN;
    const turn = mix(0.02, 0.12, into) + pinned * 0.22 + ease.x * 0.05 + hop * 0.5;

    const falling = (front: boolean) => {
      const seen = smooth((s - 0.45) / 0.4);
      if (!seen) return;
      ctx.globalAlpha = seen;
      FALLING.forEach((f, i) => {
        if (f.front !== front) return;
        const travel = ((f.at + (s - 0.5) * f.speed * 0.7 + time * 0.012 * f.speed) % 1.0 + 1) % 1.0;
        const fy = mix(-0.2, 1.2, travel) * h;
        const drift = ease.x * 40 * (f.size / 0.1) * 0.5;
        // Never above the coloured section's edge, which is still sliding up at first.
        if (fy < (1 - s) * h - 30) return;
        stamp(ctx, spin.at(i * 5 + s * SPIN * f.speed + time * 2), f.x * w + drift, fy, f.size * h * (narrow ? 0.9 : 1.25), i + s * f.speed * 1.6);
      });
      ctx.globalAlpha = 1;
    };
    falling(false);
    stamp(ctx, spin.at(position), x, y, height, turn);
    falling(true);
  };

  // ---- the crate that is emptied by scrolling ----
  let harvest: Frames | null = null;
  const drawPour = () => {
    const box = pour.getBoundingClientRect();
    if (box.top > window.innerHeight * 2.5 || box.bottom < -200) return;
    harvest ??= new Frames((i) => `/pour/${small.matches ? 's' : 'l'}/${String(i).padStart(2, '0')}.webp`, POUR);
    if (box.top > window.innerHeight) return;
    const travel = pour.offsetHeight - pourCanvas.clientHeight;
    const at = clamp((window.innerHeight * 0.45 - box.top) / (travel + window.innerHeight * 0.25));
    const img = harvest.at(at * (POUR - 1), false);
    if (!img) return;
    pour.classList.add('is-moving');
    const { ctx, w, h } = fit(pourCanvas);
    stamp(ctx, img, w / 2, h / 2, Math.min(h, w * (img.naturalHeight / img.naturalWidth)), 0);
  };

  // ---- vegetables dropped into the footer, which can be pushed around ----
  type Ball = { x: number; y: number; vx: number; vy: number; r: number; a: number; va: number; i: number };
  let balls: Ball[] | null = null;
  const drawFooter = () => {
    const box = footer.getBoundingClientRect();
    if (box.top > window.innerHeight * 0.55) { if (box.top > window.innerHeight) balls = null; return; }
    const { ctx, w, h } = fit(footerCanvas);
    const n = w < 760 ? 6 : 16;
    balls ??= Array.from({ length: n }, (_, i) => ({ x: w * ((i * 0.618) % 1), y: -60 - i * 70, vx: ((i % 5) - 2) * 0.7, vy: 0, r: (w < 760 ? 20 : 34) + (i % 4) * 7, a: i, va: 0, i }));
    const px = pointer.px - box.left;
    const py = pointer.py - box.top;
    for (const b of balls) {
      b.vy += 0.42;
      const dx = b.x - px;
      const dy = b.y - py;
      const near = Math.hypot(dx, dy);
      if (near < b.r + 46) { b.vx += (dx / (near || 1)) * 1.6; b.vy += (dy / (near || 1)) * 1.6; }
      b.x += b.vx; b.y += b.vy;
      b.vx *= 0.992;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.6; }
      if (b.x > w - b.r) { b.x = w - b.r; b.vx = -Math.abs(b.vx) * 0.6; }
      if (b.y > h - b.r) { b.y = h - b.r; b.vy = Math.abs(b.vy) < 1.2 ? 0 : -b.vy * 0.42; b.vx *= 0.97; }
      b.a += b.vx / b.r;
    }
    for (let i = 0; i < balls.length; i += 1) for (let j = i + 1; j < balls.length; j += 1) {
      const a = balls[i];
      const b = balls[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const gap = Math.hypot(dx, dy) || 1;
      const over = a.r + b.r - gap;
      if (over <= 0) continue;
      const nx = dx / gap;
      const ny = dy / gap;
      a.x -= nx * over * 0.5; a.y -= ny * over * 0.5; b.x += nx * over * 0.5; b.y += ny * over * 0.5;
      const push = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (push > 0) { a.vx -= push * 0.7 * nx; a.vy -= push * 0.7 * ny; b.vx += push * 0.7 * nx; b.vy += push * 0.7 * ny; }
    }
    // The pictures have empty margins, so they are drawn larger than the ball they stand for.
    for (const b of balls) stamp(ctx, spin.at(b.i * 7), b.x, b.y, b.r * 3.1, b.a);
  };

  const tick = (seconds: number) => { lenis.raf(seconds * 1000); drawStage(seconds); drawPour(); drawFooter(); };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.px = e.clientX;
    pointer.py = e.clientY;
  };
  window.addEventListener('pointermove', move, { passive: true });

  const context = gsap.context((self) => {
    const all = (selector: string) => self.selector!(selector) as HTMLElement[];
    // Headline words rise out of their own line. Only what is still below the fold, so nothing visible blinks.
    all('[data-words]').filter((el) => el.getBoundingClientRect().top > window.innerHeight).forEach((el) => {
      gsap.from(el.querySelectorAll('.word > span'), { yPercent: 105, duration: 0.8, ease: 'power4.out', stagger: 0.07, scrollTrigger: { trigger: el, start: 'top 86%', once: true } });
    });
    all('[data-rise]').filter((el) => el.getBoundingClientRect().top > window.innerHeight).forEach((el) => {
      gsap.from(el.children, { y: 44, autoAlpha: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    });
    gsap.fromTo('.stall-photo', { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: '.stall', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.wordmark', { yPercent: 38 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.closing', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  }, root);

  return {
    show(crop) {
      if (crop === wanted) return;
      wanted = crop;
      next?.stop();
      const coming = spinOf(crop);
      next = coming;
      void coming.ready.then(() => {
        if (next !== coming) return;
        gsap.killTweensOf(swap);
        gsap.timeline()
          .fromTo(swap, { t: 0 }, { t: 0.5, duration: 0.34, ease: 'power2.in' })
          .add(() => { if (next === coming) { spin.stop(); spin = coming; next = null; } })
          .to(swap, { t: 1, duration: 0.75, ease: 'power2.out' });
      });
    },
    stop() {
      window.removeEventListener('pointermove', move);
      context.revert();
      gsap.killTweensOf(swap);
      gsap.ticker.remove(tick);
      lenis.destroy();
      [spin, next, harvest].forEach((f) => f?.stop());
      root.classList.remove('is-moving');
    },
  };
}
