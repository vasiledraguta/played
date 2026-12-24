import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import { artFile, LOCK_FILE } from "./art/lock";
import type { ArtSources } from "./art/pieces";
import { extractPalette, type SpineColors } from "./colour/palette";
import { INKS, pickInk, type InkName } from "./colour/ink";
import { logoHue, renderDiscLogo } from "./disc";
import { scannedSpineArt, spineArt } from "./spineArt";

const VERSION = 27;
const CONCURRENCY = 8;

type Measured = SpineColors & {
  art?: string;
  logoArt?: string;
  discInk: string;
  discLogo?: string;
};
type RawGame = ArtSources & { ink?: string };

function inkOverride(raw: RawGame) {
  return raw.ink && raw.ink in INKS ? (raw.ink as InkName) : undefined;
}

async function readArt(raw: RawGame) {
  const read = (piece: string) =>
    readFile(artFile(`${raw.id}/${piece}`)).catch(() => null);
  const [cover, logo, spine] = await Promise.all([
    read("cover"),
    read("logo"),
    raw.spine ? read("spine") : null,
  ]);
  if (!cover || (raw.logo && !logo) || (raw.spine && !spine)) {
    throw new Error(`Artwork missing for "${raw.id}". Run "bun run art".`);
  }
  return { cover, logo, spine };
}

type LocalArt = Awaited<ReturnType<typeof readArt>>;

function artHash({ cover, logo, spine }: LocalArt) {
  const hash = createHash("sha1");
  for (const image of [cover, logo, spine]) {
    hash.update("\0");
    if (image) hash.update(image);
  }
  return hash.digest("hex");
}

async function measure(
  raw: RawGame,
  { cover, logo, spine }: LocalArt
): Promise<Measured> {
  const [colors, hue, generated, discLogo] = await Promise.all([
    extractPalette(cover),
    logo ? logoHue(logo).catch(() => null) : null,
    spine
      ? scannedSpineArt(spine).then((art) => ({ art, logo: undefined }))
      : spineArt(cover, logo).catch(() => null),
    logo && !raw.disc ? renderDiscLogo(logo).catch(() => undefined) : undefined,
  ]);
  return {
    ...colors,
    art: generated?.art,
    logoArt: generated?.logo,
    discInk: INKS[pickInk(hue, colors.color, inkOverride(raw))],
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
          const local = await readArt(raw);
          const source = [
            VERSION,
            artHash(local),
            raw.ink,
            Boolean(raw.disc),
          ].join(":");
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
            spine = await measure(raw, local);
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
      watcher?.add([file, LOCK_FILE]);
      watcher?.on("change", (changed) => {
        if (changed !== file && changed !== LOCK_FILE) return;
        sync().catch((error) => logger.error(String(error)));
      });
    },
  };
}
