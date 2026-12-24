import type { CaseDisc, CaseItem, CaseSpine } from "@draguta/keepcase";
import type { ShelfGame } from "@/lib/games";

function toSpine(game: ShelfGame): CaseSpine {
  const { sprite, logos, index, hasLogo, tone, spineScan } = game;
  if (spineScan) return { tone, hasLogo: true, image: spineScan };
  return {
    tone,
    hasLogo,
    sprite: { sheets: hasLogo ? [sprite, logos] : [sprite], index },
  };
}

function toDisc({ disc, discScan, hub, ink }: ShelfGame): CaseDisc {
  if (discScan) return { art: discScan, hasLogo: true, hub };
  return { logo: disc || undefined, ink };
}

export function toCaseItem(game: ShelfGame): CaseItem {
  return { ...game, spine: toSpine(game), disc: toDisc(game) };
}
