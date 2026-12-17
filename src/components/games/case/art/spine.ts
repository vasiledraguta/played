import type { ShelfGame } from "@/lib/games";
import { SANS } from "../../fonts";
import { SPINE, SPINE_INK, SPINE_LIGHT } from "../../spine";
import { canvasToTexture, createSurface } from "./canvas";

const SPINE_SCALE = 3;

export function spineTexture(
  sprites: HTMLImageElement[],
  { title, tone, font, index, hasLogo }: ShelfGame
) {
  const width = SPINE.width * SPINE_SCALE;
  const height = SPINE.height * SPINE_SCALE;
  const [canvas, ctx] = createSurface(width, height);

  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  for (const sprite of sprites) {
    const cell = sprite.naturalHeight * (SPINE.width / SPINE.height);
    ctx.drawImage(
      sprite,
      index * cell,
      0,
      cell,
      sprite.naturalHeight,
      0,
      0,
      width,
      height
    );
  }

  const light = ctx.createLinearGradient(0, 0, width, 0);
  for (const [at, color] of SPINE_LIGHT) light.addColorStop(at / 100, color);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);

  if (hasLogo) return canvasToTexture(canvas);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(width / 2, height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.font = `600 ${font * SPINE_SCALE}px ${SANS}`;
  ctx.letterSpacing = `${(font * SPINE_SCALE) / SPINE.tracking}px`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
  ctx.shadowBlur = 2 * SPINE_SCALE;
  ctx.fillStyle = SPINE_INK.light;
  ctx.fillText(
    title.toUpperCase(),
    0,
    0,
    (SPINE.height - 2 * SPINE.pad) * SPINE_SCALE
  );

  return canvasToTexture(canvas);
}
