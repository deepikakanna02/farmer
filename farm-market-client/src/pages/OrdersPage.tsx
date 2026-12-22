import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Mail, MessageCircle, Phone } from 'lucide-react';
import Band from '../components/Band';
import { Badge, Button, ButtonLink, CropPicture, Dialog, Empty, ErrorNote, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { date, kg, money } from '../lib/format';
import { payFor } from '../lib/payments';
import { toast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import api, { errorMessage } from '../services/api';
import type { Order, OrderStatus } from '../types';

const STEPS: OrderStatus[] = ['confirmed', 'dispatched', 'delivered'];

export function OrderPath({ status }: { status: OrderStatus }) {
  const at = STEPS.indexOf(status);
  return (
    <ol className="path" style={{ '--at': at / (STEPS.length - 1) } as React.CSSProperties}>
      {STEPS.map((step, i) => (
        <li key={step} data-done={i <= at || undefined} aria-current={i === at ? 'step' : undefined}>
          <i>{i <= at && <Check size={13} strokeWidth={3.5} aria-hidden="true" />}</i>{step[0].toUpperCase() + step.slice(1)}
        </li>
      ))}
    </ol>
  );
}

function OrderCard({ order, role, canPay, onChange }: { order: Order; role: 'farmer' | 'buyer'; canPay: boolean; onChange: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(false);
  const other = role === 'farmer' ? order.buyerId : order.farmerId;
  const run = (name: string, work: () => Promise<unknown>) => async () => {
    setBusy(name);
    try { await work(); } catch (err) { toast(errorMessage(err, 'That did not work. Try again.'), 'bad'); } finally { setBusy(''); }
  };
  const move = (status: OrderStatus, done: string) => run(status, async () => {
    try {
      await api.put(`/api/orders/${order._id}/status`, { status });
      toast(done);
      setConfirm(false);
    } finally { onChange(); }
  });
  const chat = run('chat', async () => {
    const { data } = await api.post('/api/chat', { otherUserId: other?._id, adId: order.adId });
    navigate(`/chat/${data.data._id}`);
  });
  const pay = run('pay', async () => { if (await payFor(order)) { toast('Payment received'); onChange(); } });

  return (
    <article className="order">
      <span className="offer-crop"><CropPicture ad={order} /></span>
      <div>
        <header>
          <h2>{order.cropName}</h2>
          <b className="price">{money(order.total)}</b>
        </header>
        <p className="muted">{kg(order.quantity)} at {money(order.pricePerKg)}/kg, {date(order.createdAt)}</p>
        {order.status === 'cancelled' ? <Badge status="cancelled" /> : <OrderPath status={order.status} />}
        <p className="contact">
          <b>{other?.name || 'Closed account'}</b>
          {other?.contactNumber && <a href={`tel:${other.contactNumber.replace(/[^\d+]/g, '')}`}><Phone size={15} aria-hidden="true" />{other.contactNumber}</a>}
          {other?.email && <a href={`mailto:${other.email}`}><Mail size={15} aria-hidden="true" />{other.email}</a>}
        </p>
        <footer>
          {order.paymentStatus === 'paid' && <Badge status="paid" />}
          {role === 'farmer' && order.status === 'confirmed' && <Button small busy={busy === 'dispatched'} onClick={move('dispatched', 'Marked as dispatched')}>Mark as dispatched</Button>}
          {role === 'buyer' && order.status === 'dispatched' && <Button small busy={busy === 'delivered'} onClick={move('delivered', 'Marked as delivered')}>I received it</Button>}
          {role === 'buyer' && canPay && order.paymentStatus === 'unpaid' && order.status !== 'cancelled' && <Button small busy={busy === 'pay'} onClick={pay}>Pay {money(order.total)}</Button>}
          {other && <Button small look="plain" busy={busy === 'chat'} onClick={chat}><MessageCircle size={16} aria-hidden="true" />Chat</Button>}
          {order.status === 'confirmed' && order.paymentStatus === 'unpaid' && <Button small look="quiet" onClick={() => setConfirm(true)}>Cancel order</Button>}
        </footer>
      </div>
      {confirm && (
        <Dialog title="Cancel this order?" onClose={() => setConfirm(false)}>
          <p>{kg(order.quantity)} of {order.cropName} goes back on sale and {other?.name || 'the other side'} is told.</p>
          <div className="dialog-actions">
            <Button look="danger" busy={busy === 'cancelled'} onClick={move('cancelled', 'Order cancelled')}>Cancel the order</Button>
            <Button look="plain" onClick={() => setConfirm(false)}>Keep it</Button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

export default function OrdersPage() {
  const { user } = useAuth();
  const { data, error, reload } = useApi<Order[]>('/api/orders', 'order');
  const payments = useApi<{ enabled: boolean; test?: boolean }>('/api/payments/config');
  const role = user?.role === 'farmer' ? 'farmer' : 'buyer';
  return (
    <>
      <Band crop="crate" title="Orders">{role === 'farmer' ? 'Mark an order as dispatched when it leaves your farm.' : 'Mark an order as received when it reaches you.'}</Band>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <Skeletons className="stack-list" />}
      {data?.length === 0 && (
        <Empty title="No orders yet" action={<ButtonLink to="/my-offers">See your offers</ButtonLink>}>An order starts when an offer is accepted.</Empty>
      )}
      {role === 'buyer' && payments.data?.test && data?.some((o) => o.paymentStatus === 'unpaid' && o.status !== 'cancelled') && (
        <p className="tip"><b>Payments are in test mode.</b> No real money moves. In the payment window choose Netbanking and any bank, then press Success.</p>
      )}
      <div className="stack-list">{data?.map((o) => <OrderCard key={o._id} order={o} role={role} canPay={Boolean(payments.data?.enabled)} onChange={reload} />)}</div>
    </>
  );
}
