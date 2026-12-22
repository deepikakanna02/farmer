import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosAdapter, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CropTile } from '../components/ui';
import { cropImage } from '../lib/crops';
import { Frames } from '../lib/frames';
import api from '../services/api';
import { logInAs, openApp, people } from './helpers';

vi.mock('../lib/socket', () => import('./fakeSocket'));

// Here the real axios instance runs, with its token and session handling. Only the network is replaced.
type Answer = { status?: number; data?: unknown; message?: string };
let answers: Record<string, Answer | (() => Answer)>;
const sent: { key: string; body: unknown; token?: unknown }[] = [];
const network: AxiosAdapter = async (config) => {
  const key = `${config.method} ${config.url}`;
  sent.push({ key, body: config.data && JSON.parse(config.data), token: config.headers.Authorization });
  const found = answers[key] ?? { data: [] };
  const { status = 200, data = null, message = 'OK' } = typeof found === 'function' ? found() : found;
  const response = { status, data: { success: status < 400, data, message }, config, headers: {}, statusText: '' } as AxiosResponse;
  if (status >= 400) throw new AxiosError('failed', 'ERR', config, null, response);
  return response;
};
const original = api.defaults.adapter;
beforeEach(() => { answers = {}; sent.length = 0; api.defaults.adapter = network; });
afterEach(() => { api.defaults.adapter = original; vi.useRealTimers(); });
const bodyOf = (key: string) => sent.findLast((r) => r.key === key)?.body;

