import axios from 'axios';
import { toast, toastStore } from '../lib/toast';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

/** Fired when the server no longer accepts our token, so the app can log out. */
export const SESSION_EXPIRED = 'session-expired';

const api = axios.create({ baseURL: API_URL });

// The free server sleeps when nobody uses it. Say so instead of looking frozen.
let waiting = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let notice = 0;
const started = () => {
  waiting += 1;
  timer ??= setTimeout(() => { notice = toast('The server is waking up. This can take up to a minute.', 'info'); }, 4000);
};
const finished = () => {
  waiting -= 1;
  if (waiting) return;
  clearTimeout(timer);
  timer = undefined;
  if (notice) toastStore.remove(notice);
  notice = 0;
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  started();
  return config;
});

api.interceptors.response.use((response) => {
  finished();
  return response;
}, (error) => {
  finished();
  // A wrong password is also a 401, but there is no token to expire yet.
  if (error.response?.status === 401 && localStorage.getItem('token')) {
    window.dispatchEvent(new Event(SESSION_EXPIRED));
  }
  return Promise.reject(error);
});

/** The server's own message when there is one, otherwise a sentence that says what to do. */
export function errorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Could not reach the server. Check your connection and try again.';
    return error.response.data?.message || fallback;
  }
  return fallback;
}

/** Photo paths are stored relative to the API. */
export const photoUrl = (path: string) => (path.startsWith('http') ? path : `${API_URL}${path}`);

export default api;
