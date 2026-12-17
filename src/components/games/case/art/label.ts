import type { ShelfGame } from "@/lib/games";
import { MONO, SANS } from "../../fonts";
import { DISC_LABEL_RADIUS } from "../constants";
import {
  canvasToDataTexture,
  canvasToTexture,
  createSurface,
  wrapText,
} from "./canvas";

const SIZE = 1024;
const CENTER = SIZE / 2;
const TAU = Math.PI * 2;

const SILVER = "#d4d7dc";
const ETCH = "rgba(143, 149, 157, 0.75)";
const BLACK = "#1b1b1b";
const SILVER_ROUGHNESS = 0.2;
const ETCH_ROUGHNESS = 0.55;
const INK_ROUGHNESS = 0.62;
const LIGHT_INK = 0.25;

const BAND_INNER = 0.468;
const BAND_OUTER = 0.584;
const BAND_TEXT = 0.527;
const LOGO_BOX = { y: -0.315, width: 0.5 };
const LOGO_AREA = {
  top: 0.36,
  bottom: 0.25,
  floor: 0.215,
  radius: 0.44,
  halfWidth: 0.31,
  maxHeight: 0.22,
};

const px = (r: number) => (r * CENTER) / DISC_LABEL_RADIUS;

function surfaceChannels(
  iridescence: number,
  roughness: number,
  metal: number
) {
  const c = (v: number) => Math.round(v * 255);
  return `rgb(${c(iridescence)} ${c(roughness)} ${c(metal)})`;
}

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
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
      CENTER + radius * Math.cos(angle),
      CENTER + radius * Math.sin(angle)
    );
    ctx.rotate(top ? angle + Math.PI / 2 : angle - Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    angle += top ? step / 2 : -step / 2;
  }
}

function fitArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  r: number,
  top: boolean,
  font: (size: number) => string,
  size: number,
  maxAngle: number
) {
  const radius = px(r);
  let current = size;
  ctx.font = font(px(current));
  while (current > 0.016 && ctx.measureText(text).width / radius > maxAngle) {
    current -= 0.001;
    ctx.font = font(px(current));
  }
  drawArcText(ctx, text, radius, top);
}

function luminance(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

function setText(ctx: CanvasRenderingContext2D, fill: string) {
  ctx.fillStyle = fill;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
}

function catalogue(game: ShelfGame) {
  return `PLYD-${String(game.index + 1).padStart(4, "0")}`;
}

function drawEtch(ctx: CanvasRenderingContext2D, fill: string, code: string) {
  ctx.save();
  setText(ctx, fill);
  ctx.font = `400 ${px(0.014)}px ${MONO}`;
  ctx.letterSpacing = `${px(0.003)}px`;
  drawArcText(ctx, `${code}-01  A2  ·  M07`, px(0.198), false);
  drawArcText(ctx, "▲ 3", px(0.198), true);
  ctx.restore();
}

function logoPlacement(aspect: number) {
  let best = { y: LOGO_AREA.top, width: 0, height: 0 };
  for (let y = LOGO_AREA.top; y >= LOGO_AREA.bottom; y -= 0.005) {
    const fits = (h: number) =>
      (aspect * h) / 2 <= LOGO_AREA.halfWidth &&
      ((aspect * h) / 2) ** 2 + (y + h / 2) ** 2 <= LOGO_AREA.radius ** 2;
    let low = 0;
    let high = Math.min(LOGO_AREA.maxHeight, 2 * (y - LOGO_AREA.floor));
    if (high <= 0) continue;
    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      if (fits(mid)) low = mid;
      else high = mid;
    }
    if (low * low * aspect > best.width * best.height) {
      best = { y, width: low * aspect, height: low };
    }
  }
  return best;
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement) {
  const { y, width, height } = logoPlacement(
    logo.naturalWidth / logo.naturalHeight
  );
  ctx.drawImage(
    logo,
    CENTER + px(-width / 2),
    CENTER + px(-y - height / 2),
    px(width),
    px(height)
  );
}

