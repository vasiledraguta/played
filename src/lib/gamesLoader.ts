import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import { artFile, LOCK_FILE } from "./art/lock";
import type { ArtSources } from "./art/pieces";
import { extractPalette, type SpineColors } from "./colour/palette";
import { spineCell } from "./spineArt";

const VERSION = 28;
const CONCURRENCY = 8;

type Measured = SpineColors & { spineCell: string };

async function readArt({ id }: ArtSources) {
  const read = (piece: string) => readFile(artFile(`${id}/${piece}`));
  try {
    const [cover, spine] = await Promise.all([read("cover"), read("spine")]);
    return { cover, spine };
  } catch {
    throw new Error(`Artwork missing for "${id}". Run "bun run art".`);
  }
}

type LocalArt = Awaited<ReturnType<typeof readArt>>;

function artHash({ cover, spine }: LocalArt) {
  return createHash("sha1").update(cover).update(spine).digest("hex");
}

async function measure({ cover, spine }: LocalArt): Promise<Measured> {
  const [colors, cell] = await Promise.all([
    extractPalette(cover),
    spineCell(spine),
  ]);
  return { ...colors, spineCell: cell };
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
        const list = JSON.parse(await readFile(file, "utf8")) as ArtSources[];
        const ids = new Set(list.map((game) => game.id));
        let measured = 0;

        await runPool(list, CONCURRENCY, async (raw, order) => {
          const local = await readArt(raw);
          const source = `${VERSION}:${artHash(local)}`;
          const digest = generateDigest({ ...raw, order, source, format: 3 });
          const sourceKey = `source:${raw.id}`;
          const existing = store.get(raw.id);

          let spine: Measured;
          if (meta.get(sourceKey) === source && existing) {
            const cached = existing.data as Measured;
            spine = {
              color: cached.color,
              tone: cached.tone,
              spineCell: cached.spineCell,
            };
          } else {
            spine = await measure(local);
            measured++;
          }

          meta.set(sourceKey, source);
          const data = await parseData({
            id: raw.id,
            data: { ...raw, order, ...spine },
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
      watcher?.add([file, LOCK_FILE]);
      watcher?.on("change", (changed) => {
        if (changed !== file && changed !== LOCK_FILE) return;
        sync().catch((error) => logger.error(String(error)));
      });
    },
  };
}
