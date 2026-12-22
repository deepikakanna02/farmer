import { useState } from 'react';
import OfferCard from '../components/OfferCard';
import Band from '../components/Band';
import { ButtonLink, Empty, ErrorNote, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../lib/useApi';
import type { Offer } from '../types';

const isOpen = (o: Offer) => ['pending', 'countered'].includes(o.status);

export default function OffersPage() {
  const { user } = useAuth();
  const { data, error, reload } = useApi<Offer[]>('/api/offers/my', 'offer order');
  const [showOpen, setShowOpen] = useState(true);
  const farmer = user?.role === 'farmer';
  const open = data?.filter(isOpen) || [];
  const done = data?.filter((o) => !isOpen(o)) || [];
  const list = showOpen ? open : done;

  return (
    <>
      <Band crop="brinjal" title="Offers">{farmer ? 'Accepting an offer reserves the crop and creates an order.' : 'Prices you offered, and what the farmers answered.'}</Band>
      <div className="tabs" role="group" aria-label="Which offers">
        <button type="button" aria-pressed={showOpen} onClick={() => setShowOpen(true)}>Open{data && ` (${open.length})`}</button>
        <button type="button" aria-pressed={!showOpen} onClick={() => setShowOpen(false)}>Finished{data && ` (${done.length})`}</button>
      </div>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <Skeletons className="stack-list" />}
      {data && list.length === 0 && (
        <Empty title={showOpen ? 'No open offers' : 'No finished offers yet'} action={!farmer && <ButtonLink to="/market">Browse the market</ButtonLink>}>
          {farmer ? 'When a buyer makes an offer on one of your crops, you answer it here.' : 'Open a listing and make an offer to start.'}
        </Empty>
      )}
      <div className="stack-list">{list.map((offer) => <OfferCard key={offer._id} offer={offer} onChange={reload} />)}</div>
    </>
  );
}
