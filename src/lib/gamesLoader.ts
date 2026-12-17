import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import {
  extractPalette,
  FALLBACK_COLORS,
  type SpineColors,
} from "./colour/palette";
import { logoUrls, spineArt } from "./spineArt";

const VERSION = 13;
const CONCURRENCY = 8;

type Measured = SpineColors & { art?: string; logoArt?: string };
type RawGame = {
  id: string;
  cover: string;
  logo?: string;
};

async function measure(raw: RawGame): Promise<Measured> {
  const res = await fetch(raw.cover).catch(() => null);
  if (!res?.ok) return { ...FALLBACK_COLORS };
  const cover = Buffer.from(await res.arrayBuffer());
  const [colors, spine] = await Promise.all([
    extractPalette(cover),
    spineArt(cover, logoUrls(raw.cover, raw.logo)).catch(() => null),
  ]);
  return { ...colors, art: spine?.art, logoArt: spine?.logo };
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
          const source = [VERSION, raw.cover, raw.logo].join(":");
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
            };
          } else {
            spine = await measure(raw);
            measured++;
          }

          meta.set(sourceKey, source);
          const { color, tone, art, logoArt } = spine;
          const data = await parseData({
            id: raw.id,
            data: { ...raw, order, color, tone, art, logoArt },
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
