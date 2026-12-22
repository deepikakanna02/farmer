import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BarList, MonthChart } from '../components/Charts';
import Band from '../components/Band';
import { ButtonLink, CropPicture, ErrorNote, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { kg, money, number, shortMoney } from '../lib/format';
import { useApi } from '../lib/useApi';
import type { Ad, Offer, Order, Stats } from '../types';

type Task = { key: string; to: string; crop: { cropName: string; images?: string[] }; text: string; detail: string };

/** Everything that waits for this person, taken from the same data as the offers and orders pages. */
function tradeTasks(role: string, offers: Offer[], orders: Order[]): Task[] {
  const myTurn = role === 'farmer' ? 'pending' : 'countered';
  const myMove = role === 'farmer' ? 'confirmed' : 'dispatched';
  return [
    ...offers.filter((o) => o.status === myTurn && o.adId).map((o) => ({
      key: o._id, to: '/my-offers', crop: o.adId!,
      text: role === 'farmer' ? `${o.buyerId?.name || 'A buyer'} offers ${money(o.offerPrice)}/kg` : `${o.adId!.farmerId?.name || 'The farmer'} asks ${money(o.offerPrice)}/kg`,
      detail: `${kg(o.quantity)} of ${o.adId!.cropName}, listed at ${money(o.adId!.pricePerKg)}/kg`,
    })),
    ...orders.filter((o) => o.status === myMove).map((o) => ({
      key: o._id, to: '/orders', crop: o,
      text: role === 'farmer' ? `Send ${o.cropName} to ${o.buyerId?.name || 'the buyer'}` : `${o.cropName} is on its way`,
      detail: `${kg(o.quantity)}, ${money(o.total)}`,
    })),
  ];
}

const TaskList = ({ tasks, empty, more }: { tasks: Task[]; empty: string; more?: { to: string; label: string } }) => (
  <section className="panel tasks">
    <h2>Waiting for you</h2>
    {tasks.length === 0 && <p className="muted">{empty}</p>}
    <ul>
      {tasks.slice(0, 5).map((t) => (
        <li key={t.key}>
          <Link to={t.to} viewTransition>
            <CropPicture ad={t.crop} />
            <span><b>{t.text}</b><small>{t.detail}</small></span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
    {more && <Link className="more" to={more.to}>{more.label}</Link>}
  </section>
);

const Figures = ({ rows }: { rows: [string, string][] }) => (
  <dl className="figures">
    {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
);

function TradeHome({ role, name }: { role: 'farmer' | 'buyer'; name: string }) {
  const stats = useApi<Stats>('/api/stats', 'order offer');
  const offers = useApi<Offer[]>('/api/offers/my', 'offer order');
  const orders = useApi<Order[]>('/api/orders', 'order');
  const farmer = role === 'farmer';
  const s = stats.data;
  return (
    <>
      <Band crop="tomato" title={`Hello, ${name}`} action={farmer ? <ButtonLink to="/create-ad">List a crop</ButtonLink> : <ButtonLink to="/market">Browse the market</ButtonLink>} />
      <ErrorNote onRetry={stats.reload}>{stats.error}</ErrorNote>
      {s && <Figures rows={[[farmer ? 'Sold' : 'Spent', money(s.totals.value)], ['Weight', kg(s.totals.kg)], ['Orders', number(s.totals.orders)]]} />}
      {!s && !stats.error && <Skeletons className="figures" />}
      <div className="home-grid">
        <div>
        {offers.data && orders.data
          ? <TaskList tasks={tradeTasks(role, offers.data, orders.data)} empty={farmer ? 'Nothing right now. New offers show up here.' : 'Nothing right now. Counter-offers and deliveries show up here.'} />
          : !offers.error && <Skeletons count={1} className="panel-skeleton" />}
        {s && s.byCrop && s.byCrop.length > 0 && (
          <section className="panel">
            <BarList title={farmer ? 'What sells best' : 'What you buy most'} rows={s.byCrop.map((c) => ({ ...c, note: kg(c.kg) }))} format={money} />
          </section>
        )}
        </div>
        <div>
        {s && (
          <section className="panel">
            {s.totals.orders > 0
              ? <MonthChart title={farmer ? 'Sales in the last six months' : 'Spending in the last six months'} months={s.byMonth.map((m) => m.month)} series={s.series} format={money} axis={shortMoney} />
              : <p className="muted">{farmer ? 'Your sales chart starts with your first accepted offer.' : 'Your spending chart starts with your first accepted offer.'}</p>}
          </section>
        )}
        {s && s.offers && Object.keys(s.offers).length > 0 && (
          <section className="panel">
            <BarList
              title={farmer ? 'Offers you received' : 'Offers you made'} format={number}
              rows={([['accepted', 'Accepted'], ['pending', farmer ? 'Waiting for you' : 'Waiting for the farmer'], ['countered', 'Countered'], ['rejected', 'Declined'], ['withdrawn', 'Withdrawn']] as const)
                .map(([key, label]) => ({ label, value: s.offers?.[key] || 0 })).filter((r) => r.value)}
            />
          </section>
        )}
        </div>
      </div>
    </>
  );
}

function RepHome({ name }: { name: string }) {
  const stats = useApi<Stats>('/api/stats');
  const waiting = useApi<{ items: Ad[]; total: number }>('/api/ads?status=waiting');
  const s = stats.data;
  return (
    <>
      <Band crop="tomato" title={`Hello, ${name}`} action={<ButtonLink to="/market">Review listings</ButtonLink>} />
      <ErrorNote onRetry={stats.reload}>{stats.error}</ErrorNote>
      {s && <Figures rows={[['Waiting', number(s.totals.waiting)], ['Verified', number(s.totals.verified)], ['Sent back', number(s.totals.rejected)], ['Checked by you', number(s.totals.verifiedByMe)]]} />}
      {!s && !stats.error && <Skeletons count={4} className="figures" />}
      <div className="home-grid">
        <div>
        {waiting.data && (
          <TaskList
            empty="Every listing has been checked." more={waiting.data.total > 5 ? { to: '/market', label: `See all ${waiting.data.total}` } : undefined}
            tasks={waiting.data.items.map((ad) => ({ key: ad._id, to: `/ads/${ad._id}`, crop: ad, text: `Check ${ad.cropName}`, detail: `${ad.farmerId?.name || 'A farmer'}, ${ad.farmLocation.village}, ${ad.farmLocation.state}` }))}
          />
        )}
        {s?.byState && s.byState.length > 0 && <section className="panel"><BarList title="Listings by state" rows={s.byState} format={number} /></section>}
        </div>
        <div>
        {s && (
          <section className="panel">
            <MonthChart title="New listings by month" months={s.byMonth.map((m) => m.month)} series={s.series} names={{ verified: 'Verified', waiting: 'Waiting', rejected: 'Sent back' }} format={number} axis={number} />
          </section>
        )}
        </div>
      </div>
    </>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === 'representative' ? <RepHome name={user.name} /> : <TradeHome role={user.role} name={user.name} />;
}
