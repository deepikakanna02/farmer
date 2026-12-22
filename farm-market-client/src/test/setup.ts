import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom has no layout, canvas or dialogs.
window.scrollTo = () => {};
class Observer { observe() {} disconnect() {} unobserve() {} }
Object.assign(window, { ResizeObserver: Observer, IntersectionObserver: Observer });
HTMLCanvasElement.prototype.getContext = () => null;
HTMLDialogElement.prototype.showModal ??= function showModal() { this.open = true; };
HTMLDialogElement.prototype.close ??= function close() { this.open = false; };
// The tests read the page as someone who asked for less motion, so the animation code stays out.
window.matchMedia = ((query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query })) as unknown as typeof window.matchMedia;
HTMLElement.prototype.scrollBy = () => {};
