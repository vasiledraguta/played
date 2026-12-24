import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { RENDER_VERSION, type Piece } from "./pieces";

export type ArtLock = Record<string, { source: string; missing?: true }>;

export const ART_DIR = join(process.cwd(), "src/assets/art");
export const LOCK_FILE = join(ART_DIR, "lock.json");

export function pieceKey(id: string, piece: Piece) {
  return `${id}/${piece.name}`;
}

export function pieceSource(piece: Piece) {
  return createHash("sha1")
    .update([RENDER_VERSION, ...piece.urls].join("\0"))
    .digest("hex")
    .slice(0, 12);
}

export function artFile(key: string) {
  return join(ART_DIR, `${key}.webp`);
}

export async function readLock(): Promise<ArtLock> {
  const text = await readFile(LOCK_FILE, "utf8").catch(() => "{}");
  return JSON.parse(text) as ArtLock;
}
