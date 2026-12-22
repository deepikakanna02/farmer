import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { MonthChart } from '../components/Charts';
import DemoButtons from '../components/DemoButtons';
import FieldCanvas from '../components/FieldCanvas';
import PracticeDeal from '../components/PracticeDeal';
import { ButtonLink } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { cropArt } from '../lib/cropArt';
import { money, shortMoney } from '../lib/format';
import { reducedMotion } from '../lib/motion';
import type { Role } from '../types';
import '../styles/landing.css';

const HERO = [['Tomato', 24], ['Alphonso mango', 180], ['Green chilli', 42], ['Red onion', 21]] as const;
const BAND = ['Basmati rice', 'Banana', 'Pomegranate', 'Wheat', 'Spinach', 'Turmeric', 'Tomato', 'Groundnut', 'Red onion', 'Potato'];

const ROLES: { role: Role; label: string; title: string; points: string[] }[] = [
  { role: 'farmer', label: 'Farmers', title: 'Name your price and answer every bid', points: ['Post a crop with photos, grade and harvest date', 'Accept, decline or counter each offer', 'See sales by month and by crop'] },
  { role: 'buyer', label: 'Buyers', title: 'Find checked crops and bid on them', points: ['Search by crop, state and price', 'Compare a price with other listings of the same crop', 'Follow each order until it reaches you'] },
  { role: 'representative', label: 'Representatives', title: 'Keep false listings out', points: ['Work through a queue of new listings', 'Verify, or send back with a reason', 'Chat with the farmer when something is unclear'] },
];

const FAQ = [
  ['Who can see my listing?', 'Nobody but you and the representatives until it is verified. After that, every logged-in buyer sees it.'],
  ['Can two buyers get the same crop?', 'No. Accepting an offer takes the quantity out of stock in the same step. If too little is left, the second offer cannot be accepted.'],
  ['When do buyers and farmers see each other\'s phone number?', 'The farmer sees it with a buyer\'s offer on their crop. The buyer sees it once an order is confirmed. Until then, you can talk in the chat.'],
  ['How do payments work?', 'Orders can be paid online through Razorpay when the site owner switches it on. It is off in this demo, so the two sides settle payment themselves.'],
  ['What is in the demo?', 'Shared accounts with made-up people, crops and prices. Change anything you like. The sample data is rebuilt from time to time.'],
];

const SAMPLE = {
  months: ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'],
  series: [
    { label: 'Red onion', values: [17100, 0, 22000, 0, 16800, 9400] },
    { label: 'Tomato', values: [8800, 0, 8750, 11500, 7200, 6900] },
    { label: 'Alphonso mango', values: [21000, 16020, 0, 0, 0, 0] },
  ],
};

