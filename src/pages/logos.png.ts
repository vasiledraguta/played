import type { APIRoute } from "astro";
import { sortedGames } from "@/lib/games";
import { LOGO_HEIGHT, LOGO_WIDTH, sprite } from "@/lib/spineArt";

export const GET: APIRoute = async () => {
  const entries = await sortedGames();
  const image = await sprite(
    entries.map(({ data }) => data.logoArt),
    LOGO_WIDTH,
    LOGO_HEIGHT
  )
    .png({ palette: true, colours: 256, effort: 10, compressionLevel: 9 })
    .toBuffer();
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png" },
  });
};
