import { loadImage } from "./images";

export interface BackDetails {
  blurb?: string;
  note?: string;
  developer?: string;
  publisher?: string;
  shots: HTMLImageElement[];
}

type RawBack = Omit<BackDetails, "shots"> & { shots?: string[] };

const MAX_CACHED_DETAILS = 16;

const metaPending = new Map<string, Promise<RawBack>>();
const pending = new Map<string, Promise<BackDetails>>();
const loaded = new Map<string, BackDetails>();
const listeners = new Set<() => void>();

function putLoaded(id: string, details: BackDetails) {
  loaded.delete(id);
  loaded.set(id, details);
  while (loaded.size > MAX_CACHED_DETAILS) {
    const oldest = loaded.keys().next().value;
    if (oldest === undefined) break;
    loaded.delete(oldest);
    pending.delete(oldest);
    metaPending.delete(oldest);
  }
}

function fetchMeta(id: string): Promise<RawBack> {
  let req = metaPending.get(id);
  if (!req) {
    req = fetch(`/games/${id}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<RawBack>) : {}))
      .catch(() => {
        metaPending.delete(id);
        return {};
      });
    metaPending.set(id, req);
  }
  return req;
}

export function prefetchBack(id: string) {
  if (!loaded.has(id) && !metaPending.has(id)) {
    void fetchMeta(id);
  }
}

export function loadBack(id: string) {
  const existing = loadedBack(id);
  if (existing) return Promise.resolve(existing);

  let back = pending.get(id);
  if (!back) {
    back = fetchMeta(id)
      .then(async (data) => {
        const shots = await Promise.all(
          (data.shots ?? []).map((src) => loadImage(src).catch(() => null))
        );
        const details: BackDetails = {
          ...data,
          shots: shots.filter((img): img is HTMLImageElement => img !== null),
        };
        putLoaded(id, details);
        return details;
      })
      .catch(() => {
        pending.delete(id);
        return { shots: [] };
      });
    pending.set(id, back);
  }
  return back;
}

export function loadedBack(id: string) {
  const details = loaded.get(id);
  if (details) {
    loaded.delete(id);
    loaded.set(id, details);
  }
  return details;
}

export function setNote(id: string, note: string | undefined) {
  const next = { ...(loaded.get(id) ?? { shots: [] }), note };
  putLoaded(id, next);
  pending.set(id, Promise.resolve(next));
  for (const listener of listeners) listener();
}

export function subscribeBack(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
