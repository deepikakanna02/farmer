import { Frames } from './frames';
import type { Star } from './crops';

/** Pictures in one full turn of a vegetable. */
export const SPIN = 36;
export const spinFrames = (crop: Star) => {
  const size = window.matchMedia('(max-width: 760px)').matches ? 's' : 'l';
  return new Frames((i) => `/spin/${crop}/${size}/${String(i).padStart(2, '0')}.webp`, SPIN);
};

/** Fits the canvas to its box on sharp screens, without spending memory on more than 2 pixels per point. */
export function fit(canvas: HTMLCanvasElement) {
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

export const stamp = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, x: number, y: number, height: number, turn: number) => {
  if (!img || height <= 0) return;
  const width = height * (img.naturalWidth / img.naturalHeight);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.drawImage(img, -width / 2, -height / 2, width, height);
  ctx.restore();
};
