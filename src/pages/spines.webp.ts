import type { APIRoute } from "astro";
import { sortedGames } from "@/lib/games";
import { ART_HEIGHT, ART_WIDTH, sprite } from "@/lib/spineArt";

export const GET: APIRoute = async () => {
  const entries = await sortedGames();
  const image = await sprite(
    entries.map(({ data }) => data.art),
    ART_WIDTH,
    ART_HEIGHT
  )
    .webp({ quality: 74, smartSubsample: true })
    .toBuffer();
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp" },
  });
};
