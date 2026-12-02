import type { APIRoute } from "astro";
import sharp from "sharp";
import { sortedGames } from "@/lib/games";
import { LOGO_HEIGHT, LOGO_WIDTH, sprite } from "@/lib/spineArt";

export const GET: APIRoute = async () => {
  const entries = await sortedGames();
  const quantized = await sprite(
    entries.map(({ data }) => data.logoArt),
    LOGO_WIDTH,
    LOGO_HEIGHT
  )
    .png({ palette: true, colours: 256, effort: 10 })
    .toBuffer();
  const image = await sharp(quantized)
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp" },
  });
};
