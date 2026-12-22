import { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/motion';

/**
 * A mustard field from above. The rows bend away from the pointer like a crop someone walks
 * through. Plain canvas, about 1 KB. It draws only while the pointer is on it, and costs nothing otherwise.
 */
export default function FieldCanvas({ row = '#d6951a', bloom = '#ffd873' }: { row?: string; bloom?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const still = reducedMotion();
    const pointer = { x: -999, y: -999, power: 0, target: 0 };
    let width = 0;
    let height = 0;
    let frame = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const gap = width < 700 ? 20 : 26;
      const step = 26;
      ctx.lineWidth = 2;
      for (let base = -80; base < height + 80; base += gap) {
        ctx.beginPath();
        ctx.strokeStyle = row;
        const blooms: number[] = [];
        for (let x = -step; x <= width + step; x += step) {
          let y = base + Math.sin(x / 260 + base / 340) * 34 + Math.sin(x / 90 + base / 60) * 1.6;
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const near = Math.exp(-(dx * dx + dy * dy) / 16000) * pointer.power;
          y += Math.sign(dy || 1) * near * 26;
          if (x < 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          blooms.push(x + ((base * 7) % 13), y - gap / 2);
        }
        ctx.stroke();
        ctx.fillStyle = bloom;
        for (let i = 0; i < blooms.length; i += 2) ctx.fillRect(blooms[i], blooms[i + 1], 5, 3);
      }
    };

    const loop = () => {
      frame = 0;
      const change = pointer.target - pointer.power;
      pointer.power += change * 0.14;
      draw();
      // Rest once the rows have settled. The next pointer move starts it again.
      if (Math.abs(change) > 0.005) start();
    };
    const start = () => { if (!frame) frame = requestAnimationFrame(loop); };

    const resize = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    resize.observe(canvas);

    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
      pointer.target = pointer.y > 0 && pointer.y < height ? 1 : 0;
      if (pointer.target || pointer.power > 0.01) start();
    };
    const leave = () => { pointer.target = 0; start(); };
    if (!still) {
      window.addEventListener('pointermove', move, { passive: true });
      document.documentElement.addEventListener('pointerleave', leave);
    }
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [row, bloom]);

  return <canvas ref={ref} className="field-canvas" aria-hidden="true" />;
}
