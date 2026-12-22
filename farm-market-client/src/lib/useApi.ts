import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../services/api';
import { LIVE, type LiveEvent } from '../context/LiveContext';

type State<T> = { url: string | null; data: T | null; error: string };

/**
 * Loads a URL and keeps showing the last answer while a new one is on its way.
 * With `live`, it loads again when a notification of one of those types arrives.
 */
export function useApi<T>(url: string | null, live?: string) {
  const [state, setState] = useState<State<T>>({ url: null, data: null, error: '' });
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    if (!url) return undefined;
    let current = true;
    api.get(url)
      .then((res) => { if (current) setState({ url, data: res.data.data, error: '' }); })
      .catch((err) => {
        if (current) setState((s) => ({ url, data: s.url === url ? s.data : null, error: errorMessage(err, 'Could not load this. Try again.') }));
      });
    return () => { current = false; };
  }, [url, round]);

  useEffect(() => {
    if (!live) return undefined;
    const onLive = (e: Event) => { if (live.split(' ').includes((e as LiveEvent).detail.type)) reload(); };
    window.addEventListener(LIVE, onLive);
    return () => window.removeEventListener(LIVE, onLive);
  }, [live, reload]);

  const setData = useCallback((change: (data: T) => T) => {
    setState((s) => (s.data ? { ...s, data: change(s.data) } : s));
  }, []);

  return { data: state.data, error: state.error, loading: state.url !== url, reload, setData };
}
