import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { expect, test, vi } from 'vitest';
import api, { SESSION_EXPIRED, errorMessage, photoUrl } from '../services/api';
import { logInAs, openApp, people } from './helpers';

const reply = (data: unknown) => ({ data: { success: true, data } }) as AxiosResponse;

test('a page that needs a login sends you to it and back again', async () => {
  vi.spyOn(api, 'post').mockResolvedValue(reply({ ...people.buyer, token: 't' }));
  vi.spyOn(api, 'get').mockResolvedValue(reply([]));
  openApp('/my-offers');
  await userEvent.type(await screen.findByLabelText(/email/i), 'ravi@example.com');
  await userEvent.type(screen.getByLabelText(/^password/i), 'password123');
  await userEvent.click(screen.getByRole('button', { name: /sign in|log in/i }));
  expect(await screen.findByRole('heading', { name: /my sent offers|my offers/i })).toBeInTheDocument();
  // The token is kept on its own, not duplicated inside the saved user.
  expect(JSON.parse(localStorage.getItem('user')!)).toEqual(people.buyer);
});

test('signing up logs you in straight away', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue(reply({ ...people.farmer, token: 't' }));
  vi.spyOn(api, 'get').mockResolvedValue(reply([]));
  openApp('/register');
  await userEvent.type(await screen.findByLabelText(/name/i), 'Asha');
  await userEvent.type(screen.getByLabelText(/email/i), 'asha@example.com');
  await userEvent.type(screen.getByLabelText(/^password/i), 'password123');
  await userEvent.click(screen.getByRole('radio', { name: /farmer/i }));
  await userEvent.click(screen.getByRole('button', { name: /create account/i }));
  await waitFor(() => expect(localStorage.getItem('token')).toBe('t'));
  expect(post.mock.calls[0][1]).toMatchObject({ role: 'farmer', email: 'asha@example.com' });
});

test('the invite code field appears only for representatives', async () => {
  openApp('/register');
  expect(screen.queryByLabelText(/invite code/i)).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole('radio', { name: /rep/i }));
  expect(screen.getByLabelText(/invite code/i)).toBeInTheDocument();
});

test('an expired session logs you out', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(reply([]));
  logInAs('buyer');
  openApp('/jobs');
  await screen.findByRole('heading', { name: /job/i, level: 2 }).catch(() => screen.findByRole('heading', { name: /job/i, level: 1 }));
  act(() => { window.dispatchEvent(new Event(SESSION_EXPIRED)); });
  expect(await screen.findByLabelText(/^password/i)).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBeNull();
});

test('broken saved data does not stop the app from opening', async () => {
  localStorage.setItem('user', '{broken');
  openApp('/login');
  expect(await screen.findByLabelText(/email/i)).toBeInTheDocument();
});

test('an unknown address says so', async () => {
  openApp('/nope');
  expect(await screen.findByText(/does not exist/i)).toBeInTheDocument();
});

test('error messages come from the server, or explain a lost connection', () => {
  const failed = new AxiosError('x', '400', undefined, undefined, { data: { message: 'Quantity is required' } } as AxiosResponse);
  expect(errorMessage(failed, 'Failed')).toBe('Quantity is required');
  expect(errorMessage(new AxiosError('Network Error'), 'Failed')).toMatch(/could not reach the server/i);
  expect(errorMessage(new Error('boom'), 'Failed')).toBe('Failed');
  expect(photoUrl('/api/images/1')).toBe('http://localhost:5000/api/images/1');
  expect(photoUrl('https://cdn/x.png')).toBe('https://cdn/x.png');
});
