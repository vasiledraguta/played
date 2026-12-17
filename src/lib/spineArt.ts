import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { SPINE, SPINE_ART } from "@/components/games/spine";

export const ART_WIDTH = SPINE.width * SPINE_ART.scale;
export const ART_HEIGHT = SPINE.height * SPINE_ART.scale;
export const LOGO_WIDTH = SPINE.width * SPINE_ART.logoScale;
export const LOGO_HEIGHT = SPINE.height * SPINE_ART.logoScale;

const STEAM_APP = /\/steam\/apps\/(\d+)\//;
const SPRITE_CACHE_DIR = join(
  process.cwd(),
  "node_modules",
  ".astro",
  "sprites"
);

export function logoUrls(cover: string, logo?: string) {
  if (logo) return [logo];
  const app = cover.match(STEAM_APP)?.[1];
  if (!app) return [];
  const base = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${app}`;
  return [`${base}/logo_2x.png`, `${base}/logo.png`];
}

async function fetchImage(url: string) {
  const res = await fetch(url).catch(() => null);
  const type = res?.headers.get("content-type") ?? "";
  if (!res?.ok || !type.startsWith("image/")) return null;
  return Buffer.from(await res.arrayBuffer());
}

async function fetchFirst(urls: string[]) {
  for (const url of urls) {
    const image = await fetchImage(url);
    if (image) return image;
  }
  return null;
}

async function stripRaw(cover: Buffer, focus: number) {
  const source = sharp(cover);
  const { width, height } = await source.metadata();
  const sourceHeight = Math.round(height / SPINE_ART.zoom);
  const sourceWidth = Math.round((sourceHeight * ART_WIDTH) / ART_HEIGHT);
  const left = Math.round(
    Math.min(Math.max(width * focus - sourceWidth / 2, 0), width - sourceWidth)
  );
  return source
    .extract({
      left,
      top: Math.round((height - sourceHeight) / 2),
      width: sourceWidth,
      height: sourceHeight,
    })
    .resize(ART_WIDTH, ART_HEIGHT)
    .removeAlpha()
    .raw()
    .toBuffer();
}

async function prepareLogoCell(source: Buffer) {
  const pad = SPINE_ART.logoInset;
  const { data, info } = await sharp(source)
    .trim({ threshold: 1 })
    .rotate(90)
    .resize(LOGO_WIDTH - pad * 2, LOGO_HEIGHT - 24 * SPINE_ART.logoScale, {
      fit: "inside",
      kernel: "lanczos3",
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width: logoW, height: logoH } = info;
  let weight = 0;
  let light = 0;
  let chroma = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    if (a === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    weight += a;
    light += a * ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    const max = r > g ? (r > b ? r : b) : g > b ? g : b;
    const min = r < g ? (r < b ? r : b) : g < b ? g : b;
    chroma += a * ((max - min) / 255);
  }

  let dark = weight > 0 && light / weight < 0.32;
  if (dark && chroma / weight < 0.2) {
    const tr = 242;
    const tg = Math.round(242 * 0.97);
    const tb = Math.round(242 * 0.91);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = tr;
      data[i + 1] = tg;
      data[i + 2] = tb;
    }
    dark = false;
  }

  const paddedW = logoW + pad * 2;
  const paddedH = logoH + pad * 2;
  const paddedAlpha = Buffer.alloc(paddedW * paddedH);
  for (let y = 0; y < logoH; y++) {
    const srcRow = y * logoW * 4;
    const dstRow = (y + pad) * paddedW + pad;
    for (let x = 0; x < logoW; x++) {
      paddedAlpha[dstRow + x] = data[srcRow + x * 4 + 3];
    }
  }

  // Blur 1-channel alpha directly (4x faster than blurring 4-channel RGBA)
  const blurredAlpha = await sharp(paddedAlpha, {
    raw: { width: paddedW, height: paddedH, channels: 1 },
  })
    .blur(SPINE_ART.logoScale * 1.1)
    .raw()
    .toBuffer();

  const tint = dark ? 255 : 0;
  const hr = tint;
  const hg = tint * 0.97;
  const hb = tint * 0.91;

  const cell = Buffer.alloc(LOGO_WIDTH * LOGO_HEIGHT * 4);
  const left = Math.round((LOGO_WIDTH - paddedW) / 2);
  const top = Math.round((LOGO_HEIGHT - paddedH) / 2);

  // Composite double halo (halo over halo) directly into cell
  for (let y = 0; y < paddedH; y++) {
    const cy = top + y;
    if (cy < 0 || cy >= LOGO_HEIGHT) continue;
    const srcRow = y * paddedW;
    const dstRow = cy * LOGO_WIDTH;
    for (let x = 0; x < paddedW; x++) {
      const cx = left + x;
      if (cx < 0 || cx >= LOGO_WIDTH) continue;
      const a = blurredAlpha[srcRow + x];
      if (a === 0) continue;
      const af = a / 255;
      // Source-over of identical halo on itself: alpha = 2*a - a^2
      const a2 = af * (2 - af);
      const di = (dstRow + cx) * 4;
      cell[di] = hr;
      cell[di + 1] = Math.round(hg);
      cell[di + 2] = Math.round(hb);
      cell[di + 3] = Math.round(a2 * 255);
    }
  }

  // Composite logo over double halo in-place
  const logoLeft = left + pad;
  const logoTop = top + pad;
  for (let y = 0; y < logoH; y++) {
    const cy = logoTop + y;
    if (cy < 0 || cy >= LOGO_HEIGHT) continue;
    const srcRow = y * logoW;
    const dstRow = cy * LOGO_WIDTH;
    for (let x = 0; x < logoW; x++) {
      const cx = logoLeft + x;
      if (cx < 0 || cx >= LOGO_WIDTH) continue;
      const si = (srcRow + x) * 4;
      const saByte = data[si + 3];
      if (saByte === 0) continue;
      const di = (dstRow + cx) * 4;
      if (saByte === 255 || cell[di + 3] === 0) {
        cell[di] = data[si];
        cell[di + 1] = data[si + 1];
        cell[di + 2] = data[si + 2];
        cell[di + 3] = saByte;
      } else {
        const sa = saByte / 255;
        const da = cell[di + 3] / 255;
        const inv = 1 - sa;
        const outA = sa + da * inv;
        const k = (da * inv) / outA;
        const s = sa / outA;
        cell[di] = Math.round(data[si] * s + cell[di] * k);
        cell[di + 1] = Math.round(data[si + 1] * s + cell[di + 1] * k);
        cell[di + 2] = Math.round(data[si + 2] * s + cell[di + 2] * k);
        cell[di + 3] = Math.round(outA * 255);
      }
    }
  }

  const encoded = await sharp(cell, {
    raw: { width: LOGO_WIDTH, height: LOGO_HEIGHT, channels: 4 },
  })
    .png({ compressionLevel: 2 })
    .toBuffer();

  return { logo: encoded.toString("base64"), dark };
}

export async function spineArt(
  cover: Buffer,
  { logos, focus }: { logos: string[]; focus?: number }
) {
  const [base, source] = await Promise.all([
    stripRaw(cover, focus ?? SPINE_ART.focus),
    fetchFirst(logos),
  ]);
  const mark = source ? await prepareLogoCell(source).catch(() => null) : null;
  const scrim = mark?.dark
    ? { r: 240, g: 238, b: 232, alpha: 0.3 }
    : { r: 8, g: 8, b: 10, alpha: mark ? 0.5 : 0.42 };

  // Blend scrim directly into raw RGB buffer (avoids sharp composite + PNG round-trip)
  const a = scrim.alpha;
  const inv = 1 - a;
  const sr = scrim.r * a;
  const sg = scrim.g * a;
  const sb = scrim.b * a;
  for (let i = 0; i < base.length; i += 3) {
    base[i] = Math.round(base[i] * inv + sr);
    base[i + 1] = Math.round(base[i + 1] * inv + sg);
    base[i + 2] = Math.round(base[i + 2] * inv + sb);
  }

  const art = await sharp(base, {
    raw: { width: ART_WIDTH, height: ART_HEIGHT, channels: 3 },
  })
    .webp({ quality: 92, effort: 0 })
    .toBuffer();

  return {
    art: art.toString("base64"),
    logo: mark?.logo,
  };
}

export async function buildSpriteRaw(
  cells: (string | undefined)[],
  width: number,
  height: number,
  channels: 3 | 4 = 4
) {
  sharp.cache(false);
  const totalWidth = width * cells.length;
  const cellRowBytes = width * channels;
  const totalRowBytes = totalWidth * channels;
  const canvas = Buffer.alloc(totalRowBytes * height);

  const CONCURRENCY = 8;
  let next = 0;
  const worker = async () => {
    while (next < cells.length) {
      const i = next++;
      const cell = cells[i];
      if (!cell) continue;
      const pipe = sharp(Buffer.from(cell, "base64"));
      const raw = await (
        channels === 4 ? pipe.ensureAlpha() : pipe.removeAlpha()
      )
        .raw()
        .toBuffer();
      const xOff = i * cellRowBytes;
      for (let y = 0; y < height; y++) {
        raw.copy(
          canvas,
          y * totalRowBytes + xOff,
          y * cellRowBytes,
          (y + 1) * cellRowBytes
        );
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, cells.length) }, worker)
  );
  return sharp(canvas, {
    raw: { width: totalWidth, height, channels },
  });
}

export function sprite(
  cells: (string | undefined)[],
  width: number,
  height: number
) {
  return buildSpriteRaw(cells, width, height, 4);
}

export async function cachedSprite(
  name: string,
  cells: (string | undefined)[],
  encode: () => Promise<Buffer>
): Promise<Buffer> {
  const hash = createHash("sha1");
  hash.update(name);
  for (const cell of cells) {
    hash.update("\0");
    if (cell) hash.update(cell);
  }
  const key = hash.digest("hex").slice(0, 16);
  const file = join(SPRITE_CACHE_DIR, `${name}-${key}.webp`);
  try {
    return await readFile(file);
  } catch {
    // Cache miss — build and store
  }
  const built = await encode();
  await mkdir(SPRITE_CACHE_DIR, { recursive: true });
  await writeFile(file, built).catch(() => {});
  return built;
}
