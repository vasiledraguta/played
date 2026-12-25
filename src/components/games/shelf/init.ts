import { revealShelf } from "./reveal";
import { createRovingFocus } from "./roving";

function spineOf(event: Event) {
  return (event.target as Element).closest<HTMLElement>("[data-case]");
}

function initShelf() {
  const room = document.querySelector<HTMLElement>("[data-shelf-room]");
  const shelf = document.querySelector<HTMLElement>("[data-game-shelf]");
  if (!room || !shelf) return;

  revealShelf(room, [
    room.dataset.sprite ?? "",
    "/textures/oak-rail.webp",
    "/textures/oak-stile.webp",
  ]);

  const roving = createRovingFocus([
    ...shelf.querySelectorAll<HTMLElement>("[data-case]"),
  ]);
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
