import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';
import { toast } from '../lib/toast';
import type { Notification } from '../types';
import { useAuth } from './AuthContext';

/** Fired for every notification that arrives live, so open pages can reload what changed. */
export const LIVE = 'live-notification';
export type LiveEvent = CustomEvent<Notification>;

type Live = { items: Notification[]; unread: number; markRead: () => void };
const EMPTY: Live = { items: [], unread: 0, markRead: () => {} };
const LiveContext = createContext<Live>(EMPTY);

export function LiveProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const path = useRef(pathname);
  const [inbox, setInbox] = useState<{ items: Notification[]; unread: number }>({ items: [], unread: 0 });
  const userId = user?._id;

  useEffect(() => { path.current = pathname; }, [pathname]);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    let stop = () => {};
    const load = () => api.get('/api/notifications')
      .then(({ data }) => { if (active && data.data?.items) setInbox(data.data); })
      .catch(() => {});

    const receive = (n: Notification) => {
      setInbox(({ items, unread }) => {
        const known = items.find((i) => i._id === n._id);
        return { items: [n, ...items.filter((i) => i._id !== n._id)].slice(0, 20), unread: known && !known.read ? unread : unread + 1 };
      });
      window.dispatchEvent(new CustomEvent(LIVE, { detail: n }));
      if (path.current !== n.link) toast(n.text, 'info', n.link);
    };

    import('../lib/socket').then(({ getSocket }) => {
      if (!active) return;
      const socket = getSocket();
      socket.on('notification', receive);
      // Also after a reconnect: whatever happened while offline is in the list.
      socket.on('connect', load);
      stop = () => { socket.off('notification', receive); socket.off('connect', load); };
    });
    load();
    return () => { active = false; stop(); setInbox({ items: [], unread: 0 }); };
  }, [userId]);

  const markRead = useCallback(() => {
    setInbox((s) => (s.unread ? { items: s.items.map((i) => ({ ...i, read: true })), unread: 0 } : s));
    api.put('/api/notifications/read').catch(() => {});
  }, []);

  const value = useMemo(() => ({ ...inbox, markRead }), [inbox, markRead]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export const useInbox = () => useContext(LiveContext);
