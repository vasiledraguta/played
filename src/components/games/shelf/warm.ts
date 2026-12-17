import type { ShelfGame } from "@/lib/games";
import { loadBack } from "@/components/games/backDetails";

type ViewerModule = typeof import("@/components/games/viewer");

let viewerModule: Promise<ViewerModule> | null = null;

export function loadViewer() {
  viewerModule ??= import("@/components/games/viewer");
  return viewerModule;
}

export function loadedViewer() {
  return viewerModule;
}

function warmGame(root: HTMLElement, game: ShelfGame) {
  void loadBack(game.id);
  void loadViewer().then((mod) => {
    mod.ensureViewer(root);
    mod.preloadCase(
      game.cover,
      game.hasLogo ? [game.sprite, game.logos] : [game.sprite]
    );
  });
}

export function createWarmer(
  root: HTMLElement,
  gameOf: (spine: HTMLElement) => ShelfGame | undefined
) {
  let timer = 0;

  const cancel = () => {
    clearTimeout(timer);
  };

  const now = (spine: HTMLElement) => {
    cancel();
    const game = gameOf(spine);
    if (game) warmGame(root, game);
  };

  const schedule = (spine: HTMLElement, delay: number) => {
    cancel();
    timer = window.setTimeout(() => {
      const game = gameOf(spine);
      if (game) warmGame(root, game);
    }, delay);
  };

  return { schedule, now, cancel };
}
