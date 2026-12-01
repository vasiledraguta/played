import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { ShelfGame } from "@/lib/games";
import type { BackDetails } from "./backDetails";
import { HAND, MONO, SANS } from "./fonts";
import { SPINE, SPINE_INK, SPINE_LIGHT } from "./spine";

const INK = "#f3e7c6";
const PAPER = "#f2f1ec";
const CHARCOAL = "#21201c";
const SERIF = 'Georgia, "Times New Roman", serif';

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")!] as const;
}

function texture(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function crop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  [fx, fy]: [number, number],
  zoom: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const sw = Math.min(img.width / zoom, (img.height / zoom) * (w / h));
  const sh = sw * (h / w);
  const sx = Math.min(Math.max(fx * img.width - sw / 2, 0), img.width - sw);
  const sy = Math.min(Math.max(fy * img.height - sh / 2, 0), img.height - sh);
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function shadowed(
  ctx: CanvasRenderingContext2D,
  blur: number,
  draw: () => void
) {
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = blur / 3;
  draw();
  ctx.restore();
}

function caption(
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

function textLines(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  x: number,
  y: number,
  width: number,
  rows: number,
  color: string
) {
  ctx.fillStyle = color;
  for (let i = 0; i < rows; i++) {
    const end = 0.86 + rand() * 0.14;
    ctx.fillRect(x, y + i * 26, width * end, 12);
  }
}

function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  rows: number
) {
  const lines: string[] = [];
  let line = "";
  const words = text.split(" ");
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (lines.length === rows - 1) {
      let last = line;
      while (last && ctx.measureText(`${last}…`).width > width) {
        last = last.slice(0, last.lastIndexOf(" "));
      }
      lines.push(`${last.replace(/[,.;:]$/, "")}…`);
      return lines;
    }
    lines.push(line);
    line = words[i];
  }
  if (line) lines.push(line);
  return lines;
}

