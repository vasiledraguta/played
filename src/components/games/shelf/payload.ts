import type { ShelfGame } from "@/lib/games";

type ShelfPayload = {
  sprite: string;
  games: Omit<ShelfGame, "sprite" | "index">[];
};

export function serializeShelfPayload(games: ShelfGame[]) {
  const payload: ShelfPayload = {
    sprite: games[0]?.sprite ?? "",
    games: games.map(({ sprite: _sprite, index: _index, ...game }) => game),
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export function parseShelfPayload(): { sprite: string; games: ShelfGame[] } {
  const el = document.querySelector<HTMLScriptElement>("[data-shelf-games]");
  if (!el?.textContent) return { sprite: "", games: [] };
  const { sprite, games } = JSON.parse(el.textContent) as ShelfPayload;
  return {
    sprite,
    games: games.map((game, index) => ({ ...game, sprite, index })),
  };
}
