import sharp, { type OverlayOptions, type Sharp } from "sharp";
import { cropAt } from "./crop";
import {
  hideParts,
  inkOnly,
  lineUp,
  readLogo,
  withShadow,
  type LogoPart,
} from "./logo";

const WIDTH = 132;
const HEIGHT = 1764;
const TRIM = 0.025;
const EDGE = 8;
const SEAM = 14;
const GRAIN = 1.4;
const LOGO = { width: 114, length: 0.635, centre: 0.46 };
const BADGE = { width: 78, centre: 0.925 };
const ART = 0.46;

export type SpineScan = {
  url: string;
  area?: [left: number, width: number];
  keep: [from: number, to: number, at?: number][];
  mirror?: number;
  fill?: string;
  logo?: [centre: number, length: number];
};

export type SpineDesign = {
  colour: string;
  art?: boolean;
  hide?: LogoPart[];
  line?: LogoPart[];
  centre?: number;
  length?: number;
  width?: number;
  badge?: string;
};

type Strip = { from: number; start: number; end: number };

function encode(image: Sharp) {
  return image.webp({ quality: 92, smartSubsample: true }).toBuffer();
}

function grain(row: number, column: number) {
  const seed = Math.sin(row * 12.9898 + column * 78.233) * 43758.5453;
  return (seed - Math.floor(seed) - 0.5) * 2 * GRAIN;
}

async function readScan(source: Buffer, area: SpineScan["area"]) {
  const { width, height } = await sharp(source, {
    limitInputPixels: false,
  }).metadata();
  const [start, share] = area ?? [0, 1];
  const inset = area ? 0 : TRIM;
  const cut = {
    left: Math.round(width * (start + inset)),
    top: 0,
    width: Math.round(width * (share - inset * 2)),
    height,
  };
  return sharp(source, { limitInputPixels: false })
    .extract(cut)
    .flatten({ background: "#000" })
    .toColourspace("srgb")
    .resize(WIDTH, HEIGHT, { fit: "fill", kernel: "lanczos3" })
    .sharpen({ sigma: 0.6 })
    .raw()
    .toBuffer();
}

function edgeRow(scan: Buffer, top: number, towards: 1 | -1) {
  const row = new Float32Array(WIDTH * 3);
  for (let i = 0; i < EDGE; i++) {
    const offset = (top + i * towards) * WIDTH * 3;
    for (let x = 0; x < row.length; x++) row[x] += scan[offset + x] / EDGE;
  }
  return row.map((_, x) => {
    let sum = 0;
    let count = 0;
    for (let step = -4; step <= 4; step++) {
      const near = x + step * 3;
      if (near < 0 || near >= row.length) continue;
      sum += row[near];
      count++;
    }
    return sum / count;
  });
}

function flatRow(colour: string) {
  const channels = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return new Float32Array(WIDTH * 3).map((_, x) => channels[x % 3]);
}