function frame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  draw: () => void
) {
  shadowed(ctx, 26, () => {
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

function wash(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number
) {
  const [small, sctx] = surface(12, 17);
  sctx.drawImage(img, 0, 0, 12, 17);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, w, h);
  ctx.restore();
}

const HERO_MIN = 600;

export function backTexture(
  img: HTMLImageElement,
  { title, meta, color }: ShelfGame,
  details: BackDetails = { shots: [] }
) {
  const W = 900;
  const H = 1270;
  const M = 60;
  const [canvas, ctx] = surface(W, H);
  const rand = random(title);

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  wash(ctx, img, W, H);
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(0, 0, 0, 0.45)");
  shade.addColorStop(0.5, "rgba(0, 0, 0, 0.6)");
  shade.addColorStop(1, "rgba(0, 0, 0, 0.8)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  const heading = title.toUpperCase();
  ctx.font = `700 92px ${SERIF}`;
  const size = Math.min(
    92,
    Math.floor((92 * (W - 2 * M)) / ctx.measureText(heading).width)
  );
  ctx.fillStyle = INK;
  shadowed(ctx, 18, () => {
    ctx.font = `700 ${size}px ${SERIF}`;
    ctx.fillText(heading, W / 2, 132);
  });
  const byline = [details.developer, meta].filter(Boolean).join("  ·  ");
  if (byline) {
    ctx.font = `600 24px ${SANS}`;
    ctx.letterSpacing = "5px";
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.fillText(byline.toUpperCase(), W / 2, 184, W - 2 * M);
    ctx.letterSpacing = "0px";
  }

  const shots = [...details.shots];
  const heroIndex = shots.findIndex((shot) => shot.width >= HERO_MIN);
  const hero = heroIndex >= 0 ? shots.splice(heroIndex, 1)[0] : null;
  const heroBox = [M, 222, W - 2 * M, 439] as const;
  frame(ctx, ...heroBox, () =>
    hero
      ? crop(ctx, hero, [0.5, 0.5], 1, ...heroBox)
      : crop(ctx, img, [0.5, 0.4], 1.6, ...heroBox)
  );

  const fallback: [[number, number], number][] = [
    [[0.3, 0.75], 2.6],
    [[0.8, 0.6], 2.2],
    [[0.5, 0.25], 2.4],
  ];
  const thumbW = 240;
  const thumbH = 135;
  const thumbY = 940;
  for (let i = 0; i < 3; i++) {
    const x = M + i * (thumbW + 30);
    const shot = shots[i];
    frame(ctx, x, thumbY, thumbW, thumbH, () =>
      shot
        ? crop(ctx, shot, [0.5, 0.5], 1, x, thumbY, thumbW, thumbH)
        : crop(ctx, img, ...fallback[i], x, thumbY, thumbW, thumbH)
    );
  }

  if (details.blurb) {
    ctx.textAlign = "left";
    ctx.font = `400 27px ${SANS}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    const lines = wrap(ctx, details.blurb, W - 2 * M, 5);
    const top = 700 + (5 - lines.length) * 19;
    lines.forEach((line, i) => ctx.fillText(line, M, top + 27 + i * 38));
  }

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 1110, W, 160);
  ctx.fillStyle = "#141414";
  ctx.textAlign = "left";
  ctx.font = `700 34px ${MONO}`;
  ctx.fillText(meta, M, 1196, 130);

  const credits: [string, string | undefined][] = [
    ["DEVELOPER", details.developer],
    ["PUBLISHER", details.publisher],
  ];
  if (credits.some(([, name]) => name)) {
    credits.forEach(([label, name], i) => {
      if (!name) return;
      const x = 200 + i * 220;
      caption(ctx, label, x, 1166);
      ctx.font = `700 22px ${SANS}`;
      ctx.fillStyle = "#141414";
      for (const [j, line] of wrap(ctx, name, 200, 2).entries()) {
        ctx.fillText(line, x, 1196 + j * 26);
      }
    });
  } else {
    textLines(ctx, rand, 200, 1146, 400, 3, "rgba(0, 0, 0, 0.18)");
  }

  const bars = random(title);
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

  return texture(canvas);
}

function band(img: HTMLImageElement, fy: number, fh: number) {
  const [, ctx] = surface(1, 1);
  ctx.drawImage(
    img,
    0,
    fy * img.height,
    img.width,
    Math.max(1, fh * img.height),
    0,
    0,
    1,
    1
  );
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}

export function coverTexture(img: HTMLImageElement, fit: ShelfGame["fit"]) {
  const w = 720;
  const h = 1008;
  const [canvas, ctx] = surface(w, h);
  const scale =
    fit === "cover"
      ? Math.max(w / img.width, h / img.height)
      : Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  if (fit === "contain") {
    ctx.fillStyle = band(img, 0, 0.03);
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = band(img, 0.97, 0.03);
    ctx.fillRect(0, h / 2, w, h / 2);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return texture(canvas);
}

export function spineTexture(
  sprites: HTMLImageElement[],
  { title, tone, font, index, hasLogo }: ShelfGame
) {
  const k = 6;
  const w = SPINE.width * k;
  const h = SPINE.height * k;
  const [canvas, ctx] = surface(w, h);

  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, w, h);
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
      w,
      h
    );
  }

  const light = ctx.createLinearGradient(0, 0, w, 0);
  for (const [at, color] of SPINE_LIGHT) light.addColorStop(at / 100, color);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);

  if (hasLogo) return texture(canvas);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(w / 2, h / 2);
  ctx.rotate(Math.PI / 2);
  ctx.font = `600 ${font * k}px ${SANS}`;
  ctx.letterSpacing = `${(font * k) / SPINE.tracking}px`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
  ctx.shadowBlur = 2 * k;
  ctx.fillStyle = SPINE_INK.light;
  ctx.fillText(title.toUpperCase(), 0, 0, (SPINE.height - 2 * SPINE.pad) * k);

  return texture(canvas);
}

function arcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  c: number,
  r: number,
  top: boolean
) {
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, width) => sum + width, 0) / r;
  let angle = top ? -Math.PI / 2 - total / 2 : Math.PI / 2 + total / 2;
  [...text].forEach((ch, i) => {
    const step = widths[i] / r;
    angle += top ? step / 2 : -step / 2;
    ctx.save();
    ctx.translate(c + r * Math.cos(angle), c + r * Math.sin(angle));
    ctx.rotate(top ? angle + Math.PI / 2 : angle - Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    angle += top ? step / 2 : -step / 2;
  });
}

export function labelTexture(
  img: HTMLImageElement,
  { title, meta }: ShelfGame
) {
  const size = 1024;
  const c = size / 2;
  const [canvas, ctx] = surface(size, size);
  ctx.imageSmoothingQuality = "high";
  crop(ctx, img, [0.5, 0.42], 1, 0, 0, size, size);

  const edge = ctx.createRadialGradient(c, c, c * 0.6, c, c, c);
  edge.addColorStop(0, "rgba(0, 0, 0, 0)");
  edge.addColorStop(1, "rgba(0, 0, 0, 0.3)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, size, size);

  const hole = c * (0.19 / 0.58);
  const ring = c * (0.285 / 0.58);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(c, c, ring, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(33, 32, 28, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, ring - 9, 0, Math.PI * 2);
  ctx.stroke();

  const r = (hole + ring) / 2 + 2;
  const heading = title.toUpperCase();
  let px = 30;
  ctx.font = `600 ${px}px ${SANS}`;
  ctx.letterSpacing = "4px";
  while (px > 16 && ctx.measureText(heading).width / r > Math.PI * 0.9) {
    px -= 2;
    ctx.font = `600 ${px}px ${SANS}`;
  }
  ctx.fillStyle = CHARCOAL;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  arcText(ctx, heading, c, r, true);
  ctx.font = `500 22px ${MONO}`;
  ctx.fillStyle = "rgba(33, 32, 28, 0.6)";
  arcText(ctx, meta, c, r, false);
  ctx.letterSpacing = "0px";

  return texture(canvas);
}

let film: CanvasTexture | null = null;

export function filmNormal() {
  if (film) return film;
  const n = 256;
  const [canvas, ctx] = surface(n, n);
  const rand = random("film");
  const waves = Array.from({ length: 10 }, () => ({
    fx: 1 + Math.floor(rand() * 2),
    fy: 1 + Math.floor(rand() * 3),
    phase: rand() * Math.PI * 2,
    amp: 0.4 + rand(),
  }));
  const height = (x: number, y: number) =>
    waves.reduce(
      (sum, w) =>
        sum +
        w.amp * Math.sin(((w.fx * x + w.fy * y) / n) * Math.PI * 2 + w.phase),
      0
    );
  const image = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = height(x + 1, y) - height(x - 1, y);
      const dy = height(x, y + 1) - height(x, y - 1);
      const len = Math.hypot(dx, dy, 1);
      const i = (y * n + x) * 4;
      image.data[i] = (-dx / len) * 127 + 128;
      image.data[i + 1] = (dy / len) * 127 + 128;
      image.data[i + 2] = (1 / len) * 127 + 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  film = new CanvasTexture(canvas);
  film.wrapS = film.wrapT = RepeatWrapping;
  return film;
}

export const NOTE_PAGE = { width: 1, height: 1.3 };

const NOTE_PX = 1024;
const NOTE_RULE = 98;
const NOTE_TOP = 176;
const NOTE_MARGIN = 128;

export function noteTexture(text: string, seed: string) {
  const w = NOTE_PX;
  const h = Math.round(NOTE_PX * (NOTE_PAGE.height / NOTE_PAGE.width));
  const [canvas, ctx] = surface(w, h);
  const rand = random(`note:${seed}`);

  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, 22);
  for (let x = 0; x <= w; x += 14 + rand() * 18) {
    ctx.lineTo(x, 12 + rand() * 22);
  }
  ctx.lineTo(w, 24);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = "#fbf8ef";
  ctx.fill();
  ctx.save();
  ctx.clip();

  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(120, 100, 70, ${0.02 + rand() * 0.04})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
  const fade = ctx.createRadialGradient(
    w / 2,
    h / 2,
    w * 0.35,
    w / 2,
    h / 2,
    w * 0.95
  );
  fade.addColorStop(0, "rgba(140, 115, 70, 0)");
  fade.addColorStop(1, "rgba(140, 115, 70, 0.14)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(96, 140, 196, 0.42)";
  for (let y = NOTE_TOP; y < h - 30; y += NOTE_RULE) ctx.fillRect(0, y, w, 2);
  ctx.fillStyle = "rgba(214, 84, 84, 0.5)";
  ctx.fillRect(NOTE_MARGIN, 40, 3, h);
  ctx.restore();

  ctx.font = `500 82px ${HAND}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(24, 22, 20, 0.88)";
  const left = NOTE_MARGIN + 26;
  const width = w - left - 56;
  const rows = Math.floor((h - NOTE_TOP - 40) / NOTE_RULE);
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const room = rows - lines.length;
    if (room <= 0) break;
    lines.push(...wrap(ctx, paragraph.trim(), width, room));
  }
  lines.forEach((line, i) => {
    ctx.save();
    ctx.translate(
      left + rand() * 6,
      NOTE_TOP + (i + 1) * NOTE_RULE - 14 + (rand() - 0.5) * 5
    );
    ctx.rotate((rand() - 0.5) * 0.012);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });

  return texture(canvas);
}

export function tapeTexture(seed: string) {
  const w = 320;
  const h = 96;
  const [canvas, ctx] = surface(w, h);
  const rand = random(`tape:${seed}`);
  const edge = (x: number, dir: number) => {
    const points: [number, number][] = [];
    for (let y = 0; y <= h; y += 6 + rand() * 6) {
      points.push([x + dir * rand() * 10, Math.min(y, h)]);
    }
    return points;
  };

  ctx.beginPath();
  for (const [x, y] of edge(4, 1)) ctx.lineTo(x, y);
  for (const [x, y] of edge(w - 4, -1).reverse()) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = "rgba(238, 230, 196, 0.62)";
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.04 + rand() * 0.08})`;
    ctx.fillRect(0, rand() * h, w, 1 + rand() * 3);
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fillRect(0, 0, w, 3);
  ctx.fillStyle = "rgba(90, 80, 50, 0.12)";
  ctx.fillRect(0, h - 3, w, 3);
  ctx.restore();

  return texture(canvas);
}