function drawTitle(ctx: CanvasRenderingContext2D, title: string) {
  ctx.save();
  setText(ctx, BLACK);
  let size = 0.07;
  let lines: string[] = [];
  while (size > 0.035) {
    ctx.font = `700 ${px(size)}px ${SANS}`;
    lines = wrapText(ctx, title, px(LOGO_BOX.width), 2);
    if (!lines.some((line) => line.endsWith("…"))) break;
    size -= 0.005;
  }
  const lead = size * 1.1;
  const top = LOGO_BOX.y - ((lines.length - 1) * lead) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, CENTER, CENTER + px(top + i * lead));
  });
  ctx.restore();
}

function drawInk(
  ctx: CanvasRenderingContext2D,
  game: ShelfGame,
  logo: HTMLImageElement | null,
  code: string
) {
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, px(BAND_OUTER), 0, TAU);
  ctx.arc(CENTER, CENTER, px(BAND_INNER), 0, TAU, true);
  ctx.fillStyle = game.ink;
  ctx.fill();

  ctx.save();
  if (luminance(game.ink) > LIGHT_INK) setText(ctx, BLACK);
  else {
    ctx.globalCompositeOperation = "destination-out";
    setText(ctx, "#000");
  }
  ctx.letterSpacing = `${px(0.012)}px`;
  fitArcText(
    ctx,
    game.title.toUpperCase(),
    BAND_TEXT,
    true,
    (size) => `700 ${size}px ${SANS}`,
    0.03,
    Math.PI * 0.8
  );
  ctx.letterSpacing = `${px(0.005)}px`;
  const legal = [
    game.developer.toUpperCase(),
    game.meta,
    "DISC 1 OF 1",
    code,
    "MADE IN EU",
  ]
    .filter(Boolean)
    .join("  ·  ");
  fitArcText(
    ctx,
    legal,
    BAND_TEXT,
    false,
    (size) => `500 ${size}px ${MONO}`,
    0.026,
    Math.PI * 0.92
  );
  ctx.restore();

  ctx.beginPath();
  ctx.arc(CENTER, CENTER, px(0.452), 0, TAU);
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = px(0.004);
  ctx.stroke();

  if (logo) drawLogo(ctx, logo);
  else drawTitle(ctx, game.title);

  ctx.save();
  setText(ctx, BLACK);
  ctx.font = `500 ${px(0.042)}px ${MONO}`;
  ctx.fillText(game.meta, CENTER + px(-0.33), CENTER);
  ctx.fillText("DISC 1", CENTER + px(0.33), CENTER);
  ctx.font = `500 ${px(0.03)}px ${MONO}`;
  ctx.letterSpacing = `${px(0.004)}px`;
  ctx.fillText(code, CENTER, CENTER + px(0.29));
  ctx.restore();
}

export function labelTextures(game: ShelfGame, logo: HTMLImageElement | null) {
  const code = catalogue(game);
  const [ink, inkCtx] = createSurface(SIZE, SIZE);
  drawInk(inkCtx, game, logo, code);

  const [color, colorCtx] = createSurface(SIZE, SIZE);
  colorCtx.fillStyle = SILVER;
  colorCtx.fillRect(0, 0, SIZE, SIZE);
  drawEtch(colorCtx, ETCH, code);
  colorCtx.drawImage(ink, 0, 0);

  const [surface, surfaceCtx] = createSurface(SIZE, SIZE);
  surfaceCtx.fillStyle = surfaceChannels(1, SILVER_ROUGHNESS, 1);
  surfaceCtx.fillRect(0, 0, SIZE, SIZE);
  drawEtch(surfaceCtx, surfaceChannels(1, ETCH_ROUGHNESS, 1), code);
  inkCtx.globalCompositeOperation = "source-in";
  inkCtx.fillStyle = surfaceChannels(0, INK_ROUGHNESS, 0);
  inkCtx.fillRect(0, 0, SIZE, SIZE);
  surfaceCtx.drawImage(ink, 0, 0);
  ink.width = 0;
  ink.height = 0;

  return { map: canvasToTexture(color), surface: canvasToDataTexture(surface) };
}
