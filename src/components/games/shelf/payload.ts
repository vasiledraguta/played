import type { ShelfGame } from "@/lib/games";

export type CaseGame = Omit<ShelfGame, "sprite" | "index">;

export function serializeCaseGames(games: ShelfGame[]) {
  const payload: CaseGame[] = games.map(
    ({ sprite: _sprite, index: _index, ...game }) => game
  );
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export function parseCaseGames(): CaseGame[] {
  const el = document.querySelector<HTMLScriptElement>("[data-shelf-games]");
  return JSON.parse(el?.textContent || "[]");
}
