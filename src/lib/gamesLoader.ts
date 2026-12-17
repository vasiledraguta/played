import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import {
  extractPalette,
  FALLBACK_COLORS,
  type SpineColors,
} from "./colour/palette";
import { INKS, pickInk, type InkName } from "./colour/ink";
import { logoHue, renderDiscLogo } from "./disc";
import { fetchFirstImage, logoUrls, spineArt } from "./spineArt";

const VERSION = 22;
const CONCURRENCY = 8;

type Measured = SpineColors & {
  art?: string;
  logoArt?: string;
  discInk: string;
  discLogo?: string;
};
type RawGame = {
  id: string;
  cover: string;
  logo?: string;
  ink?: string;
};

function inkOverride(raw: RawGame) {
  return raw.ink && raw.ink in INKS ? (raw.ink as InkName) : undefined;
}

async function measure(raw: RawGame): Promise<Measured> {
  const override = inkOverride(raw);
  const res = await fetch(raw.cover).catch(() => null);
  if (!res?.ok) {
    return { ...FALLBACK_COLORS, discInk: INKS[override ?? "black"] };
  }
  const cover = Buffer.from(await res.arrayBuffer());
  const [colors, logo] = await Promise.all([
    extractPalette(cover),
    fetchFirstImage(logoUrls(raw.cover, raw.logo)),
  ]);
  const [spine, hue] = await Promise.all([
    spineArt(cover, logo).catch(() => null),
    logo ? logoHue(logo).catch(() => null) : null,
  ]);
  const ink = pickInk(hue, colors.color, override);
  const discLogo = logo
    ? await renderDiscLogo(logo, ink).catch(() => undefined)
    : undefined;
  return {
    ...colors,
    art: spine?.art,
    logoArt: spine?.logo,
    discInk: INKS[ink],
    discLogo,
  };
}

async function runPool<T>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<void>
) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );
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
        const list = JSON.parse(await readFile(file, "utf8")) as RawGame[];
        const ids = new Set(list.map((game) => game.id));
        let measured = 0;

        await runPool(list, CONCURRENCY, async (raw, order) => {
          const source = [VERSION, raw.cover, raw.logo, raw.ink].join(":");
          const digest = generateDigest({ ...raw, order, source, format: 2 });
          const sourceKey = `source:${raw.id}`;
          const existing = store.get(raw.id);

          let spine: Measured;
          if (meta.get(sourceKey) === source && existing) {
            const cached = existing.data as Measured;
            spine = {
              color: cached.color,
              tone: cached.tone,
              art: cached.art,
              logoArt: cached.logoArt,
              discInk: cached.discInk,
              discLogo: cached.discLogo,
            };
          } else {
            spine = await measure(raw);
            measured++;
          }

          meta.set(sourceKey, source);
          const { color, tone, art, logoArt, discInk, discLogo } = spine;
          const data = await parseData({
            id: raw.id,
            data: {
              ...raw,
              order,
              color,
              tone,
              art,
              logoArt,
              discInk,
              discLogo,
            },
          });
          store.set({ id: raw.id, data, digest });
        });

        for (const id of store.keys()) {
          if (ids.has(id)) continue;
          store.delete(id);
          meta.delete(`source:${id}`);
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
