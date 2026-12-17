import sharp from "sharp";
import { clothTone } from "./cloth";
import { hsv, vivid, type RGB } from "./hsv";

export type SpineColors = {
  color: string;
  tone: string;
};

export const FALLBACK_COLORS: SpineColors = {
  color: "rgb(27 27 27)",
  tone: "rgb(33 32 29)",
};

const HUE_BUCKETS = 12;
const MIN_BUCKET_PIXELS = 24;

type Bucket = {
  score: number;
  r: number;
  g: number;
  b: number;
  count: number;
};

function sampleBuckets(data: Buffer) {
  const buckets: Bucket[] = Array.from({ length: HUE_BUCKETS }, () => ({
    score: 0,
    r: 0,
    g: 0,
    b: 0,
    count: 0,
  }));
  let totalLuma = 0;

  for (let i = 0; i < data.length; i += 3) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    totalLuma += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

    const { h, s, v } = hsv([r, g, b]);
    if (v < 0.2 || s < 0.3) continue;

    const deg = h * 60;
    const key = Math.min(
      HUE_BUCKETS - 1,
      Math.floor((deg / 360) * HUE_BUCKETS)
    );
    const skin = deg >= 10 && deg < 45 && s < 0.8;
    const bucket = buckets[key];
    bucket.score += s * s * (1 - Math.abs(v - 0.6)) * (skin ? 0.35 : 1);
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count++;
  }

  const best = buckets
    .filter((bucket) => bucket.count > 0)
    .sort((a, b) => b.score - a.score)[0];

  return {
    best,
    averageLuma: totalLuma / (data.length / 3),
  };
}

export async function extractPalette(cover: Buffer): Promise<SpineColors> {
  try {
    const image = sharp(cover);
    const data = await image
      .clone()
      .resize(32, 32, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer();

    const { best, averageLuma } = sampleBuckets(data);
    let rgb: RGB;
    if (best && best.count >= MIN_BUCKET_PIXELS) {
      rgb = [
        Math.round(best.r / best.count),
        Math.round(best.g / best.count),
        Math.round(best.b / best.count),
      ];
    } else {
      const { dominant } = await image.stats();
      rgb = [dominant.r, dominant.g, dominant.b];
    }

    const tone = clothTone(rgb, averageLuma);
    const [r, g, b] = vivid(rgb);
    return { color: `rgb(${r} ${g} ${b})`, tone };
  } catch {
    return FALLBACK_COLORS;
  }
}
