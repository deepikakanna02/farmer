export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Cards lift on hover and their shadow falls away from the pointer. One listener serves every
 * `.lift` element, and it only sets a transform on the shadow, so nothing is laid out or repainted.
 */
export function followPointer() {
  if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches || reducedMotion()) return () => {};
  const move = (e: PointerEvent) => {
    const card = (e.target as Element).closest?.<HTMLElement>('.lift');
    const shadow = card?.querySelector<HTMLElement>(':scope > .lift-shadow');
    if (!card || !shadow) return;
    const box = card.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    shadow.style.transform = `translate(${(-x * 18).toFixed(1)}px, ${(10 - y * 14).toFixed(1)}px)`;
  };
  document.addEventListener('pointermove', move, { passive: true });
  return () => document.removeEventListener('pointermove', move);
}
