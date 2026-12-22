import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosResponse } from 'axios';
import { beforeEach, expect, test, vi } from 'vitest';
import api from '../services/api';
import { logInAs, openApp, people } from './helpers';

const { fake } = vi.hoisted(() => {
  const handlers: Record<string, Set<(data?: unknown) => void>> = {};
  return {
    fake: {
      connected: true,
      on: (e: string, fn: () => void) => { (handlers[e] ??= new Set()).add(fn); },
      off: (e: string, fn: () => void) => { handlers[e]?.delete(fn); },
      emit: () => {},
      close: () => {},
      fire: (e: string, data?: unknown) => handlers[e]?.forEach((fn) => fn(data)),
    },
  };
});
vi.mock('../lib/socket', () => ({ getSocket: () => fake, closeSocket: () => {}, ask: () => Promise.resolve({ ok: true }) }));

const reply = (data: unknown) => ({ data: { success: true, data } }) as AxiosResponse;
const message = (id: string, text: string, sender: { _id: string; name: string; role: string }) =>
  ({ _id: id, conversationId: 'c1', text, senderId: sender, timestamp: '2026-12-01T10:00:00Z' });

beforeEach(() => {
  logInAs('buyer');
  const chat = { _id: 'c1', participants: [people.buyer, people.farmer], adId: null, messages: [message('m1', 'Hello', people.farmer)], hasMore: true };
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/chat/c1/messages?before=m1') return reply({ messages: [message('m0', 'Good morning', people.farmer)], hasMore: false });
    return reply(url === '/api/chat/c1' ? chat : []);
  });
});

test('messages from the other person appear without a reload, once each', async () => {
  openApp('/chat/c1');
  await screen.findByText('Hello');
  act(() => {
    fake.fire('receiveMessage', message('m2', 'Still available', people.farmer));
    fake.fire('receiveMessage', message('m2', 'Still available', people.farmer));
    fake.fire('receiveMessage', { ...message('m3', 'Other chat', people.farmer), conversationId: 'c2' });
  });
  expect(screen.getAllByText('Still available')).toHaveLength(1);
  expect(screen.queryByText('Other chat')).not.toBeInTheDocument();
});

test('a sent message shows once, even when the socket also delivers it', async () => {
  const sent = message('m4', 'I will take 200 kg', people.buyer);
  vi.spyOn(api, 'post').mockResolvedValue(reply(sent));
  openApp('/chat/c1');
  await screen.findByText('Hello');
  await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'I will take 200 kg{Enter}');
  await screen.findByText('I will take 200 kg');
  act(() => fake.fire('receiveMessage', sent));
  expect(screen.getAllByText('I will take 200 kg')).toHaveLength(1);
  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
});

test('older messages load on request, above the others', async () => {
  openApp('/chat/c1');
  await userEvent.click(await screen.findByRole('button', { name: 'Older messages' }));
  expect((await screen.findByText('Good morning')).compareDocumentPosition(screen.getByText('Hello'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.queryByRole('button', { name: 'Older messages' })).not.toBeInTheDocument();
});
