import type { ShelfGame } from "@/lib/games";
import { createViewer, type Viewer, type ViewerHooks } from "./case/controller";
import type { Dock } from "./case/poses";
import { loadFonts } from "./fonts";
import { loadImage } from "./images";

export type { ViewerHooks };

let controller: Viewer | null = null;

export function preloadCase(cover: string, sprites: string[]) {
  void loadImage(cover).catch(() => null);
  for (const sprite of sprites) void loadImage(sprite).catch(() => null);
  void loadFonts();
}

export function ensureViewer(root: HTMLElement) {
  controller ??= createViewer(root);
  return controller;
}

export function openGame(
  root: HTMLElement,
  game: ShelfGame,
  dock: Dock,
  hooks?: ViewerHooks
) {
  ensureViewer(root).show(game, dock, hooks);
}

export function closeViewer() {
  controller?.requestClose();
}
