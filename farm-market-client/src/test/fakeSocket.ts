/** Stands in for lib/socket. `fire` plays an event as if the server had sent it. */
type Handler = (data?: unknown) => void;
const handlers: Record<string, Set<Handler>> = {};
export const fake = {
  connected: true,
  on: (event: string, fn: Handler) => { (handlers[event] ??= new Set()).add(fn); },
  off: (event: string, fn: Handler) => { handlers[event]?.delete(fn); },
  emit: () => {},
  close: () => {},
  fire: (event: string, data?: unknown) => handlers[event]?.forEach((fn) => fn(data)),
};
export const getSocket = () => fake;
export const closeSocket = () => {};
export const ask = () => Promise.resolve({ ok: true });
