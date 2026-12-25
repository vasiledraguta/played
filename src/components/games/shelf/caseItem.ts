import type { CaseItem } from "@draguta/keepcase";
import type { CaseGame } from "./payload";

export function toCaseItem(game: CaseGame): CaseItem {
  const { tone, spineArt, discArt, hub, ...item } = game;
  return {
    ...item,
    spine: { tone, hasLogo: true, image: spineArt },
    disc: { art: discArt, hasLogo: true, hub },
  };
}
