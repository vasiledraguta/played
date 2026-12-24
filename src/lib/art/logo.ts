import sharp from "sharp";
import { clearGlow, luma, saturation } from "../logoPixels";

const FAINT = 0.2;
const NEUTRAL = 0.25;
const LIGHT = 242;

function measure(pixels: Buffer) {
  let weight = 0;
  let light = 0;
  let dark = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    const value = luma(pixels, i);
    weight += alpha;
    light += alpha * value;
    if (value < FAINT) dark += alpha;
  }
  return { light: light / weight, dark: dark / weight };
}

function lighten(pixels: Buffer) {
  for (let i = 0; i < pixels.length; i += 4) {
    if (saturation(pixels, i) >= NEUTRAL && luma(pixels, i) >= 0.08) continue;
    pixels.fill(LIGHT, i, i + 3);
  }
}

export async function readLogo(source: Buffer) {
  const { data, info } = await sharp(source)
    .trim({ threshold: 1 })
    .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  clearGlow(data);
  const { light, dark } = measure(data);
  const encode = () =>
    sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
  const isBlack = light < 0.3 && dark > 0.4;
  const isDark = isBlack || (light < 0.42 && dark > 0.45);
  return {
    isDark,
    image: await encode(),
    async lightened() {
      if (isBlack) lighten(data);
      return encode();
    },
  };
}

export async function withShadow(
  logo: Buffer,
  blur: number,
  strength: number,
  colour = "#000"
) {
  const pad = Math.ceil(blur * 3);
  const { data, info } = await sharp(logo)
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 0 })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const alpha = await sharp(data)
    .extractChannel("alpha")
    .blur(blur)
    .linear(strength, 0)
    .raw()
    .toBuffer();
  const shadow = await sharp({
    create: { width, height, channels: 3, background: colour },
  })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const image = await sharp(shadow)
    .composite([{ input: data }])
    .png({ compressionLevel: 0 })
    .toBuffer();
  return { image, width, height };
}

const INK_ALPHA = 150;

export async function inkOnly(logo: Buffer) {
  const { data, info } = await sharp(logo)
    .extractChannel("alpha")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const bounds = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x] < INK_ALPHA) continue;
      bounds.left = Math.min(bounds.left, x);
      bounds.right = Math.max(bounds.right, x + 1);
      bounds.top = Math.min(bounds.top, y);
      bounds.bottom = Math.max(bounds.bottom, y + 1);
    }
  }
  if (bounds.right <= bounds.left) return logo;
  return sharp(logo)
    .extract({
      left: bounds.left,
      top: bounds.top,
      width: bounds.right - bounds.left,
      height: bounds.bottom - bounds.top,
    })
    .png({ compressionLevel: 0 })
    .toBuffer();
}

export type LogoPart = [
  left: number,
  top: number,
  right: number,
  bottom: number,
  scale?: number,
];

export async function hideParts(logo: Buffer, parts: LogoPart[]) {
  const { data, info } = await sharp(logo)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  for (const [left, top, right, bottom] of parts) {
    for (let y = Math.floor(top * height); y < bottom * height; y++) {
      for (let x = Math.floor(left * width); x < right * width; x++) {
        data[(y * width + x) * 4 + 3] = 0;
      }
    }
  }
  return inkOnly(
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png({ compressionLevel: 0 })
      .toBuffer()
  );
}

export async function lineUp(logo: Buffer, parts: LogoPart[]) {
  const { width, height } = await sharp(logo).metadata();
  const words = await Promise.all(
    parts.map(async ([left, top, right, bottom, scale = 1]) => {
      const word = await sharp(logo)
        .extract({
          left: Math.round(left * width),
          top: Math.round(top * height),
          width: Math.round((right - left) * width),
          height: Math.round((bottom - top) * height),
        })
        .png({ compressionLevel: 0 })
        .toBuffer();
      const ink = await inkOnly(word);
      const size = await sharp(ink).metadata();
      const { data, info } = await sharp(ink)
        .resize({ height: Math.round(size.height * scale) })
        .png({ compressionLevel: 0 })
        .toBuffer({ resolveWithObject: true });
      return { input: data, width: info.width, height: info.height };
    })
  );
  const tall = Math.max(...words.map((word) => word.height));
  const gap = Math.round(tall * 0.22);
  let next = 0;
  const layers = words.map((word) => {
    const left = next;
    next += word.width + gap;
    return {
      input: word.input,
      left,
      top: Math.round((tall - word.height) / 2),
    };
  });
  return sharp({
    create: {
      width: next - gap,
      height: tall,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers)
    .png({ compressionLevel: 0 })
    .toBuffer();
}
