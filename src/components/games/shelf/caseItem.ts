import type { CaseItem } from "@draguta/keepcase/astro";
import type { ShelfGame } from "@/lib/games";

export function toCaseItem(game: ShelfGame): CaseItem {
  const { id, title, meta, cover, color, developer } = game;
  return {
    id,
    title,
    meta,
    cover,
    color,
    developer,
    spine: { tone: game.tone, hasLogo: true, image: game.spineArt },
    disc: { art: game.discArt, hasLogo: true, hub: game.hub },
  };
}
