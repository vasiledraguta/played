import { SPINE } from "../spine";

export const COLUMNS = 2;
const MAX_BAY = 23;
const TARGET_ASPECT = 1.5;
const PAGE_GUTTER = 32;
const PAGE_CHROME = 215;
const NARROW = 600;

export const GROWTH = { from: 1800, limit: 1.6 };

export const FRAME = {
  head: 10,
  lip: 5,
  face: 15,
  side: 14,
  top: 16,
  base: 10,
  inset: 2,
  gap: 1,
};

export const SPINE_HEIGHT = SPINE.height + 2 * SPINE.border;
const PITCH = SPINE_HEIGHT + FRAME.head + FRAME.lip + FRAME.face;

function bayWidth(size: number) {
  return size * (SPINE.width + FRAME.gap) - FRAME.gap + 2 * FRAME.inset;
}

function furnitureWidth(size: number) {
  return COLUMNS * bayWidth(size) + (COLUMNS + 1) * FRAME.side;
}

function furnitureHeight(rows: number) {
  return rows * PITCH + FRAME.top + FRAME.base;
}

function planShelf(count: number) {
  let best = { rows: 1, size: Math.max(1, Math.ceil(count / COLUMNS)) };
  let bestScore = Infinity;
  for (let rows = 1; rows <= Math.max(1, count); rows++) {
    const bays = rows * COLUMNS;
    const size = Math.max(1, Math.ceil(count / bays));
    if (size > MAX_BAY) continue;
    const aspect = furnitureWidth(size) / furnitureHeight(rows);
    const empty = bays * size - count;
    const score =
      Math.abs(Math.log(aspect / TARGET_ASPECT)) + empty / (bays * size);
    if (score < bestScore) {
      bestScore = score;
      best = { rows, size };
    }
    if (size === 1) break;
  }
  return best;
}

function wideBreakpoint(size: number) {
  return Math.max(NARROW, furnitureWidth(size) + PAGE_GUTTER);
}

export function layoutShelf<T>(games: T[]) {
  const { rows, size } = planShelf(games.length);
  const bayCount = rows * COLUMNS;
  const bays = Array.from({ length: bayCount }, (_, i) =>
    games.slice(i * size, (i + 1) * size)
  );
  const wide = wideBreakpoint(size);
  const tall = furnitureHeight(rows) + PAGE_CHROME;
  return { size, bays, wide, tall };
}
