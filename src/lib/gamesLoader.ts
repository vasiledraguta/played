import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import sharp from "sharp";
import { logoUrls, spineArt } from "./spineArt";

const FALLBACK = {
  color: "rgb(27 27 27)",
  tone: "rgb(33 32 29)",
} as const;
const VERSION = 13;

type RGB = [number, number, number];
type Spine = { color: string; tone: string };
type Measured = Spine & { art?: string; logoArt?: string };
type Raw = {
  id: string;
  cover: string;
  logo?: string;
  spineFocus?: number;
};

function hsv([r, g, b]: RGB) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const h = !d
    ? 0
    : max === r
      ? ((g - b) / d + 6) % 6
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  return { h, s: max ? d / max : 0, v: max / 255 };
}

function vivid(rgb: RGB): RGB {
  const { h } = hsv(rgb);
  const max = Math.max(...rgb) / 255;
  const min = Math.min(...rgb) / 255;
  const d = max - min;
  let l = (max + min) / 2;
  let s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (s > 0.12) s = Math.min(0.85, Math.max(0.5, s * 1.3));
  l = Math.min(0.5, Math.max(0.3, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    h < 1
      ? [c, x, 0]
      : h < 2
        ? [x, c, 0]
        : h < 3
          ? [0, c, x]
          : h < 4
            ? [0, x, c]
            : h < 5
              ? [x, 0, c]
              : [c, 0, x];
  return [r1, g1, b1].map((v) => Math.round((v + m) * 255)) as RGB;
}

const CLOTH = {
  oxblood: "rgb(115 72 70)",
  rust: "rgb(140 96 76)",
  ochre: "rgb(187 161 114)",
  olive: "rgb(111 114 80)",
  forest: "rgb(79 103 87)",
  teal: "rgb(76 105 109)",
  navy: "rgb(70 87 108)",
  indigo: "rgb(77 77 101)",
  plum: "rgb(100 73 90)",
  charcoal: "rgb(58 56 53)",
  bone: "rgb(218 212 199)",
} as const;

const HUES: [number, keyof typeof CLOTH][] = [
  [15, "oxblood"],
  [40, "rust"],
  [65, "ochre"],
  [90, "olive"],
  [165, "forest"],
  [205, "teal"],
  [235, "navy"],
  [275, "indigo"],
  [340, "plum"],
  [360, "oxblood"],
];

function clothFor(rgb: RGB, luma: number): Omit<Spine, "color"> {
  const { h, s } = hsv(rgb);
  const name =
    s < 0.18
      ? luma > 0.55
        ? "bone"
        : "charcoal"
      : (HUES.find(([end]) => h * 60 < end)?.[1] ?? "oxblood");
  return { tone: CLOTH[name] };
}

async function palette(cover: Buffer): Promise<Spine> {
  try {
    const image = sharp(cover);
    const { data } = await image
      .clone()
      .resize(32, 32, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const buckets = new Map<
      number,
      { score: number; r: number; g: number; b: number; n: number }
    >();
    let luma = 0;
    for (let i = 0; i < data.length; i += 3) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      luma += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const { h, s, v } = hsv([r, g, b]);
      if (s < 0.3 || v < 0.2) continue;
      const deg = h * 60;
      const key = Math.floor((deg / 360) * 12);
      const skin = deg >= 10 && deg < 45 && s < 0.8;
      const score = s * s * (1 - Math.abs(v - 0.6)) * (skin ? 0.35 : 1);
      const bucket = buckets.get(key) ?? { score: 0, r: 0, g: 0, b: 0, n: 0 };
      bucket.score += score;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.n++;
      buckets.set(key, bucket);
    }

    const best = [...buckets.values()].sort((a, b) => b.score - a.score)[0];
    let rgb: RGB;
    if (best && best.n >= 24) {
      rgb = [best.r / best.n, best.g / best.n, best.b / best.n].map(
        Math.round
      ) as RGB;
    } else {
      const { dominant } = await image.stats();
      rgb = [dominant.r, dominant.g, dominant.b];
    }
    const cloth = clothFor(rgb, luma / (data.length / 3));
    rgb = vivid(rgb);
    return { color: `rgb(${rgb.join(" ")})`, ...cloth };
  } catch {
    return FALLBACK;
  }
}

async function measure(raw: Raw): Promise<Measured> {
  const res = await fetch(raw.cover).catch(() => null);
  if (!res?.ok) return { ...FALLBACK };
  const cover = Buffer.from(await res.arrayBuffer());
  const [colors, spine] = await Promise.all([
    palette(cover),
    spineArt(cover, {
      logos: logoUrls(raw.cover, raw.logo),
      focus: raw.spineFocus,
    }).catch(() => null),
  ]);
  return { ...colors, art: spine?.art, logoArt: spine?.logo };
}

export function gamesLoader(path: string): Loader {
  return {
    name: "games-loader",
    load: async ({
      store,
      meta,
      parseData,
      generateDigest,
      logger,
      watcher,
      config,
    }) => {
      const file = fileURLToPath(new URL(path, config.root));

      const sync = async () => {
        const list = JSON.parse(await readFile(file, "utf8")) as Raw[];
        const ids = new Set(list.map((game) => game.id));
        let measured = 0;

        await Promise.all(
          list.map(async (raw, order) => {
            const source = [VERSION, raw.cover, raw.logo, raw.spineFocus].join(
              ":"
            );
            const digest = generateDigest({ ...raw, order, source });
            const key = `spine:${raw.id}`;
            const cached = JSON.parse(meta.get(key) ?? "null") as
              (Measured & { source: string }) | null;
            let spine: Measured;
            if (cached?.source === source) {
              spine = cached;
            } else {
              spine = await measure(raw);
              meta.set(key, JSON.stringify({ ...spine, source }));
              measured++;
            }
            const { color, tone, art, logoArt } = spine;
            const data = await parseData({
              id: raw.id,
              data: { ...raw, order, color, tone, art, logoArt },
            });
            store.set({ id: raw.id, data, digest });
          })
        );

        for (const id of store.keys()) {
          if (ids.has(id)) continue;
          store.delete(id);
          meta.delete(`spine:${id}`);
        }
        if (measured) logger.info(`built ${measured} spines`);
      };

      await sync();
      watcher?.add(file);
      watcher?.on("change", (changed) => {
        if (changed === file) void sync();
      });
    },
  };
}
