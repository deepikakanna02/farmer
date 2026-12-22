import { Fragment, useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Star } from '../lib/crops';
import { reducedMotion } from '../lib/motion';

export type Produce = Star | 'crate';

/** The big vegetable of a page. It has to sit straight inside the coloured box it belongs to. */
export function Turning({ crop }: { crop: Produce }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (reducedMotion()) return undefined;
    let stop: (() => void) | undefined;
    let left = false;
    void import('../lib/turn').then(({ startTurn }) => {
      if (!left && canvas.current && still.current) stop = startTurn(canvas.current, still.current, crop);
    });
    return () => { left = true; stop?.(); };
  }, [crop]);
  const [src, wide, width, height] = crop === 'crate' ? ['/pour/s/37.webp', '/pour/l/37.webp', 900, 1100] : [`/spin/${crop}/s/00.webp`, `/spin/${crop}/l/00.webp`, 800, 960];
  return (
    <>
      <img ref={still} className="turning" src={src} srcSet={`${src} 440w, ${wide} 800w`} sizes="(max-width: 760px) 300px, 500px" width={width} height={height} alt="" />
      <canvas ref={canvas} className="turning-canvas" aria-hidden="true" />
    </>
  );
}

/** Sizes a headline so that its longest line fills the room it has. */
export const fitTitle = (lines: string[]) => ({ '--n': Math.min(14, Math.max(6, ...lines.map((l) => l.length))) }) as CSSProperties;

type Props = { title: string; crop: Produce; children?: ReactNode; action?: ReactNode };

/** The top of every page behind the login: one colour, one vegetable, one big headline. */
export default function Band({ title, crop, children, action }: Props) {
  const lines = title.split(/(?<=,) /);
  return (
    <header className="band" data-crop={crop}>
      <Turning crop={crop} />
      <h1 style={fitTitle(lines)}>{lines.map((line, i) => <Fragment key={line}>{i > 0 && ' '}<span>{line}</span></Fragment>)}</h1>
      <div className="band-foot">
        {children && <p>{children}</p>}
        {action}
      </div>
    </header>
  );
}
