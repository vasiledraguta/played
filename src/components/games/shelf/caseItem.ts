import type { CaseBackDetails, CaseItem } from "@draguta/keepcase/astro";
import type { ShelfGame } from "@/lib/games";

export function toCaseItem(game: ShelfGame): CaseItem {
  const { id, title, meta, cover, color, developer, publisher } = game;
  return {
    id,
    title,
    meta,
    cover,
    color,
    developer,
    publisher,
    spine: { tone: game.tone, hasLogo: true, image: game.spineArt },
    disc: { art: game.discArt, hasLogo: true, hub: game.hub },
  };
}

export function toCaseDetails(
  games: ShelfGame[]
): Record<string, CaseBackDetails> {
  return Object.fromEntries(
    games.map(({ id, blurb, shots }) => [id, { blurb, shots }])
  );
}
