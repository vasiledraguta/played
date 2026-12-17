import { createHash } from "node:crypto";
import { getCollection, type CollectionEntry } from "astro:content";
import { getImage } from "astro:assets";

const TITLE_SPACE = 206;
const GLYPH = 0.8;

function spineFont(title: string) {
  const fit = Math.floor(TITLE_SPACE / (title.length * GLYPH));
  return Math.max(8, Math.min(13, fit));
}

export async function sortedGames() {
  const entries = await getCollection("games");
  return entries.sort((a, b) => a.data.order - b.data.order);
}

function spriteUrl(
  path: string,
  entries: CollectionEntry<"games">[],
  cell: (data: CollectionEntry<"games">["data"]) => string | undefined
) {
  const hash = createHash("sha1");
  for (const { id, data } of entries) hash.update(`${id}:${cell(data) ?? ""}`);
  return `${path}?v=${hash.digest("hex").slice(0, 10)}`;
}

function discUrl(id: string, logo: string | undefined) {
  if (!logo) return "";
  const version = createHash("sha1").update(logo).digest("hex").slice(0, 10);
  return `/discs/${id}.webp?v=${version}`;
}

export async function getGames() {
  const entries = await sortedGames();
  const sprite = spriteUrl("/spines.webp", entries, (data) => data.art);
  const logos = spriteUrl("/logos.webp", entries, (data) => data.logoArt);
  return Promise.all(
    entries.map(async ({ id, data }, index) => {
      const cover = await getImage({
        src: data.cover,
        width: 720,
        height: 1008,
        fit: "contain",
        format: "webp",
        quality: 82,
      });
      return {
        id,
        title: data.title,
        sprite,
        logos,
        index,
        hasLogo: Boolean(data.logoArt),
        meta: String(data.year),
        cover: cover.src,
        color: data.color,
        tone: data.tone,
        font: spineFont(data.title),
        ink: data.discInk,
        disc: discUrl(id, data.discLogo),
        developer: data.developer ?? "",
        publisher: data.publisher ?? "",
      };
    })
  );
}

export type ShelfGame = Awaited<ReturnType<typeof getGames>>[number];
