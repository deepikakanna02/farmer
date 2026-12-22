import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ago, kg, money } from '../lib/format';
import { toast } from '../lib/toast';
import api, { errorMessage } from '../services/api';
import type { Offer } from '../types';
import { Badge, Button, CropPicture, Dialog, ErrorNote, Field } from './ui';

type Props = { offer: Offer; onChange: () => void; showCrop?: boolean };

const WORDS: Record<Offer['status'], string> = { pending: 'Waiting for the farmer', countered: 'Waiting for the buyer', accepted: 'Accepted', rejected: 'Declined', withdrawn: 'Withdrawn' };

function CounterDialog({ offer, onClose, onSend }: { offer: Offer; onClose: () => void; onSend: (body: object) => Promise<string | null> }) {
  const [price, setPrice] = useState(String(offer.offerPrice));
  const [quantity, setQuantity] = useState(String(offer.quantity));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await onSend({ action: 'counter', price: Number(price), quantity: Number(quantity) });
    if (problem) { setError(problem); setBusy(false); } else onClose();
  };
  return (
    <Dialog title="Suggest another price" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label="Price per kg" type="number" min="0.01" step="0.01" required suffix="₹" value={price} onChange={(e) => setPrice(e.target.value)} />
          <Field label="Quantity" type="number" min="1" step="any" required suffix="kg" max={offer.adId?.availableQuantity} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
        <p className="sum">Total <b>{money((Number(price) || 0) * (Number(quantity) || 0))}</b></p>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Send counter-offer</Button>
      </form>
    </Dialog>
  );
}

/** One negotiation: every price that was on the table, and the answers that are possible now. */
export default function OfferCard({ offer, onChange, showCrop = true }: Props) {
  const { user } = useAuth();
  const [counter, setCounter] = useState(false);
  const [busy, setBusy] = useState('');
  const side = user?.role === 'farmer' ? 'farmer' : 'buyer';
  const open = ['pending', 'countered'].includes(offer.status);
  const myTurn = offer.status === (side === 'farmer' ? 'pending' : 'countered');
  const other = side === 'farmer' ? offer.buyerId?.name : offer.adId?.farmerId?.name;

  const send = async (body: { action: string } & object): Promise<string | null> => {
    setBusy(body.action);
    try {
      const { data } = await api.put(`/api/offers/${offer._id}/respond`, body);
      if (data.data.order) toast('Deal made. The order is confirmed and the crop is reserved.', 'good', '/orders');
      else toast(({ reject: 'Offer declined', withdraw: 'Offer withdrawn' } as Record<string, string>)[body.action] || 'Counter-offer sent');
      onChange();
      return null;
    } catch (err) {
      const message = errorMessage(err, 'Could not send your answer. Try again.');
      if (body.action !== 'counter') toast(message, 'bad');
      onChange();
      return message;
    } finally {
      setBusy('');
    }
  };

  return (
    <article className="offer" data-turn={myTurn || undefined}>
      {showCrop && offer.adId && <Link className="offer-crop" to={`/ads/${offer.adId._id}`} aria-label={`Open the ${offer.adId.cropName} listing`}><CropPicture ad={offer.adId} /></Link>}
      <div className="offer-main">
        <header>
          <h2>{showCrop ? offer.adId?.cropName || 'Removed listing' : other || 'Buyer'}</h2>
          <Badge status={offer.status}>{myTurn ? 'Your answer' : WORDS[offer.status]}</Badge>
        </header>
        {showCrop && <p className="muted">{side === 'farmer' ? 'From' : 'To'} {other || 'a closed account'}{offer.adId && `, listed at ${money(offer.adId.pricePerKg)}/kg`}</p>}
        <ol className="ladder" aria-label="Prices so far">
          {(offer.history.length ? offer.history : [{ by: 'buyer' as const, price: offer.offerPrice, quantity: offer.quantity, at: offer.createdAt }]).map((h, i, all) => (
            <li key={h.at + i} data-by={h.by} data-last={i === all.length - 1 || undefined}>
              <b>{money(h.price)}<small>/kg</small></b>
              <span>{h.by === side ? 'You' : (h.by === 'farmer' ? 'Farmer' : 'Buyer')}, {kg(h.quantity)}<small>{ago(h.at)}</small></span>
            </li>
          ))}
        </ol>
        <footer>
          <p className="sum">Total <b>{money(offer.offerPrice * offer.quantity)}</b></p>
          {myTurn && (
            <>
              <Button small busy={busy === 'accept'} disabled={Boolean(busy)} onClick={() => send({ action: 'accept' })}>Accept</Button>
              <Button small look="plain" disabled={Boolean(busy)} onClick={() => setCounter(true)}>Counter</Button>
              <Button small look="quiet" busy={busy === 'reject'} disabled={Boolean(busy)} onClick={() => send({ action: 'reject' })}>Decline</Button>
            </>
          )}
          {open && side === 'buyer' && <Button small look="quiet" busy={busy === 'withdraw'} disabled={Boolean(busy)} onClick={() => send({ action: 'withdraw' })}>Withdraw</Button>}
        </footer>
      </div>
      {counter && <CounterDialog offer={offer} onClose={() => setCounter(false)} onSend={(body) => send(body as { action: string })} />}
    </article>
  );
}
