import type { APIRoute } from "astro";
import { sortedGames } from "@/lib/games";
import {
  ART_HEIGHT,
  ART_WIDTH,
  buildSpriteRaw,
  cachedSprite,
} from "@/lib/spineArt";

export const GET: APIRoute = async () => {
  const entries = await sortedGames();
  const cells = entries.map(({ data }) => data.art);
  const image = await cachedSprite("spines-v1", cells, async () =>
    (await buildSpriteRaw(cells, ART_WIDTH, ART_HEIGHT, 4))
      .webp({ quality: 74, smartSubsample: true })
      .toBuffer()
  );
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp" },
  });
};
