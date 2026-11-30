import { getCollection } from "astro:content";
import { getImage } from "astro:assets";

const TITLE_SPACE = 236;
const GLYPH = 0.8;

function spineFont(title: string) {
  const fit = Math.floor(TITLE_SPACE / (title.length * GLYPH));
  return Math.max(8, Math.min(13, fit));
}

export async function getGames() {
  const entries = await getCollection("games");
  return Promise.all(
    entries
      .sort((a, b) => a.data.year - b.data.year || a.data.order - b.data.order)
      .map(async ({ id, data }) => {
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
          meta: String(data.year),
          cover: cover.src,
          color: data.color,
          tone: data.tone,
          ink: data.ink,
          fit: data.fit ?? "cover",
          font: spineFont(data.title),
        };
      })
  );
}

export type ShelfGame = Awaited<ReturnType<typeof getGames>>[number];
