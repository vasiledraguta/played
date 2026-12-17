import type { ShelfGame } from "@/lib/games";
import type { BackDetails } from "../../backDetails";
import { MONO, SANS } from "../../fonts";
import {
  canvasToTexture,
  createRandom,
  createSurface,
  drawCropped,
  PAPER,
  withShadow,
  wrapText,
} from "./canvas";

const INK = "#f3e7c6";
const SERIF = 'Georgia, "Times New Roman", serif';
const HERO_MIN_WIDTH = 600;
const LOGICAL_WIDTH = 900;
const LOGICAL_HEIGHT = 1270;
const RENDER_WIDTH = 640;
const MARGIN = 60;

const THUMB_FALLBACKS: [[number, number], number][] = [
  [[0.3, 0.75], 2.6],
  [[0.8, 0.6], 2.2],
  [[0.5, 0.25], 2.4],
];

let washCanvas: HTMLCanvasElement | null = null;
let washCtx: CanvasRenderingContext2D | null = null;

function drawCaption(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth?: number
) {
  ctx.font = `700 15px ${SANS}`;
  ctx.letterSpacing = "3px";
  ctx.fillStyle = "rgba(20, 20, 20, 0.5)";
  ctx.fillText(text, x, y, maxWidth);
  ctx.letterSpacing = "0px";
}

function drawFramed(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  draw: () => void
) {
  withShadow(ctx, 20, () => {
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
  });
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  draw();
  ctx.restore();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
  ctx.stroke();
}

function drawWash(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number
) {
  if (!washCanvas || !washCtx) {
    [washCanvas, washCtx] = createSurface(12, 17);
  }
  washCtx.clearRect(0, 0, 12, 17);
  washCtx.drawImage(img, 0, 0, 12, 17);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(washCanvas, 0, 0, w, h);
  ctx.restore();
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  meta: string,
  developer: string | undefined
) {
  ctx.textAlign = "center";
  const heading = title.toUpperCase();
  ctx.font = `700 92px ${SERIF}`;
  const size = Math.min(
    92,
    Math.floor(
      (92 * (LOGICAL_WIDTH - 2 * MARGIN)) / ctx.measureText(heading).width
    )
  );
  ctx.fillStyle = INK;
  withShadow(ctx, 14, () => {
    ctx.font = `700 ${size}px ${SERIF}`;
    ctx.fillText(heading, LOGICAL_WIDTH / 2, 132);
  });

  const byline = [developer, meta].filter(Boolean).join("  ·  ");
  if (byline) {
    ctx.font = `600 24px ${SANS}`;
    ctx.letterSpacing = "5px";
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.fillText(
      byline.toUpperCase(),
      LOGICAL_WIDTH / 2,
      184,
      LOGICAL_WIDTH - 2 * MARGIN
    );
    ctx.letterSpacing = "0px";
  }
}

function drawScreenshots(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  sourceShots: HTMLImageElement[]
) {
  const shots = [...sourceShots];
  const heroIndex = shots.findIndex((shot) => shot.width >= HERO_MIN_WIDTH);
  const hero = heroIndex >= 0 ? shots.splice(heroIndex, 1)[0] : null;
  const heroBox = [MARGIN, 222, LOGICAL_WIDTH - 2 * MARGIN, 439] as const;
  drawFramed(ctx, ...heroBox, () =>
    hero
      ? drawCropped(ctx, hero, [0.5, 0.5], 1, ...heroBox)
      : drawCropped(ctx, img, [0.5, 0.4], 1.6, ...heroBox)
  );

  const thumbW = 240;
  const thumbH = 135;
  const thumbY = 940;
  for (let i = 0; i < 3; i++) {
    const x = MARGIN + i * (thumbW + 30);
    const shot = shots[i];
    drawFramed(ctx, x, thumbY, thumbW, thumbH, () =>
      shot
        ? drawCropped(ctx, shot, [0.5, 0.5], 1, x, thumbY, thumbW, thumbH)
        : drawCropped(
            ctx,
            img,
            ...THUMB_FALLBACKS[i],
            x,
            thumbY,
            thumbW,
            thumbH
          )
    );
  }
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  title: string,
  meta: string,
  details: BackDetails
) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 1110, LOGICAL_WIDTH, 160);
  ctx.fillStyle = "#141414";
  ctx.textAlign = "left";
  ctx.font = `700 34px ${MONO}`;
  ctx.fillText(meta, MARGIN, 1196, 130);

  const credits: [string, string | undefined][] = [
    ["DEVELOPER", details.developer],
    ["PUBLISHER", details.publisher],
  ];
  credits.forEach(([label, name], i) => {
    if (!name) return;
    const x = 200 + i * 220;
    drawCaption(ctx, label, x, 1166);
    ctx.font = `700 22px ${SANS}`;
    ctx.fillStyle = "#141414";
    for (const [j, line] of wrapText(ctx, name, 200, 2).entries()) {
      ctx.fillText(line, x, 1196 + j * 26);
    }
  });

  const bars = createRandom(title);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(650, 1130, 200, 110);
  ctx.fillStyle = "#111111";
  for (let x = 664; x < 836;) {
    const bar = 2 + Math.floor(bars() * 4);
    ctx.fillRect(x, 1140, bar, 74);
    x += bar + 2 + Math.floor(bars() * 4);
  }
  ctx.font = `500 16px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText(String(Math.floor(bars() * 1e12)).padStart(12, "0"), 750, 1232);
}

export function backTexture(
  img: HTMLImageElement,
  { title, meta, color }: ShelfGame,
  details: BackDetails,
  shots: HTMLImageElement[]
) {
  const scale = RENDER_WIDTH / LOGICAL_WIDTH;
  const [canvas, ctx] = createSurface(
    Math.round(LOGICAL_WIDTH * scale),
    Math.round(LOGICAL_HEIGHT * scale)
  );
  ctx.scale(scale, scale);

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  drawWash(ctx, img, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  const shade = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  shade.addColorStop(0, "rgba(0, 0, 0, 0.45)");
  shade.addColorStop(0.5, "rgba(0, 0, 0, 0.6)");
  shade.addColorStop(1, "rgba(0, 0, 0, 0.8)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  drawHeader(ctx, title, meta, details.developer);
  drawScreenshots(ctx, img, shots);

  if (details.blurb) {
    ctx.textAlign = "left";
    ctx.font = `400 27px ${SANS}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    const lines = wrapText(ctx, details.blurb, LOGICAL_WIDTH - 2 * MARGIN, 5);
    const top = 700 + (5 - lines.length) * 19;
    lines.forEach((line, i) => ctx.fillText(line, MARGIN, top + 27 + i * 38));
  }

  drawFooter(ctx, title, meta, details);
  return canvasToTexture(canvas);
}
