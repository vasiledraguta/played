import { createHash } from "node:crypto";
import { getCollection, type CollectionEntry } from "astro:content";
import { artUrl } from "./art/urls";

export async function sortedGames() {
  const entries = await getCollection("games");
  return entries.sort((a, b) => a.data.order - b.data.order);
}

function spriteUrl(entries: CollectionEntry<"games">[]) {
  const hash = createHash("sha1");
  for (const { id, data } of entries) hash.update(`${id}:${data.spineCell}`);
  return `/spines.webp?v=${hash.digest("hex").slice(0, 10)}`;
}

export async function getGames() {
  const entries = await sortedGames();
  const sprite = spriteUrl(entries);
  return entries.map(({ id, data }, index) => ({
    id,
    title: data.title,
    sprite,
    index,
    meta: String(data.year),
    cover: artUrl(id, "cover"),
    color: data.color,
    tone: data.tone,
    spineArt: artUrl(id, "spine"),
    discArt: artUrl(id, "disc"),
    hub: data.disc?.hub,
    developer: data.developer,
    publisher: data.publisher,
    blurb: data.blurb,
    shots: data.shots.map((_, i) => artUrl(id, `shot-${i + 1}`)),
  }));
}

export type ShelfGame = Awaited<ReturnType<typeof getGames>>[number];