function restore(scan: Buffer, { keep, mirror, fill }: SpineScan) {
  const strips: Strip[] = keep.map(([from, to, at = from]) => {
    const start = Math.round(at * HEIGHT);
    return {
      from: Math.round(from * HEIGHT),
      start,
      end: Math.min(HEIGHT, start + Math.round((to - from) * HEIGHT)),
    };
  });
  const out = Buffer.alloc(WIDTH * HEIGHT * 3);
  const edges = strips.map(({ from, start, end }) => ({
    top: fill ? flatRow(fill) : edgeRow(scan, from, 1),
    bottom: fill ? flatRow(fill) : edgeRow(scan, from + end - start - 1, -1),
  }));

  for (let y = 0; y < HEIGHT; y++) {
    const inside = strips.findIndex(({ start, end }) => y >= start && y < end);
    const after = strips.findIndex(({ start }) => start > y);
    const before = after === -1 ? strips.length - 1 : after - 1;
    for (let x = 0; x < WIDTH * 3; x++) {
      const at = y * WIDTH * 3 + x;
      if (inside !== -1) {
        const { from, start, end } = strips[inside];
        const pixel = scan[(from + y - start) * WIDTH * 3 + x];
        const fromTop = start === 0 ? SEAM : y - start;
        const fromBottom = end === HEIGHT ? SEAM : end - 1 - y;
        const near = Math.min(fromTop, fromBottom);
        const edge =
          fromTop < fromBottom ? edges[inside].top : edges[inside].bottom;
        const outer =
          fromTop < fromBottom ? inside === 0 : inside === strips.length - 1;
        const share = mirror && outer ? 1 : near / SEAM;
        const mix = Math.min(1, share);
        out[at] = Math.round(pixel * mix + edge[x] * (1 - mix));
        continue;
      }
      if (mirror && (before === -1 || after === -1)) {
        const { from, start, end } = strips[before === -1 ? 0 : before];
        const reach = Math.round(mirror * HEIGHT);
        const phase = (before === -1 ? start - 1 - y : y - end) % (reach * 2);
        const step = phase < reach ? phase : reach * 2 - 1 - phase;
        const row = before === -1 ? from + step : from + end - start - 1 - step;
        out[at] = scan[row * WIDTH * 3 + x];
        continue;
      }
      const above = before === -1 ? edges[after].top : edges[before].bottom;
      const below = after === -1 ? edges[before].bottom : edges[after].top;
      const top = before === -1 ? 0 : strips[before].end;
      const bottom = after === -1 ? HEIGHT : strips[after].start;
      const t = (y - top) / Math.max(1, bottom - top);
      const ease = t * t * (3 - 2 * t);
      const value = above[x] * (1 - ease) + below[x] * ease;
      const noise = grain(y, Math.floor(x / 3));
      out[at] = Math.max(0, Math.min(255, Math.round(value + noise)));
    }
  }
  return sharp(out, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
    .png({ compressionLevel: 0 })
    .toBuffer();
}

async function logoLayer(
  logo: Buffer,
  centre: number,
  length: number,
  shadow: number,
  width = LOGO.width
) {
  const turned = await sharp(logo)
    .rotate(90)
    .resize(width, Math.round(length), {
      fit: "inside",
      kernel: "lanczos3",
    })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const mark = await withShadow(turned, 4, shadow);
  const left = Math.round((WIDTH - mark.width) / 2);
  const crop = Math.max(0, -left);
  const input = await sharp(mark.image)
    .extract({
      left: crop,
      top: 0,
      width: Math.min(WIDTH, mark.width),
      height: mark.height,
    })
    .png({ compressionLevel: 0 })
    .toBuffer();
  return {
    input,
    left: Math.max(0, left),
    top: Math.max(0, Math.round(HEIGHT * centre - mark.height / 2)),
  };
}

export async function scannedSpine(
  source: Buffer,
  scan: SpineScan,
  logo?: Buffer
) {
  const spine = await restore(await readScan(source, scan.area), scan);
  if (!logo || !scan.logo) return encode(sharp(spine));
  const [centre, length] = scan.logo;
  const { image } = await readLogo(logo);
  return encode(
    sharp(spine).composite([
      await logoLayer(image, centre, length * HEIGHT, 0.45),
    ])
  );
}

export async function designedSpine(
  art: Buffer,
  logo: Buffer,
  design: SpineDesign,
  focus?: number,
  badge?: Buffer
) {
  const { image } = await readLogo(logo);
  const {
    colour,
    art: pictured,
    hide,
    line,
    centre = LOGO.centre,
    length = LOGO.length,
    width,
  } = design;
  const ink = hide ? await hideParts(image, hide) : await inkOnly(image);
  const title = line ? await lineUp(ink, line) : ink;
  const reach = Math.round(HEIGHT * ART);
  const layers: OverlayOptions[] = [];
  if (pictured) {
    const fade = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${reach}"><linearGradient id="f" x2="0" y2="1"><stop stop-color="${colour}"/><stop offset=".3" stop-color="${colour}" stop-opacity="0"/></linearGradient><rect width="100%" height="100%" fill="url(#f)"/></svg>`;
    const top = HEIGHT - reach;
    layers.push(
      { input: await cropAt(art, WIDTH, reach, focus), left: 0, top },
      { input: Buffer.from(fade), left: 0, top }
    );
  }
  layers.push(
    await logoLayer(
      title,
      centre,
      length * HEIGHT,
      pictured ? 0.6 : 0,
      width && Math.round(width * WIDTH)
    )
  );
  if (badge) {
    const { data, info } = await sharp(badge)
      .resize(BADGE.width, BADGE.width, { fit: "inside", kernel: "lanczos3" })
      .png({ compressionLevel: 0 })
      .toBuffer({ resolveWithObject: true });
    layers.push({
      input: data,
      left: Math.round((WIDTH - info.width) / 2),
      top: Math.round(HEIGHT * BADGE.centre - info.height / 2),
    });
  }
  return encode(
    sharp({
      create: {
        width: WIDTH,
        height: HEIGHT,
        channels: 3,
        background: colour,
      },
    }).composite(layers)
  );
}
