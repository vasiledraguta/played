export interface BackDetails {
  blurb?: string;
  note?: string;
  developer?: string;
  publisher?: string;
  shots?: string[];
}

type BackListener = (id: string, note: string | undefined) => void;

const cache = new Map<string, Promise<BackDetails>>();
const listeners = import.meta.env.DEV ? new Set<BackListener>() : null;

export function loadBack(id: string): Promise<BackDetails> {
  let req = cache.get(id);
  if (!req) {
    req = fetch(`/games/${id}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<BackDetails>) : {}))
      .catch(() => {
        cache.delete(id);
        return {};
      });
    cache.set(id, req);
  }
  return req;
}

export function setNote(id: string, note: string | undefined) {
  if (!import.meta.env.DEV) return;
  const existing = cache.get(id);
  cache.set(
    id,
    existing
      ? existing.then((data) => ({ ...data, note }))
      : Promise.resolve({ note })
  );
  for (const listener of listeners!) listener(id, note);
}

export function subscribeBack(listener: BackListener) {
  if (!import.meta.env.DEV) return () => {};
  listeners!.add(listener);
  return () => {
    listeners!.delete(listener);
  };
}
