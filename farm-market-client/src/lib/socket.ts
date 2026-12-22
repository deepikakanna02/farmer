import { io, type Socket } from 'socket.io-client';
import { API_URL } from '../services/api';

type Ack = { ok: boolean; message?: string };

let socket: Socket | null = null;

/** One connection for the whole app, opened the first time a page needs it. */
export function getSocket(): Socket {
  if (!socket) {
    // auth is a function so a reconnect after a new login sends the new token.
    socket = io(API_URL, { auth: (cb) => cb({ token: localStorage.getItem('token') }) });
  }
  return socket;
}

export function closeSocket() {
  socket?.close();
  socket = null;
}

/** Sends an event and resolves with the server's answer, or rejects after 5 seconds. */
export const ask = (event: string, data: unknown): Promise<Ack> =>
  getSocket().timeout(5000).emitWithAck(event, data);
