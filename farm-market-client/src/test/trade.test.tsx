import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import api from '../services/api';
import { fake } from './fakeSocket';
import { logInAs, openApp, people } from './helpers';

vi.mock('../lib/socket', () => import('./fakeSocket'));

const ad = {
  _id: 'a1', cropName: 'Tomato', quantity: 500, availableQuantity: 300, pricePerKg: 24, harvestTime: '2026-12-20T00:00:00Z',
  farmLocation: { village: 'Lasalgaon', district: 'Nashik', state: 'Maharashtra' }, description: 'Firm and red', images: [] as string[],
  isVerified: true, isActive: true, rejectionReason: null as string | null, verifiedBy: people.representative, farmerId: people.farmer,
  createdAt: '2026-12-01T00:00:00Z', market: { average: 30, lowest: 20, highest: 40, listings: 3 },
};
const offer = {
  _id: 'o1', adId: ad, buyerId: people.buyer, offerPrice: 22, quantity: 100, status: 'pending', createdAt: '2026-12-01T00:00:00Z',
  history: [{ by: 'buyer', price: 22, quantity: 100, at: '2026-12-01T00:00:00Z' }],
};
const order = {
  _id: 'r1', adId: 'a1', cropName: 'Tomato', quantity: 100, pricePerKg: 22, total: 2200, status: 'confirmed', paymentStatus: 'unpaid',
  buyerId: { ...people.buyer, contactNumber: '+91 98765 43210' }, farmerId: people.farmer, createdAt: '2026-12-02T00:00:00Z',
};
const page = (items: object[], extra = {}) => ({ items, total: items.length, page: 1, pages: 1, ...extra });

let data: Record<string, unknown>;
const reply = (body: unknown) => ({ data: { success: true, data: body } }) as AxiosResponse;
const refuse = (message: string) => new AxiosError(message, 'ERR', undefined, {}, { status: 409, data: { message } } as AxiosResponse);
const asked = () => vi.mocked(api.get).mock.calls.map(([url]) => url);

beforeEach(() => {
  data = { '/api/payments/config': { enabled: false }, '/api/ads/states': ['Maharashtra', 'Punjab'], '/api/notifications': { items: [], unread: 0 } };
  vi.spyOn(api, 'get').mockImplementation(async (url) => reply(data[url] ?? data[url.split('?')[0]] ?? []));
  vi.spyOn(api, 'post').mockResolvedValue(reply({ _id: 'new' }));
  vi.spyOn(api, 'put').mockResolvedValue(reply({}));
  vi.spyOn(api, 'patch').mockResolvedValue(reply({}));
});

describe('market', () => {
  test('a buyer searches, filters, sorts and pages, all kept in the request', async () => {
    logInAs('buyer');
    data['/api/ads'] = page([ad], { total: 30, pages: 3 });
    openApp('/market');
    expect(await screen.findByText('30 listings')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox'), 'tom');
    await waitFor(() => expect(asked()).toContain('/api/ads?q=tom'));
    await userEvent.selectOptions(screen.getByLabelText('State'), 'Punjab');
    await userEvent.type(screen.getByLabelText('Highest price per kg'), '50{Enter}');
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'price-low');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(asked()).toContain('/api/ads?q=tom&state=Punjab&maxPrice=50&sort=price-low&page=2'));
  });

  test('a search without results can be cleared', async () => {
    logInAs('buyer');
    data['/api/ads'] = page([ad]);
    data['/api/ads?q=zzz'] = page([]);
    openApp('/market?q=zzz');
    await userEvent.click(await screen.findByRole('button', { name: 'Clear the filters' }));
    expect(await screen.findByText('1 listing')).toBeInTheDocument();
  });

  test('a representative starts with what is waiting', async () => {
    logInAs('representative');
    data['/api/ads'] = page([{ ...ad, isVerified: false }]);
    openApp('/market');
    await screen.findByText('1 listing');
    expect(asked()).toContain('/api/ads?status=waiting');
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    await waitFor(() => expect(asked()).toContain('/api/ads?'));
  });

  test('a failed load says why and can be tried again', async () => {
    logInAs('buyer');
    vi.mocked(api.get).mockRejectedValue(refuse('The market is closed'));
    openApp('/market');
    expect(await screen.findByText('The market is closed')).toBeInTheDocument();
    data['/api/ads'] = page([ad]);
    vi.mocked(api.get).mockImplementation(async (url) => reply(data[url.split('?')[0]] ?? []));
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('1 listing')).toBeInTheDocument();
  });
});

