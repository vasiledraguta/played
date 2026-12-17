import { hsv } from "./colour/hsv";

export const SOLID_ALPHA = 230;
const GLOW_SHARE = 0.5;

export function luma(pixels: Buffer, i: number) {
  return (
    (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255
  );
}

export function saturation(pixels: Buffer, i: number) {
  return hsv([pixels[i], pixels[i + 1], pixels[i + 2]]).s;
}

export function isNeutralDark(pixels: Buffer, i: number) {
  return saturation(pixels, i) < 0.25 && luma(pixels, i) < 0.3;
}

export function clearPixels(pixels: Buffer, only: (i: number) => boolean) {
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] > 0 && only(i)) pixels[i + 3] = 0;
  }
}

function isGlowy(pixels: Buffer) {
  let solid = 0;
  let semi = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] >= SOLID_ALPHA) solid++;
    else if (pixels[i] > 0) semi++;
  }
  return semi > solid * GLOW_SHARE;
}

export function clearGlow(pixels: Buffer) {
  if (!isGlowy(pixels)) return false;
  clearPixels(
    pixels,
    (i) => pixels[i + 3] < SOLID_ALPHA && isNeutralDark(pixels, i)
  );
  return true;
}
