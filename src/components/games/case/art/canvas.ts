import {
  CanvasTexture,
  NoColorSpace,
  SRGBColorSpace,
  type Texture,
} from "three";

export const PAPER = "#f2f1ec";
export const CHARCOAL = "#21201c";

export function createSurface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")!] as const;
}

export function canvasToTexture(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function canvasToDataTexture(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = NoColorSpace;
  map.anisotropy = 4;
  return map;
}

export function disposeTexture(map: Texture | null | undefined) {
  if (!map) return;
  const img = map.image as HTMLCanvasElement | undefined;
  map.dispose();
  if (
    img &&
    typeof HTMLCanvasElement !== "undefined" &&
    img instanceof HTMLCanvasElement
  ) {
    img.width = 0;
    img.height = 0;
  }
}

export function createRandom(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function drawCropped(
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

export function withShadow(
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

export function wrapText(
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
