import { SPINE_ART } from "@/components/games/spine";
import { applyCoverScrim, cropCoverStrip } from "./spines/cover";
import { renderLogoCell } from "./spines/logo";

export {
  ART_HEIGHT,
  ART_WIDTH,
  LOGO_HEIGHT,
  LOGO_WIDTH,
} from "./spines/dimensions";
export { fetchFirstImage, logoUrls } from "./spines/logo";
export { cachedSprite, sprite } from "./spines/sprite";

export async function spineArt(cover: Buffer, source: Buffer | null) {
  const strip = await cropCoverStrip(cover, SPINE_ART.focus);
  const mark = source ? await renderLogoCell(source).catch(() => null) : null;
  const art = await applyCoverScrim(strip, mark);
  return { art, logo: mark?.logo };
}
