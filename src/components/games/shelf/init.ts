import { parseShelfPayload } from "./payload";
import { revealShelf } from "./reveal";
import { createWarmer } from "./warm";
import { createRovingFocus } from "./roving";
import { createViewerLauncher } from "./openViewer";

function spineOf(event: Event) {
  return (event.target as Element).closest<HTMLElement>("[data-spine]");
}

function initShelf() {
  const room = document.querySelector<HTMLElement>("[data-shelf-room]");
  const shelf = document.querySelector<HTMLElement>("[data-game-shelf]");
  const dialog =
    document.querySelector<HTMLDialogElement>("[data-game-viewer]");
  const viewerRoot = document.querySelector<HTMLElement>("[data-viewer-root]");

  const { sprite, logos, games } = parseShelfPayload();
  if (room) {
    revealShelf(room, [
      sprite,
      logos,
      "/textures/oak-rail.webp",
      "/textures/oak-stile.webp",
    ]);
  }
  if (!shelf || !dialog || !viewerRoot) {
    return;
  }

  const spines = [...shelf.querySelectorAll<HTMLElement>("[data-spine]")];
  const gameOf = (spine: HTMLElement) => games[Number(spine.dataset.i)];
  const roving = createRovingFocus(spines);
  const warmer = createWarmer(viewerRoot, gameOf);
  const launcher = createViewerLauncher({
    dialog,
    viewerRoot,
    spines,
    gameOf,
    onBeforeOpen: (spine) => {
      warmer.cancel();
      roving.rove(spine);
    },
  });

  shelf.addEventListener("pointerover", (event) => {
    const spine = spineOf(event);
    if (spine) warmer.schedule(spine, 120);
  });
  shelf.addEventListener("pointerout", (event) => {
    if (spineOf(event)) warmer.cancel();
  });
  shelf.addEventListener("pointerdown", (event) => {
    const spine = spineOf(event);
    if (spine) warmer.now(spine);
  });
  shelf.addEventListener("focusin", (event) => {
    const spine = spineOf(event);
    if (!spine) return;
    roving.rove(spine);
    warmer.schedule(spine, 150);
  });
  shelf.addEventListener("click", (event) => {
    const spine = spineOf(event);
    if (spine && !dialog.open) launcher.open(spine);
  });
  shelf.addEventListener("keydown", (event) => {
    const spine = spineOf(event);
    if (spine) roving.onKeyDown(event, spine);
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    launcher.requestClose();
  });
  dialog
    .querySelector("[data-viewer-close]")
    ?.addEventListener("click", () => launcher.requestClose());
}

initShelf();
