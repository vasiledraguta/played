import sharp from "sharp";
import { hsv, type RGB } from "./colour/hsv";
import { dominantLogoHue, INKS, type InkName } from "./colour/ink";

const DISC_LOGO_WIDTH = 960;
const DISC_LOGO_HEIGHT = 360;
const MONO_CHROMA = 0.12;
const PALE_SHARE = 0.3;
const TONE_SHARE = 0.1;
const OUTLINE_SHARE = 0.2;
const STRUCTURE_SHARE = 0.05;
const KEYLINE = 4;
const KEYLINE_LIGHTNESS = 0.5;

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function paint(pixels: Buffer, [r, g, b]: RGB, only?: (i: number) => boolean) {
  for (let i = 0; i < pixels.length; i += 4) {
    if (only && !only(i)) continue;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
  }
}

function isPale(pixels: Buffer, i: number, minValue: number) {
  const { s, v } = hsv([pixels[i], pixels[i + 1], pixels[i + 2]]);
  return s < 0.15 && v > minValue;
}

export async function logoHue(source: Buffer) {
  const { data } = await sharp(source)
    .resize(256, 256, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return dominantLogoHue(data);
}

interface Tones {
  weight: number;
  light: number;
  chroma: number;
  opaque: number;
  soft: number;
  pale: number;
  bright: number;
  outline: number;
}

function luma(pixels: Buffer, i: number) {
  return (
    (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255
  );
}

function isNeutralDark(pixels: Buffer, i: number) {
  const { s } = hsv([pixels[i], pixels[i + 1], pixels[i + 2]]);
  return s < 0.25 && luma(pixels, i) < 0.3;
}

function measureTones(pixels: Buffer): Tones {
  const tones: Tones = {
    weight: 0,
    light: 0,
    chroma: 0,
    opaque: 0,
    soft: 0,
    pale: 0,
    bright: 0,
    outline: 0,
  };
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha === 0) continue;
    const a = alpha / 255;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    tones.weight += a;
    tones.light += a * luma(pixels, i);
    tones.chroma += a * ((Math.max(r, g, b) - Math.min(r, g, b)) / 255);
    if (alpha < 128) {
      tones.soft++;
      continue;
    }
    tones.opaque++;
    if (isPale(pixels, i, 0.75)) tones.pale++;
    if (luma(pixels, i) > 0.6) tones.bright++;
    if (alpha >= 230 && isNeutralDark(pixels, i)) tones.outline++;
  }
  return tones;
}

function clearPixels(pixels: Buffer, only: (i: number) => boolean) {
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] > 0 && only(i)) pixels[i + 3] = 0;
  }
}

export async function renderDiscLogo(source: Buffer, ink: InkName) {
  const { data, info } = await sharp(source)
    .trim({ threshold: 1 })
    .resize(DISC_LOGO_WIDTH, DISC_LOGO_HEIGHT, {
      fit: "inside",
      withoutEnlargement: true,
      kernel: "lanczos3",
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let tones = measureTones(data);
  if (tones.opaque === 0) return undefined;

  if (tones.soft > tones.opaque) {
    clearPixels(data, (i) => data[i + 3] < 128);
    tones = measureTones(data);
  }

  const outlined =
    tones.bright > tones.opaque * TONE_SHARE &&
    tones.outline > tones.opaque * OUTLINE_SHARE;
  if (outlined) return encode(data, info.width, info.height, false);

  const lightLogo = tones.light / tones.weight > 0.5;
  const mono = tones.chroma / tones.weight < MONO_CHROMA;
  const paleHeavy = tones.pale > tones.opaque * PALE_SHARE;
  const structured =
    (mono || paleHeavy) &&
    ink !== "black" &&
    tones.bright > tones.opaque * TONE_SHARE &&
    tones.outline > tones.opaque * STRUCTURE_SHARE;
  if (lightLogo && !structured) {
    clearPixels(data, (i) => data[i + 3] < 230 && isNeutralDark(data, i));
  }

  const black = hexToRgb(INKS.black);
  if (structured) {
    paint(data, hexToRgb(INKS[ink]), (i) => isPale(data, i, 0.5));
  } else if (mono) {
    paint(data, lightLogo ? hexToRgb(INKS[ink]) : black);
  } else if (paleHeavy) {
    paint(data, black, (i) => isPale(data, i, 0.6));
  }

  const result = measureTones(data);
  const faint = result.light / result.weight > KEYLINE_LIGHTNESS;
  return encode(data, info.width, info.height, faint);
}

function growAlpha(alpha: Uint8Array, width: number, height: number) {
  const across = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let max = 0;
      const from = Math.max(0, x - KEYLINE);
      const to = Math.min(width - 1, x + KEYLINE);
      for (let k = from; k <= to; k++)
        max = Math.max(max, alpha[y * width + k]);
      across[y * width + x] = max;
    }
  }
  const grown = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y++) {
    const from = Math.max(0, y - KEYLINE);
    const to = Math.min(height - 1, y + KEYLINE);
    for (let x = 0; x < width; x++) {
      let max = 0;
      for (let k = from; k <= to; k++)
        max = Math.max(max, across[k * width + x]);
      grown[y * width + x] = max;
    }
  }
  return grown;
}

function withKeyline(data: Buffer, width: number, height: number) {
  const outWidth = width + KEYLINE * 2;
  const outHeight = height + KEYLINE * 2;
  const alpha = new Uint8Array(outWidth * outHeight);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      alpha[(y + KEYLINE) * outWidth + x + KEYLINE] =
        data[(y * width + x) * 4 + 3];
    }
  }
  const keyline = growAlpha(alpha, outWidth, outHeight);
  const [kr, kg, kb] = hexToRgb(INKS.black);
  const out = Buffer.alloc(outWidth * outHeight * 4);
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const o = (y * outWidth + x) * 4;
      const inside =
        x >= KEYLINE &&
        x < width + KEYLINE &&
        y >= KEYLINE &&
        y < height + KEYLINE;
      const i = inside ? ((y - KEYLINE) * width + x - KEYLINE) * 4 : -1;
      const top = inside ? data[i + 3] / 255 : 0;
      const under = (keyline[y * outWidth + x] / 255) * (1 - top);
      const total = top + under;
      if (total === 0) continue;
      out[o] = Math.round(((inside ? data[i] : 0) * top + kr * under) / total);
      out[o + 1] = Math.round(
        ((inside ? data[i + 1] : 0) * top + kg * under) / total
      );
      out[o + 2] = Math.round(
        ((inside ? data[i + 2] : 0) * top + kb * under) / total
      );
      out[o + 3] = Math.round(total * 255);
    }
  }
  return sharp(out, {
    raw: { width: outWidth, height: outHeight, channels: 4 },
  });
}

async function encode(
  data: Buffer,
  width: number,
  height: number,
  keyline: boolean
) {
  const image = keyline
    ? withKeyline(data, width, height)
    : sharp(data, { raw: { width, height, channels: 4 } });
  const encoded = await image
    .webp({ quality: 90, alphaQuality: 100, effort: 5 })
    .toBuffer();
  return encoded.toString("base64");
}
