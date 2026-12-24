import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  ART_DIR,
  artFile,
  LOCK_FILE,
  pieceKey,
  pieceSource,
  readLock,
  type ArtLock,
} from "../src/lib/art/lock";
import { piecesOf, type ArtSources, type Piece } from "../src/lib/art/pieces";

const CACHE_DIR = join(process.cwd(), ".cache/art");
const CONCURRENCY = 8;

async function download(url: string) {
  const file = join(CACHE_DIR, createHash("sha1").update(url).digest("hex"));
  const saved = await readFile(file).catch(() => null);
  if (saved) return saved;
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  const type = res.headers.get("content-type") ?? "";
  if (type.startsWith("text/")) throw new Error(`Not an image: ${url}`);
  const image = Buffer.from(await res.arrayBuffer());
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, image);
  return image;
}

async function downloadFirst(urls: string[]) {
  let failure: unknown;
  for (const url of urls) {
    try {
      return await download(url);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

function isNotFound(error: unknown) {
  return error instanceof Error && error.message.startsWith("HTTP 404");
}

async function exists(file: string) {
  return access(file).then(
    () => true,
    () => false
  );
}

const only = new Set(process.argv.slice(2));
const games = JSON.parse(
  await readFile("src/content/games.json", "utf8")
) as ArtSources[];
const unknown = [...only].filter((id) => !games.some((g) => g.id === id));
if (unknown.length) {
  console.error(`Unknown game: ${unknown.join(", ")}`);
  process.exit(1);
}

const lock = await readLock();
const jobs: { key: string; piece: Piece; source: string }[] = [];
const wanted = new Set<string>();

for (const game of games) {
  for (const piece of piecesOf(game)) {
    const key = pieceKey(game.id, piece);
    const source = pieceSource(piece);
    wanted.add(key);
    const entry = lock[key];
    const current =
      entry?.source === source &&
      (entry.missing || (await exists(artFile(key))));
    if (only.size ? only.has(game.id) : !current) {
      jobs.push({ key, piece, source });
    }
  }
}

const failures: string[] = [];
let next = 0;
let written = 0;

async function worker() {
  while (next < jobs.length) {
    const { key, piece, source } = jobs[next++];
    try {
      const image = await piece.render(await downloadFirst(piece.urls));
      const file = artFile(key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, image);
      lock[key] = { source };
      written++;
    } catch (error) {
      if (piece.optional && isNotFound(error)) {
        await rm(artFile(key), { force: true });
        lock[key] = { source, missing: true };
        continue;
      }
      failures.push(
        `${key}: ${error instanceof Error ? error.message : error}`
      );
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const files = await readdir(ART_DIR, { recursive: true }).catch(() => []);
const stale = files
  .filter((file) => file.endsWith(".webp"))
  .map((file) => file.replaceAll("\\", "/").slice(0, -".webp".length))
  .filter((key) => !wanted.has(key));
for (const key of stale) await rm(artFile(key));

const kept: ArtLock = Object.fromEntries(
  Object.entries(lock)
    .filter(([key]) => wanted.has(key))
    .sort(([a], [b]) => (a < b ? -1 : 1))
);
await mkdir(ART_DIR, { recursive: true });
await writeFile(LOCK_FILE, `${JSON.stringify(kept, null, 2)}\n`);

console.log(
  `${written} written, ${stale.length} removed, ${wanted.size - jobs.length} unchanged`
);
if (failures.length) {
  console.error(`${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
