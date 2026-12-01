import { useEffect, useState } from "react";
import { loadImage } from "./images";

export interface BackDetails {
  blurb?: string;
  note?: string;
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

export function useBackDetails(id: string | undefined) {
  const [details, setDetails] = useState(() => id && loadedBack(id));
  useEffect(() => {
    if (!id) return setDetails(undefined);
    let live = true;
    setDetails(loadedBack(id));
    void loadBack(id).then((next) => live && setDetails(next));
    return () => {
      live = false;
    };
  }, [id]);
  return details || undefined;
}
