/** A run of rendered pictures that is played by scrolling instead of by time. */
export class Frames {
  private images: (HTMLImageElement | undefined)[];
  private stopped = false;
  private url: (i: number) => string;
  readonly count: number;
  /** Every picture has arrived, or was tried. */
  done = false;
  readonly ready: Promise<void>;

  constructor(url: (i: number) => string, count: number) {
    this.url = url;
    this.count = count;
    this.images = new Array(count);
    this.ready = this.load();
  }

  /** Every 8th picture first, then the gaps, so there is something to play almost at once. */
  private async load() {
    const order: number[] = [];
    for (const step of [8, 4, 2, 1]) for (let i = 0; i < this.count; i += step) if (!order.includes(i)) order.push(i);
    const fetchOne = async (i: number) => {
      const img = new Image();
      img.src = this.url(i);
      try { await img.decode(); if (!this.stopped) this.images[i] = img; } catch { /* a missing picture is skipped, its neighbour is shown */ }
    };
    await fetchOne(0);
    const queue = order.slice(1);
    void Promise.all(Array.from({ length: 6 }, async () => {
      while (queue.length && !this.stopped) await fetchOne(queue.shift()!);
    })).then(() => { this.done = true; });
  }

  /** The picture at a position, or the closest one that has arrived. `loop` joins the end to the start. */
  at(position: number, loop = true) {
    const n = this.count;
    const i = loop ? ((Math.round(position) % n) + n) % n : Math.max(0, Math.min(n - 1, Math.round(position)));
    for (let d = 0; d <= n / 2 + 1; d += 1) {
      const img = this.images[loop ? (i + d) % n : i + d] || this.images[loop ? (i - d + n) % n : i - d];
      if (img) return img;
    }
    return undefined;
  }

  stop() { this.stopped = true; this.images = []; }
}