describe('jobs', () => {
  const job = { _id: 'j1', title: 'Harvest crew', companyName: 'Sahyadri', description: 'Two weeks', salary: '₹700 a day', createdBy: people.representative, createdAt: '2026-12-20T00:00:00Z' };

  test('a farmer applies once and sees the state', async () => {
    logInAs('farmer');
    answers['get /api/jobs'] = { data: [job] };
    openApp('/jobs');
    const apply = await screen.findByRole('button', { name: 'Apply' });
    answers['get /api/jobs/my-applications'] = { data: [{ _id: 'x', status: 'applied', jobId: { _id: 'j1' } }] };
    await userEvent.click(apply);
    expect(await screen.findByText('Applied')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
    expect(sent.find((r) => r.key === 'post /api/jobs/j1/apply')?.token).toBe('Bearer test-token');
  });

  test('a representative posts a job and answers an applicant', async () => {
    logInAs('representative');
    answers['get /api/jobs'] = { data: [job] };
    answers['get /api/jobs/j1/applications'] = { data: [{ _id: 'p1', status: 'applied', applicantId: people.farmer, createdAt: job.createdAt }] };
    openApp('/jobs');
    await userEvent.click(await screen.findByRole('button', { name: 'Post a job' }));
    const form = within(screen.getByRole('dialog'));
    for (const [label, value] of [['Job title', 'Driver'], ['Company', 'Sahyadri'], ['Pay', '900'], ['Description', 'Early starts']]) await userEvent.type(form.getByLabelText(label), value);
    await userEvent.click(form.getByRole('button', { name: 'Post job' }));
    await waitFor(() => expect(bodyOf('post /api/jobs')).toEqual({ title: 'Driver', companyName: 'Sahyadri', salary: '900', description: 'Early starts' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Applicants' }));
    await userEvent.selectOptions(await screen.findByLabelText('Status of Asha'), 'accepted');
    expect(bodyOf('put /api/jobs/applications/p1')).toEqual({ status: 'accepted' });
  });
});

describe('getting in', () => {
  test('one click opens the demo, and a failure is explained', async () => {
    answers['post /api/auth/demo'] = { status: 503, message: 'The demo is switched off' };
    openApp('/login');
    await userEvent.click(await screen.findByRole('button', { name: 'Buyer' }));
    expect(await screen.findByText('The demo is switched off')).toBeInTheDocument();
    answers['post /api/auth/demo'] = { data: { token: 't', ...people.buyer } };
    answers['get /api/stats'] = { status: 500 };
    await userEvent.click(screen.getByRole('button', { name: 'Buyer' }));
    expect(await screen.findByRole('heading', { name: 'Hello, Ravi' })).toBeInTheDocument();
    expect(bodyOf('post /api/auth/demo')).toEqual({ role: 'buyer' });
  });

  test('an expired session goes back to the login', async () => {
    logInAs('buyer');
    answers['get /api/ads?'] = { status: 401, message: 'Your session has expired. Please log in again' };
    openApp('/market');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });

  test('a password is reset with two equal entries', async () => {
    answers['post /api/auth/forgot-password'] = { message: 'If that account exists, a link is on its way' };
    const { unmount } = openApp('/forgot-password');
    await userEvent.type(await screen.findByLabelText('Email'), 'asha@example.com{Enter}');
    expect(await screen.findByText(/a link is on its way/)).toBeInTheDocument();
    unmount();

    answers['post /api/auth/reset-password/tok'] = () => ({ message: 'Password changed. Please log in' });
    openApp('/reset-password/tok');
    await userEvent.type(await screen.findByLabelText('New password'), 'long-enough');
    await userEvent.type(screen.getByLabelText('New password again'), 'different{Enter}');
    expect(screen.getByText('The two passwords are different')).toBeInTheDocument();
    expect(bodyOf('post /api/auth/reset-password/tok')).toBeUndefined();
    await userEvent.clear(screen.getByLabelText('New password again'));
    await userEvent.type(screen.getByLabelText('New password again'), 'long-enough{Enter}');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(bodyOf('post /api/auth/reset-password/tok')).toEqual({ password: 'long-enough' });
  });
});

test('the practice deal on the front page can be haggled to an order', async () => {
  openApp('/');
  const offer = await screen.findByRole('button', { name: 'Offer ₹20/kg' });
  await userEvent.click(offer);
  await userEvent.click(await screen.findByRole('button', { name: 'Accept ₹22' }));
  expect(screen.getByText('₹6,600')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
  expect(screen.getByRole('button', { name: 'Offer ₹20/kg' })).toBeEnabled();
});

describe('the front page', () => {
  test('choosing a crop changes the name, price and facts', async () => {
    openApp('/');
    const pick = await screen.findByRole('button', { name: 'Brinjal' });
    expect(screen.getByRole('button', { name: 'Tomato' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(pick);
    expect(pick).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: 'Brinjal' })).toHaveTextContent(/Jamner, Maharashtra.*₹32\/kg/);
  });

  test('a crop on the shelf opens the demo market, searched for that crop', async () => {
    answers['post /api/auth/demo'] = { data: { token: 't', user: people.buyer } };
    openApp('/');
    await userEvent.click(await screen.findByRole('button', { name: /^Red onion/ }));
    expect(await screen.findByRole('heading', { name: 'Market' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('Onion');
    expect(bodyOf('post /api/auth/demo')).toEqual({ role: 'buyer' });
  });

  test('says so when the demo market cannot be opened', async () => {
    answers['post /api/auth/demo'] = { status: 404, message: 'The demo is switched off' };
    openApp('/');
    const crop = await screen.findByRole('button', { name: /^Potato/ });
    await userEvent.click(crop);
    expect(await screen.findByText('The demo is switched off')).toBeInTheDocument();
    expect(crop).toBeEnabled();
  });

  test('explains each role, and carries the email over to the sign-up form', async () => {
    openApp('/');
    await userEvent.click(within(await screen.findByRole('group', { name: 'Who uses Farm Trade' })).getByRole('button', { name: 'Representative' }));
    expect(screen.getByText(/Keep false listings out/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Your email address'), 'new@example.com{Enter}');
    expect(await screen.findByLabelText('Email')).toHaveValue('new@example.com');
  });

  test('offers the demo in the corner between the first screens and the footer', async () => {
    openApp('/');
    await screen.findByRole('heading', { level: 1 });
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 9000, configurable: true });
    const scrollTo = (y: number) => act(() => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }); window.dispatchEvent(new Event('scroll')); });
    scrollTo(4000);
    await userEvent.click(screen.getByRole('button', { name: /try the demo/ }));
    expect(within(screen.getByRole('complementary', { name: 'Demo' })).getByRole('button', { name: 'Farmer' })).toBeInTheDocument();
    scrollTo(0);
    expect(screen.queryByRole('complementary', { name: 'Demo' })).not.toBeInTheDocument();
  });
});

describe('pictures played by scrolling', () => {
  const urls: string[] = [];
  beforeEach(() => {
    urls.length = 0;
    vi.stubGlobal('Image', class { src = ''; decode() { urls.push(this.src); return this.src === '3' ? Promise.reject(new Error('missing')) : Promise.resolve(); } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  const at = (frames: Frames, position: number, loop?: boolean) => frames.at(position, loop)?.src;

  test('loads coarse steps first, loops, and shows a neighbour for a missing picture', async () => {
    const frames = new Frames(String, 16);
    await frames.ready;
    await vi.waitFor(() => expect(urls).toHaveLength(16));
    expect(urls.slice(0, 4)).toEqual(['0', '8', '4', '12']);
    await vi.waitFor(() => expect(at(frames, 15)).toBe('15'));
    await vi.waitFor(() => expect(frames.done).toBe(true));
    expect([at(frames, 5), at(frames, 17), at(frames, -1), at(frames, 3)]).toEqual(['5', '1', '15', '4']);
    expect([at(frames, 99, false), at(frames, -4, false)]).toEqual(['15', '0']);
    frames.stop();
    expect(at(frames, 5)).toBeUndefined();
  });
});

test('listings without a photo get the picture of their crop, or a leaf', () => {
  expect(cropImage('Alphonso Mango').src).toBe('/crops/mango-s.webp');
  expect(cropImage('Dragon fruit').src).toMatch(/^data:image/);
});

test('an address that does not exist leads back home', async () => {
  openApp('/nope');
  expect(await screen.findByText('This page does not exist.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
});

test('a listing without a photo shows the studio picture, one with a photo keeps it', () => {
  const { container, rerender } = render(<CropTile ad={{ cropName: 'Red onion' }} />);
  expect([...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(['/tiles/onion.webp', '/crops/onion-s.webp']);
  rerender(<CropTile ad={{ cropName: 'Red onion', images: ['/api/images/1'] }} />);
  expect(screen.getByAltText('Red onion, photo from the farmer')).toBeInTheDocument();
  expect(container.querySelectorAll('img')).toHaveLength(1);
});

test('a slow answer is explained as the server waking up', async () => {
  logInAs('buyer');
  vi.useFakeTimers({ shouldAdvanceTime: true });
  api.defaults.adapter = (config) => new Promise((resolve) => {
    setTimeout(() => resolve({ status: 200, data: { success: true, data: [] }, config, headers: {}, statusText: '' }), 6000);
  });
  openApp('/orders');
  await act(() => vi.advanceTimersByTimeAsync(4500));
  expect(screen.getByText(/server is waking up/)).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(9000));
  await waitFor(() => expect(screen.queryByText(/server is waking up/)).not.toBeInTheDocument());
});
