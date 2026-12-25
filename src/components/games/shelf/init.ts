import { attachCases } from "@draguta/keepcase/dialog";
import { toCaseItem } from "./caseItem";
import { parseCaseGames } from "./payload";
import { revealShelf } from "./reveal";
import { createRovingFocus } from "./roving";

function spineOf(event: Event) {
  return (event.target as Element).closest<HTMLElement>("[data-spine]");
}

async function loadDetails(id: string) {
  const res = await fetch(`/games/${id}.json`);
  return res.ok ? res.json() : {};
}

function initShelf() {
  const room = document.querySelector<HTMLElement>("[data-shelf-room]");
  const shelf = document.querySelector<HTMLElement>("[data-game-shelf]");
  const dialog =
    document.querySelector<HTMLDialogElement>("[data-game-viewer]");
  if (!room || !shelf || !dialog) return;

  revealShelf(room, [
    room.dataset.sprite ?? "",
    "/textures/oak-rail.webp",
    "/textures/oak-stile.webp",
  ]);

  const games = parseCaseGames();
  const spines = [...shelf.querySelectorAll<HTMLElement>("[data-spine]")];
  attachCases(spines, {
    dialog,
    item: (spine) => {
      const game = games[Number(spine.dataset.i)];
      return game && toCaseItem(game);
    },
    details: loadDetails,
    fonts: {
      sans: "var(--font-inter)",
      mono: "var(--font-jetbrains-mono)",
    },
  });

  const roving = createRovingFocus(spines);
  for (const type of ["focusin", "click"]) {
    shelf.addEventListener(type, (event) => {
      const spine = spineOf(event);
      if (spine) roving.rove(spine);
    });
  }
  shelf.addEventListener("keydown", (event) => {
    const spine = spineOf(event);
    if (spine) roving.onKeyDown(event, spine);
  });
}

initShelf();
