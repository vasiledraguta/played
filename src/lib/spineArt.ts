import { SPINE_ART } from "@/components/games/spine";
import sharp from "sharp";
import { applyCoverScrim, cropCoverStrip } from "./spines/cover";
import { ART_HEIGHT, ART_WIDTH } from "./spines/dimensions";
import { renderLogoCell } from "./spines/logo";

export {
  ART_HEIGHT,
  ART_WIDTH,
  LOGO_HEIGHT,
  LOGO_WIDTH,
} from "./spines/dimensions";
export { cachedSprite, sprite } from "./spines/sprite";

export async function spineArt(cover: Buffer, source: Buffer | null) {
  const strip = await cropCoverStrip(cover, SPINE_ART.focus);
  const mark = source ? await renderLogoCell(source).catch(() => null) : null;
  const art = await applyCoverScrim(strip, mark);
  return { art, logo: mark?.logo };
}

export async function scannedSpineArt(scan: Buffer) {
  const art = await sharp(scan)
    .resize(ART_WIDTH, ART_HEIGHT, { fit: "fill", kernel: "lanczos3" })
    .webp({ quality: 92, effort: 0 })
    .toBuffer();
  return art.toString("base64");
}
