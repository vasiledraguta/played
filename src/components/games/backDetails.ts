import { loadImage } from "./images";

export interface BackDetails {
  blurb?: string;
  developer?: string;
  publisher?: string;
  shots: HTMLImageElement[];
}

const pending = new Map<string, Promise<BackDetails>>();
const loaded = new Map<string, BackDetails>();

export function loadBack(id: string) {
  let back = pending.get(id);
  if (!back) {
    back = fetch(`/games/${id}.json`)
      .then((res) => (res.ok ? res.json() : {}))
      .then(async (data: Omit<BackDetails, "shots"> & { shots?: string[] }) => {
        const shots = await Promise.all(
          (data.shots ?? []).map((src) => loadImage(src).catch(() => null))
        );
        const details = {
          ...data,
          shots: shots.filter((img) => img !== null),
        };
        loaded.set(id, details);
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
  return loaded.get(id);
}
