import type { ShelfGame } from "@/lib/games";
import { MONO, SANS } from "../../fonts";
import {
  canvasToTexture,
  CHARCOAL,
  createSurface,
  drawCropped,
  PAPER,
} from "./canvas";

const LOGICAL_SIZE = 1024;
const RENDER_SIZE = 640;

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  center: number,
  radius: number,
  top: boolean
) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  let total = 0;
  for (let i = 0; i < widths.length; i++) total += widths[i];
  total /= radius;
  let angle = top ? -Math.PI / 2 - total / 2 : Math.PI / 2 + total / 2;
  for (let i = 0; i < chars.length; i++) {
    const step = widths[i] / radius;
    angle += top ? step / 2 : -step / 2;
    ctx.save();
    ctx.translate(
      center + radius * Math.cos(angle),
      center + radius * Math.sin(angle)
    );
    ctx.rotate(top ? angle + Math.PI / 2 : angle - Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    angle += top ? step / 2 : -step / 2;
  }
}

export function labelTexture(
  img: HTMLImageElement,
  { title, meta }: ShelfGame
) {
  const scale = RENDER_SIZE / LOGICAL_SIZE;
  const center = LOGICAL_SIZE / 2;
  const [canvas, ctx] = createSurface(RENDER_SIZE, RENDER_SIZE);
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = "high";
  drawCropped(ctx, img, [0.5, 0.42], 1, 0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  const edge = ctx.createRadialGradient(
    center,
    center,
    center * 0.6,
    center,
    center,
    center
  );
  edge.addColorStop(0, "rgba(0, 0, 0, 0)");
  edge.addColorStop(1, "rgba(0, 0, 0, 0.3)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  const hole = center * (0.19 / 0.58);
  const ring = center * (0.285 / 0.58);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(center, center, ring, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(33, 32, 28, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center, center, ring - 9, 0, Math.PI * 2);
  ctx.stroke();

  const radius = (hole + ring) / 2 + 2;
  const heading = title.toUpperCase();
  let px = 30;
  ctx.font = `600 ${px}px ${SANS}`;
  ctx.letterSpacing = "4px";
  while (px > 16 && ctx.measureText(heading).width / radius > Math.PI * 0.9) {
    px -= 2;
    ctx.font = `600 ${px}px ${SANS}`;
  }
  ctx.fillStyle = CHARCOAL;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  drawArcText(ctx, heading, center, radius, true);
  ctx.font = `500 22px ${MONO}`;
  ctx.fillStyle = "rgba(33, 32, 28, 0.6)";
  drawArcText(ctx, meta, center, radius, false);
  ctx.letterSpacing = "0px";

  return canvasToTexture(canvas);
}
