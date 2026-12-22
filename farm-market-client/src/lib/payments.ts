import api from '../services/api';
import type { Order } from '../types';

type Checkout = new (options: object) => { open: () => void; on: (event: string, fn: () => void) => void };
declare global { interface Window { Razorpay?: Checkout } }

const loadCheckout = () => new Promise<Checkout>((resolve, reject) => {
  if (window.Razorpay) { resolve(window.Razorpay); return; }
  const script = document.createElement('script');
  script.src = 'https://checkout.razorpay.com/v1/checkout.js';
  script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Checkout did not load')));
  script.onerror = () => reject(new Error('Checkout did not load'));
  document.head.append(script);
});

/** Opens Razorpay for an order. Resolves with false when the person closes the window. */
export async function payFor(order: Order): Promise<boolean> {
  const [Razorpay, { data }] = await Promise.all([loadCheckout(), api.post(`/api/payments/orders/${order._id}`)]);
  const { keyId, razorpayOrderId, amount, currency } = data.data;
  return new Promise((resolve, reject) => {
    new Razorpay({
      key: keyId, order_id: razorpayOrderId, amount, currency,
      name: 'Farm Trade', description: `${order.quantity} kg of ${order.cropName}`, theme: { color: '#1d6b39' },
      // The server checks the signature. The browser saying "paid" proves nothing.
      handler: (r: { razorpay_payment_id: string; razorpay_signature: string }) =>
        api.post(`/api/payments/orders/${order._id}/verify`, { paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }).then(() => resolve(true), reject),
      modal: { ondismiss: () => resolve(false) },
    }).open();
  });
}
