import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

/** Smooth scrolling and scroll-driven movement. Loaded after the page is usable, and not at all with reduced motion. */
export function startMotion(root: HTMLElement) {
  const lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (seconds: number) => lenis.raf(seconds * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const removers: (() => void)[] = [];
  const context = gsap.context((self) => {
    const all = (selector: string) => self.selector!(selector) as HTMLElement[];

    // Crates slide past as you scroll, like a truck being unloaded.
    gsap.fromTo('.crate-row', { xPercent: 0 }, { xPercent: -22, ease: 'none', scrollTrigger: { trigger: '.crate-band', start: 'top bottom', end: 'bottom top', scrub: 0.4 } });

    // Only what is still below the fold is animated in, so nothing already visible blinks.
    all('[data-rise]').filter((el) => el.getBoundingClientRect().top > window.innerHeight).forEach((el) => {
      gsap.from(el.children, { y: 28, autoAlpha: 0, duration: 0.6, ease: 'power3.out', stagger: 0.07, scrollTrigger: { trigger: el, start: 'top 82%', once: true } });
    });

    // The representative's stamp lands on the listing.
    gsap.timeline({ scrollTrigger: { trigger: '.check-card', start: 'top 62%', once: true } })
      .from('.check-card li', { autoAlpha: 0.25, duration: 0.3, stagger: 0.18 })
      .from('.stamp', { scale: 1.7, autoAlpha: 0, rotate: 6, duration: 0.32, ease: 'power4.in' })
      .fromTo('.check-card', { y: 0 }, { y: 4, duration: 0.07, yoyo: true, repeat: 1 });

    gsap.from('.route-line', { scaleX: 0, ease: 'none', scrollTrigger: { trigger: '.route', start: 'top 80%', end: 'top 35%', scrub: 0.4 } });

    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const crates = all('.hero-crate').map((el, i) => ({
        x: gsap.quickTo(el, 'x', { duration: 0.7, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 0.7, ease: 'power3' }), depth: 8 + i * 5,
      }));
      const move = (e: PointerEvent) => crates.forEach((c) => {
        c.x((0.5 - e.clientX / window.innerWidth) * c.depth);
        c.y((0.5 - e.clientY / window.innerHeight) * c.depth);
      });
      window.addEventListener('pointermove', move, { passive: true });
      removers.push(() => window.removeEventListener('pointermove', move));
    }
  }, root);

  return () => {
    removers.forEach((remove) => remove());
    context.revert();
    gsap.ticker.remove(tick);
    lenis.destroy();
  };
}
