import type { APIRoute } from "astro";
import { sortedGames } from "@/lib/games";
import { ART_HEIGHT, ART_WIDTH, cachedSprite, sprite } from "@/lib/spineArt";

export const GET: APIRoute = async () => {
  const entries = await sortedGames();
  const cells = entries.map(({ data }) => data.spineCell);
  const image = await cachedSprite("spines-v3", cells, () =>
    sprite(cells, ART_WIDTH, ART_HEIGHT)
      .webp({ quality: 90, smartSubsample: true })
      .toBuffer()
  );
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp" },
  });
};
