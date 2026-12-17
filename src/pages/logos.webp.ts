import type { APIRoute } from "astro";
import sharp from "sharp";
import { sortedGames } from "@/lib/games";
import {
  LOGO_HEIGHT,
  LOGO_WIDTH,
  buildSpriteRaw,
  cachedSprite,
} from "@/lib/spineArt";

export const GET: APIRoute = async () => {
  const entries = await sortedGames();
  const cells = entries.map(({ data }) => data.logoArt);
  const image = await cachedSprite("logos-v2", cells, async () => {
    const quantized = await (
      await buildSpriteRaw(cells, LOGO_WIDTH, LOGO_HEIGHT, 4)
    )
      .png({ palette: true, colours: 256, effort: 10, compressionLevel: 0 })
      .toBuffer();
    return sharp(quantized).webp({ lossless: true, effort: 6 }).toBuffer();
  });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp" },
  });
};
