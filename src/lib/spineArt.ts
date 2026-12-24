import sharp from "sharp";
import { ART_HEIGHT, ART_WIDTH } from "./spines/dimensions";

export { ART_HEIGHT, ART_WIDTH } from "./spines/dimensions";
export { cachedSprite, sprite } from "./spines/sprite";

export async function spineCell(spine: Buffer) {
  const cell = await sharp(spine)
    .resize(ART_WIDTH, ART_HEIGHT, { fit: "fill", kernel: "lanczos3" })
    .webp({ quality: 92, effort: 0 })
    .toBuffer();
  return cell.toString("base64");
}
