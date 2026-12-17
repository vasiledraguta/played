import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const SPRITE_CACHE_DIR = join(
  process.cwd(),
  "node_modules",
  ".astro",
  "sprites"
);

export function sprite(
  cells: (string | undefined)[],
  width: number,
  height: number
) {
  return sharp({
    create: {
      width: width * cells.length,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite(
    cells.flatMap((cell, i) =>
      cell
        ? [{ input: Buffer.from(cell, "base64"), left: i * width, top: 0 }]
        : []
    )
  );
}

export async function cachedSprite(
  name: string,
  cells: (string | undefined)[],
  encode: () => Promise<Buffer>
): Promise<Buffer> {
  const hash = createHash("sha1");
  hash.update(name);
  for (const cell of cells) {
    hash.update("\0");
    if (cell) hash.update(cell);
  }
  const key = hash.digest("hex").slice(0, 16);
  const file = join(SPRITE_CACHE_DIR, `${name}-${key}.webp`);
  const hit = await readFile(file).catch(() => null);
  if (hit) return hit;
  const built = await encode();
  await mkdir(SPRITE_CACHE_DIR, { recursive: true });
  await writeFile(file, built).catch(() => {});
  return built;
}