function Roles() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = (active + step + ROLES.length) % ROLES.length;
    setActive(next);
    tabs.current[next]?.focus();
  };
  const r = ROLES[active];
  return (
    <section className="roles wrap" id="roles">
      <h2>One place, three jobs</h2>
      <div className="role-tabs" role="tablist" aria-label="Choose a role">
        {ROLES.map((x, i) => (
          <button key={x.role} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`tab-${x.role}`} aria-controls="role-panel" aria-selected={i === active} tabIndex={i === active ? 0 : -1} onClick={() => setActive(i)} onKeyDown={onKey}>{x.label}</button>
        ))}
      </div>
      <div className="role-panel" role="tabpanel" id="role-panel" aria-labelledby={`tab-${r.role}`}>
        <div key={`${r.role}-text`}>
          <h3>{r.title}</h3>
          <ul>{r.points.map((p) => <li key={p}><Check size={20} aria-hidden="true" />{p}</li>)}</ul>
        </div>
        <img key={r.role} src={`/shots/${r.role}.webp`} width={1280} height={800} loading="lazy" alt={`The home screen of a ${r.role} with sample data`} />
      </div>
    </section>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion()) return undefined;
    let stop = () => {};
    let active = true;
    // Loaded with the first scroll, touch or pointer move, so the first screen comes first.
    const begin = () => {
      cleanup();
      import('../lib/landingMotion').then((m) => { if (active && root.current) stop = m.startMotion(root.current); });
    };
    const events = ['scroll', 'wheel', 'touchstart', 'pointermove', 'keydown'] as const;
    const cleanup = () => events.forEach((e) => window.removeEventListener(e, begin));
    events.forEach((e) => window.addEventListener(e, begin, { passive: true }));
    return () => { active = false; cleanup(); stop(); };
  }, []);

  return (
    <div className="landing" ref={root}>
      <div className="hero">
        <FieldCanvas />
        <header className="wrap site-head">
          <span className="logo">Farm Trade</span>
          <nav aria-label="Main">
            <a href="#deal">How a deal works</a><a href="#roles">Who it is for</a><a href="#questions">Questions</a>
          </nav>
          {user ? <ButtonLink to="/home" look="plain">Open the app</ButtonLink> : <ButtonLink to="/login" look="plain">Log in</ButtonLink>}
        </header>
        <section className="wrap hero-grid" aria-labelledby="pitch">
          <div className="hero-text">
            <h1 id="pitch">Sell the harvest straight from the field</h1>
            <p>Farmers list a crop, a representative checks it, and buyers bid on it. Offers, chat and orders stay in one place.</p>
            <ButtonLink to="/register" className="btn-big">Create an account</ButtonLink>
            <DemoButtons label="Or look around with sample data as a" />
          </div>
          <ul className="hero-crates" aria-label="Sample crops">
            {HERO.map(([crop, price]) => (
              <li key={crop} className="hero-crate"><img src={cropArt(crop)} alt="" width={400} height={300} /><span><b>{crop}</b>{money(price)}/kg</span></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="crate-band" aria-hidden="true">
        <div className="crate-row">{BAND.map((c) => <img key={c} src={cropArt(c)} alt="" width={400} height={300} />)}</div>
      </div>

      <main>
        <section className="deal wrap" id="deal">
          <div>
            <h2>Agree on a price without a phone chain</h2>
            <p>A buyer names a price and a quantity. The farmer accepts, declines or suggests another price. When one side accepts, the crop is reserved and the order starts.</p>
            <p>Try it. The asking price is {money(24)} a kilo.</p>
          </div>
          <PracticeDeal />
        </section>

        <section className="check">
          <div className="wrap">
            <div className="check-card">
              <img src={cropArt('Pomegranate')} alt="" width={400} height={300} loading="lazy" />
              <div>
                <h3>Pomegranate, 600 kg</h3>
                <ul>
                  {['Variety and grade are named', 'Quantity fits the farm', 'Village and harvest date are right', 'Photos show this crop'].map((x) => <li key={x}><Check size={18} aria-hidden="true" />{x}</li>)}
                </ul>
              </div>
              <span className="stamp" aria-hidden="true">Verified</span>
            </div>
            <div>
              <h2>Someone looks before you buy</h2>
              <p>New listings wait in a queue that only representatives can open. They verify a crop or send it back with a reason. If a farmer rewrites a description later, it goes back into the queue.</p>
            </div>
          </div>
        </section>

        <Roles />

        <section className="talk wrap">
          <div data-rise>
            <h2>Settle the details while the truck is being loaded</h2>
            <p>Every listing and order has its own chat. Messages appear as they are sent, and new offers ring the bell on every device you are logged in on.</p>
          </div>
          <ol data-rise aria-label="A sample chat">
            <li>Can you load 300 kg from Narayangaon on Sunday morning?</li>
            <li className="mine">Sunday 7 am works. I will keep 15 crates ready.</li>
            <li>Good. Please keep the ripe ones on top.</li>
          </ol>
        </section>

        <section className="numbers wrap">
          <MonthChart title="Sales by month, sample data" months={SAMPLE.months} series={SAMPLE.series} format={money} axis={shortMoney} />
          <div>
            <h2>See which crop paid for the season</h2>
            <p>Point at a month for the exact amount. Select a crop in the legend to take it out of the chart.</p>
          </div>
        </section>

        <section className="route wrap">
          <h2>From accepted to delivered</h2>
          <div className="route-track"><i className="route-line" /></div>
          <ol data-rise>
            <li><h3>Confirmed</h3><p>The crop is reserved and both sides get each other's contact details.</p></li>
            <li><h3>Dispatched</h3><p>The farmer marks the order when the truck leaves.</p></li>
            <li><h3>Delivered</h3><p>The buyer confirms that the crop arrived.</p></li>
          </ol>
        </section>

        <section className="questions wrap" id="questions">
          <h2>Questions</h2>
          <div>
            {FAQ.map(([q, a]) => <details key={q}><summary>{q}<Plus size={20} aria-hidden="true" /></summary><p>{a}</p></details>)}
          </div>
        </section>
      </main>

      <footer className="closing">
        <FieldCanvas row="#2a7a45" bloom="#f2b632" />
        <div className="wrap">
          <h2>Walk through it yourself</h2>
          <DemoButtons label="Open the demo as a" />
          <p><Link to="/register">Create an account</Link><a href="https://github.com/deepikakanna02/farmer">Source code on GitHub</a></p>
        </div>
      </footer>
    </div>
  );
}