describe('a listing', () => {
  test('shows a buyer how the price compares, and sends an offer', async () => {
    logInAs('buyer');
    data['/api/ads/a1'] = ad;
    openApp('/ads/a1');
    expect(await screen.findByText('20% below')).toBeInTheDocument();
    await userEvent.type(await screen.findByLabelText(/^Quantity/), '100');
    const price = screen.getByLabelText(/^Your price per kg/);
    await userEvent.clear(price);
    await userEvent.type(price, '22');
    expect(screen.getByText('₹2,200')).toBeInTheDocument();
    vi.mocked(api.post).mockRejectedValueOnce(refuse('Only 50 kg left'));
    await userEvent.click(screen.getByRole('button', { name: 'Send offer' }));
    expect(await screen.findByText('Only 50 kg left')).toBeInTheDocument();
    data['/api/offers/a1'] = [offer];
    await userEvent.click(screen.getByRole('button', { name: 'Send offer' }));
    expect(api.post).toHaveBeenLastCalledWith('/api/offers', { adId: 'a1', offerPrice: 22, quantity: 100 });
    expect(await screen.findByText('You have an open offer on this crop.')).toBeInTheDocument();
  });

  test('lets its farmer edit and close it', async () => {
    logInAs('farmer');
    data['/api/ads/a1'] = ad;
    openApp('/ads/a1');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const price = screen.getByLabelText(/^Price per kg/);
    await userEvent.clear(price);
    await userEvent.type(price, '26');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.patch).toHaveBeenCalledWith('/api/ads/a1', { pricePerKg: 26, availableQuantity: 300, description: 'Firm and red' });
    await userEvent.click(await screen.findByRole('button', { name: 'Close listing' }));
    expect(api.patch).toHaveBeenLastCalledWith('/api/ads/a1', { isActive: false });
  });

  test('is verified or sent back with a reason by a representative', async () => {
    logInAs('representative');
    data['/api/ads/a1'] = { ...ad, isVerified: false };
    openApp('/ads/a1');
    await userEvent.click(await screen.findByRole('button', { name: 'Verify' }));
    expect(api.put).toHaveBeenCalledWith('/api/ads/a1/verify', undefined);
    await userEvent.click(screen.getByRole('button', { name: 'Send back' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'Add the grade');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    expect(api.put).toHaveBeenLastCalledWith('/api/ads/a1/reject', { reason: 'Add the grade' });
  });

  test('is posted with its photos, and big photos are refused before the upload', async () => {
    logInAs('farmer');
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    data['/api/ads/new'] = { ...ad, _id: 'new' };
    openApp('/create-ad');
    const values = { Crop: 'Tomato', Quantity: '500', 'Price per kg': '24', 'Harvest date': '2026-12-20', Village: 'Lasalgaon', District: 'Nashik', State: 'Maharashtra', Description: 'Firm' };
    for (const [label, value] of Object.entries(values)) await userEvent.type(await screen.findByLabelText(new RegExp(`^${label}`)), value);
    const big = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    await userEvent.upload(screen.getByLabelText(/Add photo/), big);
    expect(screen.getByText('Each photo can be up to 5 MB')).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText(/Add photo/), new File(['x'], 'ok.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Post listing' }));
    const body = vi.mocked(api.post).mock.calls[0][1] as FormData;
    expect([body.get('cropName'), body.get('quantity'), body.getAll('images').length]).toEqual(['Tomato', '500', 1]);
    expect(await screen.findByRole('heading', { name: /Tomato/, level: 1 })).toBeInTheDocument();
  });
});

