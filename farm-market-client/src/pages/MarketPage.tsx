import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useViewTransitionState } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import Band from '../components/Band';
import { Badge, Button, ButtonLink, CropTile, Empty, ErrorNote, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { adStatus } from '../lib/ads';
import { date, kg, money } from '../lib/format';
import { useApi } from '../lib/useApi';
import type { Ad } from '../types';

type Page = { items: Ad[]; total: number; page: number; pages: number };

const STATUS_TABS = [['', 'All'], ['waiting', 'Waiting'], ['verified', 'Verified'], ['rejected', 'Sent back'], ['closed', 'Closed']];
const SORTS = [['newest', 'Newest first'], ['price-low', 'Price, low to high'], ['price-high', 'Price, high to low'], ['harvest', 'Harvested soonest']];

function ListingCard({ ad, showStatus }: { ad: Ad; showStatus: boolean }) {
  const to = `/ads/${ad._id}`;
  const opening = useViewTransitionState(to);
  return (
    <li className="lift listing">
      <span className="lift-shadow" aria-hidden="true" />
      <Link to={to} state={{ ad }} viewTransition className="lift-face">
        <span className="listing-picture" style={{ viewTransitionName: opening ? 'crop-picture' : undefined }}><CropTile ad={ad} /></span>
        <span className="listing-text">
          <span className="listing-top"><b>{ad.cropName}</b><span className="price">{money(ad.pricePerKg)}<small>/kg</small></span></span>
          <span>{ad.farmLocation.village}, {ad.farmLocation.state}</span>
          <span className="listing-end">{kg(ad.availableQuantity)} left{showStatus ? <Badge status={adStatus(ad)} /> : <span>Harvest {date(ad.harvestTime)}</span>}</span>
        </span>
      </Link>
    </li>
  );
}

export default function MarketPage() {
  const { user } = useAuth();
  const role = user?.role;
  // The filters live in the address, so a search can be shared and Back works.
  const [params, setParams] = useSearchParams();
  const get = (name: string) => params.get(name) || '';
  const status = params.get('status') ?? (role === 'representative' ? 'waiting' : '');
  const query = new URLSearchParams([...params].filter(([k, v]) => v && k !== 'status'));
  if (status && role !== 'buyer') query.set('status', status);

  const { data, error, loading, reload } = useApi<Page>(`/api/ads?${query}`, 'listing order');
  const states = useApi<string[]>(role === 'buyer' ? '/api/ads/states' : null);
  const [q, setQ] = useState(get('q'));
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(typing.current), []);

  const set = (name: string, value: string) => setParams((old) => {
    const next = new URLSearchParams(old);
    if (value || name === 'status') next.set(name, value); else next.delete(name);
    if (name !== 'page') next.delete('page');
    return next;
  }, { replace: name !== 'page' });
  const search = (value: string) => {
    setQ(value);
    clearTimeout(typing.current);
    const here = window.location.pathname;
    // A listing opened while this waits has already changed the address. Searching then would undo the click.
    typing.current = setTimeout(() => { if (window.location.pathname === here) set('q', value.trim()); }, 250);
  };
  const clear = () => { setQ(''); setParams({}); };

  const title = { farmer: 'My crops', buyer: 'Market', representative: 'Listings' }[role || 'buyer'];
  const filtered = [...query.keys()].some((k) => !['page', 'sort', 'status'].includes(k));
  return (
    <>
      <Band crop="capsicum" title={title} action={role === 'farmer' && <ButtonLink to="/create-ad">List a crop</ButtonLink>}>
        {{ farmer: 'Everything you have on sale, and where it stands.', buyer: 'Checked crops, straight from the people who grew them.', representative: 'Read each new listing before buyers see it.' }[role || 'buyer']}
      </Band>
      <div className="filters">
        <label className="search">
          <Search size={18} aria-hidden="true" /><span className="sr-only">Search by crop or place</span>
          <input type="search" placeholder="Crop or place" maxLength={100} value={q} onChange={(e) => search(e.target.value)} />
        </label>
        {role !== 'buyer' && (
          <div className="tabs" role="group" aria-label="Status">
            {STATUS_TABS.map(([value, label]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => set('status', value)}>{label}</button>)}
          </div>
        )}
        {role === 'buyer' && (
          <details className="filter-more" open={window.innerWidth > 760 || undefined}>
            <summary><SlidersHorizontal size={16} aria-hidden="true" />Filters</summary>
            <div>
              <label><span className="sr-only">State</span>
                <select value={get('state')} onChange={(e) => set('state', e.target.value)}>
                  <option value="">All states</option>
                  {states.data?.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label><span className="sr-only">Lowest price per kg</span><input type="number" min="0" placeholder="Min ₹/kg" defaultValue={get('minPrice')} key={`min${get('minPrice')}`} onBlur={(e) => set('minPrice', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
              <label><span className="sr-only">Highest price per kg</span><input type="number" min="0" placeholder="Max ₹/kg" defaultValue={get('maxPrice')} key={`max${get('maxPrice')}`} onBlur={(e) => set('maxPrice', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
            </div>
          </details>
        )}
        <label className="sort"><span className="sr-only">Sort by</span>
          <select value={get('sort') || 'newest'} onChange={(e) => set('sort', e.target.value)}>
            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>

      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <Skeletons count={6} className="listings" />}
      {data && data.items.length === 0 && (filtered
        ? <Empty title="No crops match this search" action={<Button look="plain" onClick={clear}>Clear the filters</Button>}>Try a shorter word or a wider price range.</Empty>
        : <Empty title={role === 'representative' ? 'Nothing to check here' : 'No crops here yet'} action={role === 'farmer' && <ButtonLink to="/create-ad">List your first crop</ButtonLink>}>
            {role === 'farmer' ? 'Listings you post show up here with their status.' : 'New listings appear as farmers post them.'}
          </Empty>
      )}
      {data && data.items.length > 0 && (
        <>
          <p className="result-count" role="status">{data.total} {data.total === 1 ? 'listing' : 'listings'}</p>
          <ul className="listings" aria-busy={loading}>{data.items.map((ad) => <ListingCard key={ad._id} ad={ad} showStatus={role !== 'buyer'} />)}</ul>
          {data.pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <Button look="plain" disabled={data.page <= 1} onClick={() => set('page', String(data.page - 1))}>Previous</Button>
              <span>Page {data.page} of {data.pages}</span>
              <Button look="plain" disabled={data.page >= data.pages} onClick={() => set('page', String(data.page + 1))}>Next</Button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
