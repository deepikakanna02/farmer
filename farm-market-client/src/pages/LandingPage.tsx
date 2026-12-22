import { Fragment, useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, X } from 'lucide-react';
import DemoButtons from '../components/DemoButtons';
import PracticeDeal from '../components/PracticeDeal';
import { ButtonLink } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { STARS, cropLook } from '../lib/crops';
import { money } from '../lib/format';
import type { Landing } from '../lib/landingMotion';
import { reducedMotion } from '../lib/motion';
import { toast } from '../lib/toast';
import { errorMessage } from '../services/api';
import '../styles/landing.css';

const SHELF: [file: string, name: string, search: string, price: number][] = [
  ['tomato', 'Tomato', 'Tomato', 24], ['brinjal', 'Brinjal', 'Brinjal', 32], ['carrot', 'Carrot', 'Carrot', 29], ['capsicum', 'Capsicum', 'Capsicum', 48],
  ['onion', 'Red onion', 'Onion', 21], ['potato', 'Potato', 'Potato', 16], ['chilli', 'Green chilli', 'Chilli', 42], ['mango', 'Alphonso mango', 'Mango', 180],
];

const PROMISES = [
  ['Checked before you see it', 'A representative reads every listing, looks at the photos, and verifies it or sends it back with a reason.'],
  ['You name the price', 'Bid what you think is fair. The farmer accepts, declines or counters, and you can answer back.'],
  ['Never sold twice', 'Accepting an offer takes the crop out of stock in the same step. What you agreed on is yours.'],
  ['Talk to the grower', 'Every listing and order has its own chat, so you can settle crates, trucks and timing directly.'],
];

const PEOPLE = [
  { name: 'Farmer', shot: '/shots/farmer.webp', line: 'Name your price and answer every bid from your phone.', more: 'Post a crop with photos, follow orders, and see which crop paid for the season.' },
  { name: 'Buyer', shot: '/shots/buyer.webp', line: 'Find checked crops and bid on them at the source.', more: 'Search by crop, state and price, then follow each order until it reaches you.' },
  { name: 'Representative', shot: '/shots/representative.webp', line: 'Keep false listings out so both sides can trust it.', more: 'Work through a queue of new listings, and ask the farmer when something is unclear.' },
];

const FAQ = [
  ['Who can see my listing?', 'Nobody but you and the representatives until it is verified. After that, every logged-in buyer sees it.'],
  ['Can two buyers get the same crop?', 'No. Accepting an offer takes the quantity out of stock in the same step. If too little is left, the second offer cannot be accepted.'],
  ['When do we see each other\'s phone number?', 'The farmer sees it with a buyer\'s offer on their crop. The buyer sees it once an order is confirmed. Until then, you can talk in the chat.'],
  ['How do payments work?', 'Orders can be paid online through Razorpay when the site owner switches it on. It is off in this demo, so the two sides settle payment themselves.'],
  ['What is in the demo?', 'Shared accounts with made-up people, crops and prices. Change anything you like. The sample data is rebuilt from time to time.'],
];

/** A headline whose words can rise out of their own line. */
const Words = ({ lines }: { lines: string[] }) => (
  <span data-words>
    {lines.map((line) => (
      <span className="line" key={line}>{line.split(' ').map((w, i) => <Fragment key={w + i}>{i > 0 && ' '}<span className="word"><span>{w}</span></span></Fragment>)}</span>
    ))}
  </span>
);

