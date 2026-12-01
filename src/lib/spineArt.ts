import sharp from "sharp";
import { SPINE, SPINE_ART } from "@/components/games/spine";

export const ART_WIDTH = SPINE.width * SPINE_ART.scale;
export const ART_HEIGHT = (SPINE.height - SPINE_ART.band) * SPINE_ART.scale;
export const LOGO_WIDTH = SPINE.width * SPINE_ART.logoScale;
export const LOGO_HEIGHT =
  (SPINE.height - SPINE_ART.band) * SPINE_ART.logoScale;

const STEAM_APP = /\/steam\/apps\/(\d+)\//;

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

async function strip(cover: Buffer, focus: number) {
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
    .png()
    .toBuffer();
}

function tinted(alpha: Buffer, width: number, height: number, tint: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: tint, g: tint * 0.97, b: tint * 0.91 },
    },
  }).joinChannel(alpha);
}

async function prepareLogo(source: Buffer) {
  let logo = await sharp(source)
    .trim({ threshold: 1 })
    .rotate(90)
    .resize(
      LOGO_WIDTH - SPINE_ART.logoInset * 2,
      LOGO_HEIGHT - 24 * SPINE_ART.logoScale,
      { fit: "inside", kernel: "lanczos3" }
    )
    .ensureAlpha()
    .png()
    .toBuffer();
  const { data } = await sharp(logo)
    .raw()
    .toBuffer({ resolveWithObject: true });
  let weight = 0;
  let light = 0;
  let chroma = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    weight += a;
    light += a * ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    chroma += a * ((Math.max(r, g, b) - Math.min(r, g, b)) / 255);
  }
  let dark = weight > 0 && light / weight < 0.32;
  if (dark && chroma / weight < 0.2) {
    const { width, height } = await sharp(logo).metadata();
    const mask = await sharp(logo).extractChannel("alpha").png().toBuffer();
    logo = await tinted(mask, width, height, 242).png().toBuffer();
    dark = false;
  }
  const pad = SPINE_ART.logoInset;
  const alpha = await sharp(logo)
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extractChannel("alpha")
    .png()
    .toBuffer();
  const { width, height } = await sharp(alpha).metadata();
  const halo = await tinted(alpha, width, height, dark ? 255 : 0)
    .blur(SPINE_ART.logoScale * 1.1)
    .png()
    .toBuffer();
  return { logo, halo, dark, width, height };
}

type Mark = Awaited<ReturnType<typeof prepareLogo>>;

async function logoCell(mark: Mark) {
  const pad = SPINE_ART.logoInset;
  const left = Math.round((LOGO_WIDTH - mark.width) / 2);
  const top = Math.round((LOGO_HEIGHT - mark.height) / 2);
  return sharp({
    create: {
      width: LOGO_WIDTH,
      height: LOGO_HEIGHT,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: mark.halo, left, top },
      { input: mark.halo, left, top },
      { input: mark.logo, left: left + pad, top: top + pad },
    ])
    .png()
    .toBuffer();
}

export async function spineArt(
  cover: Buffer,
  { logos, focus }: { logos: string[]; focus?: number }
) {
  const base = await strip(cover, focus ?? SPINE_ART.focus);
  const source = await fetchFirst(logos);
  const mark = source ? await prepareLogo(source).catch(() => null) : null;
  const scrim = mark?.dark
    ? { r: 240, g: 238, b: 232, alpha: 0.3 }
    : { r: 8, g: 8, b: 10, alpha: mark ? 0.5 : 0.42 };
  const art = await sharp(base)
    .composite([
      {
        input: {
          create: {
            width: ART_WIDTH,
            height: ART_HEIGHT,
            channels: 4,
            background: scrim,
          },
        },
      },
    ])
    .png()
    .toBuffer();
  return {
    art: art.toString("base64"),
    logo: mark ? (await logoCell(mark)).toString("base64") : undefined,
  };
}

export function sprite(
  cells: (string | undefined)[],
  width: number,
  height: number
) {
  return sharp({
    create: {
      width: width * cells.length,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite(
    cells.flatMap((cell, i) =>
      cell
        ? [{ input: Buffer.from(cell, "base64"), left: i * width, top: 0 }]
        : []
    )
  );
}
