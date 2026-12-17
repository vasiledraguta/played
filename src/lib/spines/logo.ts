import sharp from "sharp";
import { SPINE_ART } from "@/components/games/spine";
import { clearGlow, saturation } from "../logoPixels";
import { LOGO_HEIGHT, LOGO_WIDTH } from "./dimensions";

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

export async function fetchFirstImage(urls: string[]) {
  for (const url of urls) {
    const image = await fetchImage(url);
    if (image) return image;
  }
  return null;
}

function measureLogoTone(data: Buffer) {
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
    chroma += a * ((Math.max(r, g, b) - Math.min(r, g, b)) / 255);
  }
  return { weight, light, chroma };
}

const NEUTRAL = 0.25;
const LIGHT_TINT = 242;

function tintNeutral(data: Buffer) {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0 || saturation(data, i) >= NEUTRAL) continue;
    data[i] = LIGHT_TINT;
    data[i + 1] = Math.round(LIGHT_TINT * 0.97);
    data[i + 2] = Math.round(LIGHT_TINT * 0.91);
  }
}

function tintMask(alpha: Buffer, width: number, height: number, tint: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: tint, g: tint * 0.97, b: tint * 0.91 },
    },
  }).joinChannel(alpha);
}

export async function renderLogoCell(source: Buffer) {
  const pad = SPINE_ART.logoInset;
  let logo = await sharp(source)
    .trim({ threshold: 1 })
    .rotate(90)
    .resize(LOGO_WIDTH - pad * 2, LOGO_HEIGHT - 24 * SPINE_ART.logoScale, {
      fit: "inside",
      kernel: "lanczos3",
    })
    .ensureAlpha()
    .png({ compressionLevel: 0 })
    .toBuffer();

  const { data, info } = await sharp(logo)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const cleared = clearGlow(data);
  const { weight, light, chroma } = measureLogoTone(data);
  let dark = weight > 0 && light / weight < 0.32;
  const washed = dark && chroma / weight < 0.2;

  if (washed) {
    tintNeutral(data);
    dark = false;
  }
  if (cleared || washed) {
    logo = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
  }

  const alpha = await sharp(logo)
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extractChannel("alpha")
    .png({ compressionLevel: 0 })
    .toBuffer();
  const paddedWidth = info.width + pad * 2;
  const paddedHeight = info.height + pad * 2;
  const halo = await tintMask(alpha, paddedWidth, paddedHeight, dark ? 255 : 0)
    .blur(SPINE_ART.logoScale * 1.1)
    .png({ compressionLevel: 0 })
    .toBuffer();

  const left = Math.round((LOGO_WIDTH - paddedWidth) / 2);
  const top = Math.round((LOGO_HEIGHT - paddedHeight) / 2);
  const encoded = await sharp({
    create: {
      width: LOGO_WIDTH,
      height: LOGO_HEIGHT,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: halo, left, top },
      { input: halo, left, top },
      { input: logo, left: left + pad, top: top + pad },
    ])
    .png({ compressionLevel: 2 })
    .toBuffer();

  return { logo: encoded.toString("base64"), dark };
}