function Shelf() {
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  const row = useRef<HTMLUListElement>(null);
  const [busy, setBusy] = useState('');
  const [ends, setEnds] = useState({ start: true, end: false });

  const open = async (name: string, search: string) => {
    setBusy(name);
    try {
      await demoLogin('buyer');
      navigate(`/market?q=${encodeURIComponent(search)}`);
    } catch (err) {
      toast(errorMessage(err, 'Could not open the demo market. Try again.'), 'bad');
      setBusy('');
    }
  };
  const slide = (by: number) => {
    const el = row.current!;
    el.scrollBy({ left: by * el.firstElementChild!.clientWidth * (window.innerWidth > 760 ? 2 : 1), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <section className="shelf" id="crops">
      <h2><Words lines={['Picked at the farm.', 'Priced in the open.']} /></h2>
      <ul ref={row} data-rise onScroll={(e) => {
        const { scrollLeft, clientWidth, scrollWidth } = e.currentTarget;
        setEnds({ start: scrollLeft < 8, end: scrollLeft + clientWidth > scrollWidth - 8 });
      }}>
        {SHELF.map(([file, name, search, price]) => (
          <li key={file}>
            <button type="button" onClick={() => open(name, search)} disabled={Boolean(busy)} aria-busy={busy === name || undefined}>
              <span className="shelf-picture" style={{ background: cropLook(file).tint }}>
                <img src={`/tiles/${file}.webp`} alt="" width={720} height={900} loading="lazy" />
                <img src={`/crops/${file}.webp`} alt="" width={900} height={1125} loading="lazy" />
                <i aria-hidden="true">{busy === name ? 'Opening the market' : 'See it in the market'}</i>
              </span>
              <span className="shelf-text"><b>{name}</b><span>{money(price)}/kg</span></span>
            </button>
          </li>
        ))}
      </ul>
      <div className="shelf-nav">
        <button type="button" onClick={() => slide(-1)} disabled={ends.start}><ArrowLeft size={18} aria-hidden="true" />Prev</button>
        <button type="button" onClick={() => slide(1)} disabled={ends.end}>Next<ArrowRight size={18} aria-hidden="true" /></button>
      </div>
      <p className="muted">Sample prices from the demo market.</p>
    </section>
  );
}

function Stall() {
  const [active, setActive] = useState(0);
  const tag = useRef<HTMLImageElement>(null);
  const follow = (e: ReactPointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (tag.current && e.pointerType !== 'touch') tag.current.style.translate = `${e.clientX - box.left}px ${e.clientY - box.top}px`;
  };
  const person = PEOPLE[active];
  return (
    <section className="stall" id="people" onPointerMove={follow}>
      <img className="stall-photo" src="/stall.webp" srcSet="/stall-s.webp 900w, /stall.webp 2000w" sizes="100vw" width={2000} height={1200} loading="lazy" alt="Crates of vegetables and fruit side by side on a market table" />
      <h2><Words lines={['Three people', 'make a deal.']} /></h2>
      <div className="stall-names" role="group" aria-label="Who uses Farm Trade">
        {PEOPLE.map((p, i) => <button key={p.name} type="button" aria-pressed={i === active} onClick={() => setActive(i)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActive(i); }}>{p.name}</button>)}
      </div>
      <div className="stall-text" aria-live="polite"><p key={person.name}><b>{person.line}</b>{person.more}</p></div>
      <img ref={tag} className="stall-shot" src={person.shot} width={1280} height={800} loading="lazy" alt={`The home screen of a ${person.name.toLowerCase()} with sample data`} />
    </section>
  );
}

/** Sits in the corner between the first screens and the footer, which have the demo buttons themselves. */
function Nudge() {
  const [seen, setSeen] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setSeen(window.scrollY > window.innerHeight * 3 && window.scrollY < document.documentElement.scrollHeight - window.innerHeight * 2.4);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!seen) return null;
  return (
    <aside className="nudge" aria-label="Demo">
      {open && <div className="nudge-card"><DemoButtons label="No sign-up. Look around as a" /></div>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{open ? <><X size={16} aria-hidden="true" />Close</> : 'Psst, try the demo'}</span>
        <img src="/spin/carrot/s/00.webp" alt="" width={440} height={528} />
      </button>
    </aside>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const motion = useRef<Landing>(undefined);
  const [star, setStar] = useState(STARS[0]);
  const starId = useRef(star.id);

  useEffect(() => {
    if (reducedMotion()) return undefined;
    let active = true;
    // At the first sign of a visitor, or shortly after the page has loaded, so the text and the picture come first.
    let asked = false;
    const signs = ['pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'];
    const start = () => {
      if (asked) return;
      asked = true;
      void import('../lib/landingMotion').then((m) => { if (active && root.current) motion.current = m.startMotion(root.current, starId.current); });
    };
    const soon = () => { timer = window.setTimeout(start, 600); };
    let timer = 0;
    signs.forEach((sign) => window.addEventListener(sign, start, { once: true, passive: true }));
    if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon, { once: true });
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('load', soon);
      signs.forEach((sign) => window.removeEventListener(sign, start));
      motion.current?.stop();
      motion.current = undefined;
    };
  }, []);

  const pick = (s: (typeof STARS)[number]) => { setStar(s); starId.current = s.id; motion.current?.show(s.id); };
  const join = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    navigate('/register', { state: { email: String(new FormData(e.currentTarget).get('email')) } });
  };

  return (
    <div className="landing" ref={root}>
      <header className="site-head">
        <nav aria-label="Main"><a href="#crops">Crops</a><a href="#deal">Haggle</a><a href="#questions">Answers</a></nav>
        <span className="logo">Farm Trade</span>
        {user ? <Link to="/home">Open the app</Link> : <Link to="/login">Log in</Link>}
      </header>

      <main>
        <div className="stage" data-crop={star.id}>
          <div className="stage-layer" aria-hidden="true"><canvas className="stage-canvas" /></div>
          <section className="hero" aria-labelledby="pitch">
            <h1 id="pitch"><span>Grown here.</span> <span><span>Sold</span> <span>fair.</span></span></h1>
            <p className="hero-lead">Farmers list a crop, a representative checks it, and buyers bid on it. No middlemen in between.</p>
            <img className="hero-still" src="/spin/tomato/s/00.webp" srcSet="/spin/tomato/s/00.webp 440w, /spin/tomato/l/00.webp 800w" sizes="(max-width: 760px) 50svh, 82svh" width={800} height={960} alt="" fetchPriority="high" />
            <div className="hero-card">
              <DemoButtons label="No sign-up. Look around as a" />
              <ButtonLink to="/register">Create an account</ButtonLink>
            </div>
          </section>

          <section className="star" aria-labelledby="star-name">
            <div className="star-back">
              <h2 id="star-name" key={star.id} style={{ '--n': star.name.length } as CSSProperties}>{[...star.name].map((c, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{c}</span>)}<span className="sr-only">{star.name}</span></h2>
            </div>
            <div className="star-front">
              <img className="star-still" src={`/spin/${star.id}/l/00.webp`} width={800} height={960} alt="" loading="lazy" />
              <div className="star-card">
                <img src={`/crops/${star.id}-s.webp`} alt="" width={420} height={525} loading="lazy" />
                <p><b>{star.name}</b><span>{star.place}</span></p>
                <p><b>{money(star.price)}/kg</b><a href="#deal">Make an offer</a></p>
              </div>
              <div className="star-facts" aria-live="polite">
                <p key={star.id}><b>{star.pitch}</b>Sample listing</p>
                {star.facts.map(([label, value]) => <p key={star.id + label}><span>{label}</span>{value}</p>)}
              </div>
              <div className="star-pick" role="group" aria-label="Choose a crop">
                {STARS.map((s) => <button key={s.id} type="button" data-crop={s.id} aria-label={s.name} aria-pressed={s.id === star.id} onClick={() => pick(s)}><img src={`/spin/${s.id}/s/00.webp`} alt="" width={440} height={528} loading="lazy" /></button>)}
              </div>
            </div>
          </section>
        </div>

        <Shelf />

        <section className="pour">
          <h2><Words lines={['Real farms.', 'Real good prices.']} /></h2>
          <ButtonLink to="/register" className="pour-link">Start trading</ButtonLink>
          <div className="pour-reel">
            <div>
              <canvas className="pour-canvas" aria-hidden="true" />
              <img src="/pour/l/37.webp" width={900} height={1100} loading="lazy" alt="Tomatoes tipping from one wooden crate into another" />
            </div>
          </div>
          <ul>{PROMISES.map(([title, text]) => <li key={title} data-rise><h3>{title}</h3><p>{text}</p></li>)}</ul>
        </section>

        <section className="deal" id="deal">
          <h2><Words lines={['Name', 'your', 'price.']} /></h2>
          <div>
            <p>A buyer names a price and a quantity. The farmer accepts, declines or suggests another price. Try it on this crate of tomatoes, asking price {money(24)} a kilo.</p>
            <PracticeDeal />
          </div>
        </section>

        <Stall />

        <section className="questions" id="questions">
          <h2><Words lines={['Some answers']} /></h2>
          <div>
            {FAQ.map(([q, a]) => <details key={q}><summary>{q}<Plus size={26} strokeWidth={1.5} aria-hidden="true" /></summary><p>{a}</p></details>)}
          </div>
        </section>

        <form className="join" onSubmit={join}>
          <h2>Bring your harvest, or your shopping list</h2>
          <label className="sr-only" htmlFor="join-email">Your email address</label>
          <div><input id="join-email" name="email" type="email" autoComplete="email" placeholder="Your email address" required /><button type="submit" className="btn btn-solid">Get started</button></div>
        </form>
      </main>

      <footer className="closing">
        <canvas className="closing-canvas" aria-hidden="true" />
        <div className="closing-links">
          <DemoButtons label="Open the demo as a" />
          <ul>
            <li><Link to="/register">Create an account</Link></li>
            <li><Link to="/login">Log in</Link></li>
            <li><a href="https://github.com/deepikakanna02/farmer">Source code on GitHub</a></li>
          </ul>
        </div>
        <p className="wordmark" aria-hidden="true">Farm Trade</p>
        <small>A student project with sample data. All pictures were rendered for this site.</small>
      </footer>
      <Nudge />
    </div>
  );
}
