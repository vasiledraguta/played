import type { ShelfGame } from "@/lib/games";

type ShelfGameEntry = Omit<ShelfGame, "sprite" | "logos" | "index">;

type ShelfPayload = {
  sprite: string;
  logos: string;
  games: ShelfGameEntry[];
};

export function serializeShelfPayload(games: ShelfGame[]) {
  const sprite = games[0]?.sprite ?? "";
  const logos = games[0]?.logos ?? "";
  const payload: ShelfPayload = {
    sprite,
    logos,
    games: games.map(
      ({
        id,
        title,
        hasLogo,
        meta,
        cover,
        color,
        tone,
        font,
        spineScan,
        ink,
        disc,
        discScan,
        hub,
        developer,
        publisher,
      }) => ({
        id,
        title,
        hasLogo,
        meta,
        cover,
        color,
        tone,
        font,
        spineScan,
        ink,
        disc,
        discScan,
        hub,
        developer,
        publisher,
      })
    ),
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export function parseShelfPayload(): {
  sprite: string;
  logos: string;
  games: ShelfGame[];
} {
  const el = document.querySelector<HTMLScriptElement>("[data-shelf-games]");
  if (!el?.textContent) return { sprite: "", logos: "", games: [] };
  const { sprite, logos, games } = JSON.parse(el.textContent) as ShelfPayload;
  return {
    sprite,
    logos,
    games: games.map((game, index) => ({ ...game, sprite, logos, index })),
  };
}
