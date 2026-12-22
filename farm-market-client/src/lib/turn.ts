import { fit, spinFrames, stamp } from './canvas';
import { Frames } from './frames';
import type { Star } from './crops';

/** Small ones that fall past the big one while the page scrolls. x is a share of the width, at a share of the height. */
const FALLING = [
  { x: 0.55, at: 0.14, size: 0.2, speed: 0.55 }, { x: 0.95, at: 0.12, size: 0.28, speed: 0.8 },
  { x: 0.50, at: 0.84, size: 0.2, speed: 0.35 }, { x: 0.90, at: 0.94, size: 0.22, speed: 0.6 },
];
const POUR = 38;

/**
 * Turns the vegetable in a page's colour band as the page scrolls, and lets it lean towards the pointer.
 * It draws only while something moves. The still picture gives the size and place, so both always line up.
 */
export function startTurn(canvas: HTMLCanvasElement, still: HTMLImageElement, crop: Star | 'crate') {
  const band = canvas.closest<HTMLElement>('[data-crop]')!;
  const crate = crop === 'crate';
  const frames = crop === 'crate' ? new Frames((i) => `/pour/s/${String(i).padStart(2, '0')}.webp`, POUR) : spinFrames(crop);
  const target = { x: 0, y: 0 };
  const now = { x: 0, y: 0, s: window.scrollY };
  let started = 0;
  let next = 0;

  const draw = (time: number) => {
    next = 0;
    started ||= time;
    const entry = Math.min(1, (time - started) / 900);
    const fall = (1 - entry) ** 3;
    now.s += (window.scrollY - now.s) * 0.16;
    now.x += (target.x - now.x) * 0.08;
    now.y += (target.y - now.y) * 0.08;
    const { ctx, w, h } = fit(canvas);
    // Measured on screen, because the offsets leave out the CSS that centres it.
    const from = canvas.getBoundingClientRect();
    const box = still.getBoundingClientRect();
    const x = box.left - from.left + box.width / 2;
    const y = box.top - from.top + box.height / 2;
    const gone = now.s / Math.max(1, h);
    if (gone < 1.4) {
      if (crate) {
        stamp(ctx, frames.at(8 + (1 - fall) * 8 + gone * 24, false), x, y, still.offsetHeight, 0);
      } else {
        const turn = gone * 26 + now.x * 3 - fall * 14;
        if (w > 760) FALLING.forEach((f, i) => stamp(ctx, frames.at(i * 8 + turn * 1.6), f.x * w + now.x * 14, (f.at + gone * f.speed - fall * (0.7 + i * 0.2)) * h, f.size * h, i + gone * 2));
        stamp(ctx, frames.at(turn), x + now.x * 20, y + now.y * 12 + gone * h * 0.16 - fall * h * 1.1, still.offsetHeight, gone * 0.5 + now.x * 0.06);
      }
      if (frames.at(0)) still.style.visibility = 'hidden';
    }
    // Until every picture is there, a better one may still arrive for the position it rests in.
    if (!frames.done || entry < 1 || Math.abs(window.scrollY - now.s) > 0.4 || Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > 0.004) wake();
  };
  const wake = () => { next ||= requestAnimationFrame(draw); };
  const lean = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const box = band.getBoundingClientRect();
    target.x = (e.clientX - box.left) / box.width - 0.5;
    target.y = (e.clientY - box.top) / box.height - 0.5;
    wake();
  };

  void frames.ready.then(wake);
  window.addEventListener('scroll', wake, { passive: true });
  const resized = new ResizeObserver(wake);
  resized.observe(canvas);
  band.addEventListener('pointermove', lean, { passive: true });
  return () => {
    cancelAnimationFrame(next);
    frames.stop();
    window.removeEventListener('scroll', wake);
    resized.disconnect();
    band.removeEventListener('pointermove', lean);
    still.style.visibility = '';
  };
}
