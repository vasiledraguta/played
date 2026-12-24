import type { CaseItem } from "@draguta/game-case";
import type { ShelfGame } from "@/lib/games";

export function toCaseItem(game: ShelfGame): CaseItem {
  const { sprite, logos, index, hasLogo, tone, disc, ink } = game;
  return {
    ...game,
    spine: {
      tone,
      hasLogo,
      sprite: { sheets: hasLogo ? [sprite, logos] : [sprite], index },
    },
    disc: { logo: disc || undefined, ink },
  };
}
