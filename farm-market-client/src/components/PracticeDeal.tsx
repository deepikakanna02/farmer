import { useEffect, useRef, useState } from 'react';
import { kg, money } from '../lib/format';
import { Button } from './ui';

const ASKING = 24;
const COUNTER = 22;
const STOCK = 1200;
const WANTED = 300;

type Line = { by: 'you' | 'farmer'; text: string };

/** A small, local copy of the real negotiation. Nothing is sent anywhere. */
export default function PracticeDeal() {
  const [price, setPrice] = useState(20);
  const [lines, setLines] = useState<Line[]>([]);
  const [step, setStep] = useState<'offer' | 'wait' | 'counter' | 'done'>('offer');
  const [deal, setDeal] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const answer = (line: Line, next: () => void) => {
    setLines((l) => [...l, line]);
    setStep('wait');
    timer.current = setTimeout(next, 650);
  };
  const close = (at: number) => { setDeal(at); setStep('done'); };
  const say = (text: string) => setLines((l) => [...l, { by: 'farmer', text }]);

  const offer = () => answer({ by: 'you', text: `${kg(WANTED)} at ${money(price)}/kg` }, () => {
    if (price >= COUNTER) { say(`Accepted at ${money(price)}/kg`); close(price); return; }
    if (price < 18) { say('Too low for this grade, sorry'); setStep('offer'); return; }
    say(`I can do ${money(COUNTER)}/kg`);
    setStep('counter');
  });
  const accept = () => { setLines((l) => [...l, { by: 'you', text: `Accepted at ${money(COUNTER)}/kg` }]); close(COUNTER); };
  const again = () => { setLines([]); setStep('offer'); setDeal(0); };

  const left = deal ? STOCK - WANTED : STOCK;
  return (
    <div className="practice">
      <header>
        <div><b>Tomato</b><span>Narayangaon, Maharashtra</span></div>
        <div><b>{money(ASKING)}/kg</b><span>asking price</span></div>
      </header>
      <div className="stock"><i style={{ transform: `scaleX(${left / STOCK})` }} /></div>
      <p className="stock-text">{kg(left)} left{deal > 0 && `, ${kg(WANTED)} reserved for you`}</p>

      <ul aria-live="polite" className="practice-lines">
        {lines.length === 0 && <li className="hint">Pick a price for {kg(WANTED)} and see what the farmer says.</li>}
        {lines.map((l, i) => <li key={i} data-by={l.by}>{l.text}</li>)}
      </ul>

      {step === 'done' ? (
        <div className="practice-end"><p>Order confirmed: <b>{money(deal * WANTED)}</b></p><Button look="plain" onClick={again}>Start over</Button></div>
      ) : (
        <>
          <label className="slider">Your price <b>{money(price)}/kg</b>
            <input type="range" min={14} max={26} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
          </label>
          <div className="practice-end">
            {step === 'counter' && <Button onClick={accept}>Accept {money(COUNTER)}</Button>}
            <Button look={step === 'counter' ? 'plain' : 'solid'} busy={step === 'wait'} onClick={offer}>Offer {money(price)}/kg</Button>
          </div>
        </>
      )}
      <small>A practice deal with a made-up farmer.</small>
    </div>
  );
}
