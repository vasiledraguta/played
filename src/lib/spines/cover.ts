import sharp from "sharp";
import { SPINE_ART } from "@/components/games/spine";
import { ART_HEIGHT, ART_WIDTH } from "./dimensions";

export async function cropCoverStrip(cover: Buffer, focus: number) {
  const source = sharp(cover);
  const { width, height } = await source.metadata();
  const sourceHeight = Math.round(height / SPINE_ART.zoom);
  const sourceWidth = Math.round((sourceHeight * ART_WIDTH) / ART_HEIGHT);
  const left = Math.round(
    Math.min(Math.max(width * focus - sourceWidth / 2, 0), width - sourceWidth)
  );
  return source
    .extract({
      left,
      top: Math.round((height - sourceHeight) / 2),
      width: sourceWidth,
      height: sourceHeight,
    })
    .resize(ART_WIDTH, ART_HEIGHT)
    .png({ compressionLevel: 0 })
    .toBuffer();
}

export async function applyCoverScrim(
  strip: Buffer,
  mark: { dark: boolean } | null
) {
  const scrim = mark?.dark
    ? { r: 240, g: 238, b: 232, alpha: 0.3 }
    : { r: 8, g: 8, b: 10, alpha: mark ? 0.5 : 0.42 };

  const art = await sharp(strip)
    .composite([
      {
        input: {
          create: {
            width: ART_WIDTH,
            height: ART_HEIGHT,
            channels: 4,
            background: scrim,
          },
        },
      },
    ])
    .removeAlpha()
    .webp({ quality: 92, effort: 0 })
    .toBuffer();

  return art.toString("base64");
}
