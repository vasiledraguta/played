import { SPINE_ART } from "@/components/games/spine";
import { applyCoverScrim, cropCoverStrip } from "./spines/cover";
import { fetchFirstImage, renderLogoCell } from "./spines/logo";

export {
  ART_HEIGHT,
  ART_WIDTH,
  LOGO_HEIGHT,
  LOGO_WIDTH,
} from "./spines/dimensions";
export { logoUrls } from "./spines/logo";
export { cachedSprite, sprite } from "./spines/sprite";

export async function spineArt(cover: Buffer, logos: string[]) {
  const [strip, source] = await Promise.all([
    cropCoverStrip(cover, SPINE_ART.focus),
    fetchFirstImage(logos),
  ]);
  const mark = source ? await renderLogoCell(source).catch(() => null) : null;
  const art = await applyCoverScrim(strip, mark);
  return { art, logo: mark?.logo };
}