describe('offers', () => {
  test('a farmer counters, and a refused answer stays in the dialog', async () => {
    logInAs('farmer');
    data['/api/offers/my'] = [offer];
    openApp('/my-offers');
    await userEvent.click(await screen.findByRole('button', { name: 'Counter' }));
    const dialog = screen.getByRole('dialog');
    const price = within(dialog).getByLabelText(/^Price per kg/);
    await userEvent.clear(price);
    await userEvent.type(price, '23');
    vi.mocked(api.put).mockRejectedValueOnce(refuse('This offer was withdrawn'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send counter-offer' }));
    expect(await within(dialog).findByText('This offer was withdrawn')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send counter-offer' }));
    expect(api.put).toHaveBeenLastCalledWith('/api/offers/o1/respond', { action: 'counter', price: 23, quantity: 100 });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('only the person whose turn it is can answer', async () => {
    logInAs('buyer');
    data['/api/offers/my'] = [offer];
    openApp('/my-offers');
    expect(await screen.findByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
  });

  test('accepting a counter-offer announces the order', async () => {
    logInAs('buyer');
    data['/api/offers/my'] = [{ ...offer, status: 'countered' }];
    vi.mocked(api.put).mockResolvedValue(reply({ order }));
    openApp('/my-offers');
    await userEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    expect(await screen.findByText(/Deal made/)).toBeInTheDocument();
  });
});

describe('orders', () => {
  test('a farmer dispatches, and cancelling asks first', async () => {
    logInAs('farmer');
    data['/api/orders'] = [order];
    openApp('/orders');
    expect(await screen.findByRole('link', { name: /98765/ })).toHaveAttribute('href', 'tel:+919876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Mark as dispatched' }));
    expect(api.put).toHaveBeenLastCalledWith('/api/orders/r1/status', { status: 'dispatched' });
    vi.mocked(api.put).mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    expect(api.put).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel the order' }));
    expect(api.put).toHaveBeenCalledWith('/api/orders/r1/status', { status: 'cancelled' });
  });

  test('paying sends the signature to the server, and closing the window pays nothing', async () => {
    logInAs('buyer');
    data['/api/orders'] = [order];
    data['/api/payments/config'] = { enabled: true, test: true };
    let options: { handler: (r: object) => void; modal: { ondismiss: () => void } } | undefined;
    vi.stubGlobal('Razorpay', class { constructor(o: typeof options) { options = o; } open() {} on() {} });
    vi.mocked(api.post).mockResolvedValue(reply({ keyId: 'k', razorpayOrderId: 'x', amount: 220000, currency: 'INR' }));
    openApp('/orders');
    const pay = await screen.findByRole('button', { name: 'Pay ₹2,200' });
    expect(screen.getByText(/No real money moves/)).toBeInTheDocument();
    await userEvent.click(pay);
    await waitFor(() => expect(options).toBeDefined());
    await act(async () => options!.modal.ondismiss());
    expect(api.post).toHaveBeenCalledTimes(1);
    await userEvent.click(pay);
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    await act(async () => options!.handler({ razorpay_payment_id: 'p1', razorpay_signature: 's1' }));
    expect(api.post).toHaveBeenLastCalledWith('/api/payments/orders/r1/verify', { paymentId: 'p1', signature: 's1' });
    expect(await screen.findByText('Payment received')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe('home', () => {
  const months = ['2026-10', '2026-11', '2026-12'].map((month) => ({ month, value: 0, count: 0 }));

  test('lists what waits for a farmer and hides chart series from the legend', async () => {
    logInAs('farmer');
    Object.assign(data, {
      '/api/offers/my': [offer], '/api/orders': [order],
      '/api/stats': { totals: { value: 9000, kg: 400, orders: 4 }, byMonth: months, series: [{ label: 'Tomato', values: [1000, 0, 3000] }, { label: 'Onion', values: [0, 2000, 3000] }], byCrop: [{ label: 'Tomato', value: 4000, kg: 200 }], offers: { pending: 1 } },
    });
    openApp('/home');
    expect(await screen.findByRole('link', { name: /Ravi offers ₹22\/kg/ })).toHaveAttribute('href', '/my-offers');
    expect(screen.getByRole('link', { name: /Send Tomato to Ravi/ })).toHaveAttribute('href', '/orders');
    const december = await screen.findByRole('button', { name: 'Dec: ₹6,000' });
    act(() => december.focus());
    expect(screen.getByText('₹6,000')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Onion' }));
    expect(screen.getByRole('button', { name: 'Dec: ₹3,000' })).toBeInTheDocument();
  });

  test('gives a representative the listings to check', async () => {
    logInAs('representative');
    Object.assign(data, {
      '/api/ads': page([{ ...ad, isVerified: false }], { total: 9 }),
      '/api/stats': { totals: { waiting: 9, verified: 5, rejected: 1, verifiedByMe: 3 }, byMonth: months, series: [{ label: 'verified', values: [1, 2, 3] }], byState: [{ label: 'Punjab', value: 4 }] },
    });
    openApp('/home');
    expect(await screen.findByRole('link', { name: /Check Tomato/ })).toHaveAttribute('href', '/ads/a1');
    expect(screen.getByRole('link', { name: 'See all 9' })).toBeInTheDocument();
    expect(await screen.findByText('Punjab')).toBeInTheDocument();
  });
});

test('a live notification counts as unread, shows a message and reloads the page it is about', async () => {
  logInAs('farmer');
  data['/api/offers/my'] = [];
  openApp('/my-offers');
  await waitFor(() => expect(asked()).toContain('/api/offers/my'));
  await waitFor(() => { act(() => fake.fire('connect')); expect(asked().filter((u) => u === '/api/notifications').length).toBeGreaterThan(1); });
  data['/api/offers/my'] = [offer];
  act(() => fake.fire('notification', { _id: 'n1', type: 'offer', text: 'Ravi made an offer', link: '/ads/a1', read: false, createdAt: new Date().toISOString() }));
  expect(await screen.findByRole('button', { name: 'Accept' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
  expect(api.put).toHaveBeenCalledWith('/api/notifications/read');
  await userEvent.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Notifications' })).toHaveFocus();
});
