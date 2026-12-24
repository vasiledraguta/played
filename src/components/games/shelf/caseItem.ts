import type { CaseItem } from "@draguta/keepcase";
import type { ShelfGame } from "@/lib/games";

export function toCaseItem(game: ShelfGame): CaseItem {
  const { tone, spineArt, discArt, hub } = game;
  return {
    ...game,
    spine: { tone, hasLogo: true, image: spineArt },
    disc: { art: discArt, hasLogo: true, hub },
  };
}
