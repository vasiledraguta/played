import { hsv, type RGB } from "./hsv";

export const INKS = {
  "warm red": "#c8102e",
  vermilion: "#e0471c",
  orange: "#ec7a08",
  yellow: "#f2c200",
  gold: "#b08a3e",
  rust: "#a5401b",
  burgundy: "#7b1e2e",
  magenta: "#c2187a",
  violet: "#5b3a96",
  "royal blue": "#1f4ea1",
  "process blue": "#0083c3",
  teal: "#00857c",
  green: "#2f8f46",
  black: "#1b1b1b",
} as const;

export type InkName = keyof typeof INKS;

export const INK_NAMES = Object.keys(INKS) as [InkName, ...InkName[]];

const LOGO_HUE_SHARE = 0.01;
const GREY_SATURATION = 0.15;

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function parseRgb(color: string): RGB | null {
  const parts = color.match(/\d+(\.\d+)?/g);
  if (!parts || parts.length < 3) return null;
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

function linear(channel: number) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function oklch([r, g, b]: RGB) {
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const l = Math.cbrt(
    0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  );
  const m = Math.cbrt(
    0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  );
  const s = Math.cbrt(
    0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb
  );
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function hslSaturation([r, g, b]: RGB) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}

const SPOT_INKS = (Object.keys(INKS) as InkName[])
  .filter((name) => name !== "black")
  .map((name) => ({ name, lch: oklch(hexToRgb(INKS[name])) }));

export function nearestInk(rgb: RGB): InkName {
  if (hslSaturation(rgb) < GREY_SATURATION) return "black";
  const { L, C, h } = oklch(rgb);
  let best: InkName = "black";
  let bestDistance = Infinity;
  for (const ink of SPOT_INKS) {
    const dL = (L - ink.lch.L) * 0.3;
    const dC = (C - ink.lch.C) * 0.5;
    const dH = 2 * Math.sqrt(C * ink.lch.C) * Math.sin((h - ink.lch.h) / 2);
    const distance = dL * dL + dC * dC + dH * dH;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = ink.name;
    }
  }
  return best;
}

export function dominantLogoHue(rgba: Buffer): RGB | null {
  const buckets = Array.from({ length: 12 }, () => ({
    score: 0,
    r: 0,
    g: 0,
    b: 0,
    count: 0,
  }));
  let opaque = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    opaque++;
    const rgb: RGB = [rgba[i], rgba[i + 1], rgba[i + 2]];
    const { h, s, v } = hsv(rgb);
    if (s < 0.45 || v < 0.3) continue;
    const bucket = buckets[Math.min(11, Math.floor(h * 2))];
    bucket.score += s;
    bucket.r += rgb[0];
    bucket.g += rgb[1];
    bucket.b += rgb[2];
    bucket.count++;
  }
  const best = buckets.sort((a, b) => b.score - a.score)[0];
  if (!opaque || !best.count || best.count < opaque * LOGO_HUE_SHARE) {
    return null;
  }
  return [
    Math.round(best.r / best.count),
    Math.round(best.g / best.count),
    Math.round(best.b / best.count),
  ];
}

export function pickInk(
  logoHue: RGB | null,
  coverColor: string,
  override?: InkName
): InkName {
  if (override) return override;
  const source = logoHue ?? parseRgb(coverColor);
  return source ? nearestInk(source) : "black";
}
