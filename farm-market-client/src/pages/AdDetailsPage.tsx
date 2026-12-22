import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, MessageCircle } from 'lucide-react';
import { Turning, fitTitle } from '../components/Band';
import OfferCard from '../components/OfferCard';
import { Badge, Button, CropPicture, Dialog, Empty, ErrorNote, Field, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { adStatus } from '../lib/ads';
import { cropLook } from '../lib/crops';
import { date, kg, money } from '../lib/format';
import { toast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import api, { errorMessage, photoUrl } from '../services/api';
import type { Ad, Offer } from '../types';

/** Where this price sits between the cheapest and the dearest listing of the same crop. */
function PriceRange({ ad }: { ad: Ad }) {
  const m = ad.market;
  if (!m) return <p className="muted">No other verified {ad.cropName.toLowerCase()} on sale to compare with.</p>;
  const low = Math.min(m.lowest, ad.pricePerKg);
  const high = Math.max(m.highest, ad.pricePerKg);
  const at = (n: number) => `${high === low ? 50 : ((n - low) / (high - low)) * 100}%`;
  const gap = Math.round(((ad.pricePerKg - m.average) / m.average) * 100);
  return (
    <div className="range">
      <p>{gap === 0 ? 'Same as' : <><b>{Math.abs(gap)}% {gap < 0 ? 'below' : 'above'}</b></>} the average of {m.listings} other {m.listings === 1 ? 'listing' : 'listings'}</p>
      <div className="range-line" aria-hidden="true"><i style={{ left: at(m.average) }} data-label="Average" /><i className="this" style={{ left: at(ad.pricePerKg) }} /></div>
      <p className="range-ends"><span>{money(low)}</span><span>average {money(m.average)}</span><span>{money(high)}</span></p>
    </div>
  );
}

function OfferForm({ ad, onSent }: { ad: Ad; onSent: () => void }) {
  const [price, setPrice] = useState(String(ad.pricePerKg));
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/api/offers', { adId: ad._id, offerPrice: Number(price), quantity: Number(quantity) });
      toast('Offer sent to the farmer');
      onSent();
    } catch (err) {
      setError(errorMessage(err, 'Could not send the offer. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="form" onSubmit={submit}>
      <h2>Make an offer</h2>
      <div className="form-row">
        <Field label="Quantity" type="number" min="1" step="any" max={ad.availableQuantity} required suffix="kg" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <Field label="Your price per kg" type="number" min="0.01" step="0.01" required suffix="₹" value={price} onChange={(e) => setPrice(e.target.value)} />
      </div>
      <p className="sum">Total <b>{money((Number(price) || 0) * (Number(quantity) || 0))}</b></p>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" busy={busy}>Send offer</Button>
    </form>
  );
}

function EditDialog({ ad, onClose, onSaved }: { ad: Ad; onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [description, setDescription] = useState(ad.description);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api.patch(`/api/ads/${ad._id}`, { pricePerKg: Number(data.get('price')), availableQuantity: Number(data.get('available')), description });
      toast('Listing updated');
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not save. Try again.'));
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Edit ${ad.cropName}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label="Price per kg" name="price" type="number" min="0.01" step="0.01" required suffix="₹" defaultValue={ad.pricePerKg} />
          <Field label="Still available" name="available" type="number" min="0" step="any" required suffix="kg" defaultValue={ad.availableQuantity} />
        </div>
        <div className="field">
          <label htmlFor="edit-description">Description</label>
          <textarea id="edit-description" rows={5} maxLength={2000} required value={description} onChange={(e) => setDescription(e.target.value)} />
          {(ad.isVerified || ad.rejectionReason) && <small>A new description is checked by a representative again.</small>}
        </div>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Save</Button>
      </form>
    </Dialog>
  );
}

function ReviewBox({ ad, onDone }: { ad: Ad; onDone: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const send = async (action: 'verify' | 'reject') => {
    setBusy(action);
    setError('');
    try {
      await api.put(`/api/ads/${ad._id}/${action}`, action === 'reject' ? { reason } : undefined);
      toast(action === 'verify' ? `${ad.cropName} is verified. Buyers can see it now.` : 'Sent back to the farmer');
      setRejecting(false);
      onDone();
    } catch (err) {
      setError(errorMessage(err, 'Could not save the review. Try again.'));
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <h2>Check this listing</h2>
      <p className="muted">Compare the crop, quantity and place with what the farmer told you.</p>
      {!rejecting && <ErrorNote>{error}</ErrorNote>}
      <div className="row">
        <Button busy={busy === 'verify'} onClick={() => send('verify')}>Verify</Button>
        <Button look="plain" onClick={() => setRejecting(true)}>Send back</Button>
      </div>
      {rejecting && (
        <Dialog title="What should the farmer change?" onClose={() => setRejecting(false)}>
          <form className="form" onSubmit={(e) => { e.preventDefault(); send('reject'); }}>
            <div className="field">
              <label htmlFor="reason">Reason, shown to the farmer</label>
              <textarea id="reason" rows={3} maxLength={300} required value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <ErrorNote>{error}</ErrorNote>
            <Button type="submit" busy={busy === 'reject'}>Send back</Button>
          </form>
        </Dialog>
      )}
    </>
  );
}

export default function AdDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const loaded = useApi<Ad>(`/api/ads/${id}`, 'listing order');
  // The list already had most of this, so show it at once and fill in the rest.
  const ad: Ad | null = loaded.data || (loaded.error ? null : state?.ad) || null;
  const isOwner = Boolean(ad && ad.farmerId?._id === user?._id);
  const buyer = user?.role === 'buyer';
  const offers = useApi<Offer[]>(ad && (isOwner || buyer) ? `/api/offers/${id}` : null, 'offer order');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState('');
  const [photo, setPhoto] = useState(0);

  if (!ad) {
    return loaded.error
      ? <Empty title="This listing is not available" action={<Link className="btn btn-solid" to="/market">Back to the listings</Link>}>{loaded.error}</Empty>
      : <Skeletons count={2} className="detail" />;
  }

  const reload = () => { loaded.reload(); offers.reload(); };
  const chat = async () => {
    setBusy('chat');
    try {
      const { data } = await api.post('/api/chat', { otherUserId: ad.farmerId?._id, adId: ad._id });
      navigate(`/chat/${data.data._id}`);
    } catch (err) {
      toast(errorMessage(err, 'Could not open the chat. Try again.'), 'bad');
      setBusy('');
    }
  };
  const setActive = async (isActive: boolean) => {
    setBusy('active');
    try {
      await api.patch(`/api/ads/${ad._id}`, { isActive });
      toast(isActive ? 'Listing is open again' : 'Listing closed. Buyers no longer see it.');
      reload();
    } catch (err) {
      toast(errorMessage(err, 'Could not change the listing. Try again.'), 'bad');
    } finally {
      setBusy('');
    }
  };

  const status = adStatus(ad);
  const myOpenOffer = buyer && offers.data?.some((o) => ['pending', 'countered'].includes(o.status));
  // This endpoint knows the listing already, so it does not repeat it inside each offer.
  const listed = offers.data?.map((o) => ({ ...o, adId: ad }));
  const look = cropLook(ad.cropName);
  const place = `${ad.farmLocation.village}, ${ad.farmLocation.state}`;
  return (
    <>
      <header className="crop-stage" data-crop={look.star || 'other'}>
        <div className="crop-stage-picture" style={{ viewTransitionName: 'crop-picture' }}>
          {look.star ? <Turning crop={look.star} /> : <CropPicture eager decorative ad={look.file ? { cropName: ad.cropName } : ad} />}
        </div>
        <Link className="back" to="/market" viewTransition><ArrowLeft size={18} aria-hidden="true" />{user?.role === 'farmer' ? 'My crops' : 'All listings'}</Link>
        <h1 style={fitTitle(ad.cropName.split(' '))}>{ad.cropName}</h1>
        <div className="crop-stage-foot">
          <p className="big-price">{money(ad.pricePerKg)}<small>/kg</small></p>
          <div>
            <p>{kg(ad.availableQuantity)} of {kg(ad.quantity)} left</p>
            <div className="meter" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, ad.availableQuantity / Math.max(ad.quantity, 1))})` }} /></div>
          </div>
          <p>{place}</p>
          {buyer ? ad.isVerified && <p className="checked"><BadgeCheck size={22} aria-hidden="true" />Verified</p> : <Badge status={status} />}
        </div>
      </header>
      <div className="detail">
        <div>
          {ad.images.length > 0 && (
            <div className="detail-picture"><CropPicture eager ad={{ cropName: ad.cropName, images: ad.images.slice(photo) }} /></div>
          )}
          {ad.images.length > 1 && (
            <div className="thumbs">
              {ad.images.map((src, i) => (
                <button key={src} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)}><img src={photoUrl(src)} alt="" /></button>
              ))}
            </div>
          )}
          <h2 className="sub">About this crop</h2>
          <p className="prose">{ad.description}</p>
          <dl className="facts">
            <div><dt>Harvest</dt><dd>{date(ad.harvestTime)}</dd></div>
            <div><dt>Farm</dt><dd>{ad.farmLocation.village}, {ad.farmLocation.district}, {ad.farmLocation.state}</dd></div>
            <div><dt>Farmer</dt><dd>{ad.farmerId?.name || 'Closed account'}</dd></div>
            {ad.isVerified && <div><dt>Checked by</dt><dd>{ad.verifiedBy?.name || 'A representative'}</dd></div>}
          </dl>
          {ad.market !== undefined && <section><h2 className="sub">Against the market</h2><PriceRange ad={ad} /></section>}
        </div>

        <aside>
          {ad.rejectionReason && <ErrorNote>{ad.rejectionReason}</ErrorNote>}
          {buyer && (
            <div className="panel">
              {!myOpenOffer && ad.availableQuantity > 0 && offers.data && <OfferForm ad={ad} onSent={reload} />}
              {myOpenOffer && <p>You have an open offer on this crop.</p>}
              {ad.availableQuantity <= 0 && <p>This crop is sold out.</p>}
              <Button look="plain" busy={busy === 'chat'} onClick={chat}><MessageCircle size={18} aria-hidden="true" />Chat with the farmer</Button>
            </div>
          )}
          {isOwner && (
            <div className="panel row">
              <Button look="plain" onClick={() => setEditing(true)}>Edit</Button>
              <Button look="quiet" busy={busy === 'active'} onClick={() => setActive(!ad.isActive)}>{ad.isActive ? 'Close listing' : 'Open again'}</Button>
            </div>
          )}
          {user?.role === 'representative' && (
            <div className="panel">
              {status === 'waiting' && <ReviewBox ad={ad} onDone={loaded.reload} />}
              <Button look={status === 'waiting' ? 'quiet' : 'plain'} busy={busy === 'chat'} onClick={chat}><MessageCircle size={18} aria-hidden="true" />Chat with the farmer</Button>
            </div>
          )}
        </aside>
      </div>

      {listed && listed.length > 0 && (
        <section className="detail-offers">
          <h2 className="sub">{isOwner ? 'Offers on this crop' : 'Your offers'}</h2>
          <div className="stack-list">{listed.map((o) => <OfferCard key={o._id} offer={o} showCrop={false} onChange={reload} />)}</div>
        </section>
      )}
      {editing && <EditDialog ad={ad} onClose={() => setEditing(false)} onSaved={reload} />}
    </>
  );
}
