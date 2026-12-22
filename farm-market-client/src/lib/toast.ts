export type Toast = { id: number; text: string; kind: 'good' | 'bad' | 'info'; link?: string };

let next = 1;
let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const change = (list: Toast[]) => { toasts = list; listeners.forEach((l) => l()); };

export const toastStore = {
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => toasts,
  remove: (id: number) => change(toasts.filter((t) => t.id !== id)),
};

export function toast(text: string, kind: Toast['kind'] = 'good', link?: string) {
  const id = next++;
  change([...toasts.slice(-2), { id, text, kind, link }]);
  setTimeout(() => toastStore.remove(id), kind === 'bad' ? 8000 : 5000);
  return id;
}
