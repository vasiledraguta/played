import type { ShelfGame } from "@/lib/games";
import { loadViewer, loadedViewer } from "./warm";

interface ViewerLauncherOptions {
  dialog: HTMLDialogElement;
  viewerRoot: HTMLElement;
  spines: HTMLElement[];
  gameOf: (spine: HTMLElement) => ShelfGame | undefined;
  onBeforeOpen: (spine: HTMLElement) => void;
}

export function createViewerLauncher({
  dialog,
  viewerRoot,
  spines,
  gameOf,
  onBeforeOpen,
}: ViewerLauncherOptions) {
  let queued: HTMLElement | undefined;

  const requestClose = () => {
    void loadedViewer()?.then((mod) => mod.closeViewer());
  };

  const open = (spine: HTMLElement) => {
    const game = gameOf(spine);
    if (!game) return;
    onBeforeOpen(spine);
    const { x, y, width, height } = spine.getBoundingClientRect();
    dialog.setAttribute("aria-label", game.title);
    dialog.classList.remove("closing", "ready");
    dialog.showModal();
    void loadViewer().then((mod) => {
      mod.openGame(
        viewerRoot,
        game,
        { x, y, width, height },
        {
          onShown: () => {
            spine.classList.add("lifted-out");
            dialog.classList.add("ready");
          },
          onClosing: () => dialog.classList.add("closing"),
          onClosed: () => {
            spine.classList.remove("lifted-out");
            dialog.classList.remove("ready");
            dialog.close();
            const next = queued;
            queued = undefined;
            if (!next) return;
            next.focus();
            open(next);
          },
          onStep: (direction) => {
            const next = spines[spines.indexOf(spine) + direction];
            if (!next || queued) return;
            queued = next;
            mod.closeViewer();
          },
        }
      );
    });
  };

  return { open, requestClose };
}
