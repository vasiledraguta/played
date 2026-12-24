import { attachCases } from "@draguta/game-case/dialog";
import { toCaseItem } from "./caseItem";
import { parseShelfPayload } from "./payload";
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

  const { sprite, logos, games } = parseShelfPayload();
  if (room) {
    revealShelf(room, [
      sprite,
      logos,
      "/textures/oak-rail.webp",
      "/textures/oak-stile.webp",
    ]);
  }
  if (!shelf || !dialog) return;

  const spines = [...shelf.querySelectorAll<HTMLElement>("[data-spine]")];
  const roving = createRovingFocus(spines);
  const cases = attachCases(spines, {
    dialog,
    item: (spine) => toCaseItem(games[Number(spine.dataset.i)]),
    details: loadDetails,
    fonts: {
      sans: "var(--font-inter)",
      mono: "var(--font-jetbrains-mono)",
      hand: "var(--font-hand)",
    },
    onActiveChange: (id) => {
      void noteEditor?.then((editor) => editor?.show(id));
    },
  });
  const noteEditor = import.meta.env.DEV
    ? import("../noteEditor/init").then((mod) =>
        mod.createNoteEditor(dialog, cases)
      )
    : null;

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
